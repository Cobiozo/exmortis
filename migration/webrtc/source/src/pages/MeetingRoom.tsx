import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { EventTime } from "@/components/EventTime";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { withContacts } from "@/lib/profileContacts";
import { Header } from "@/components/Header";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { toast as sonnerToast } from "sonner";
import { useIsModernV2 } from "@/hooks/useModernSkin";
import { ExternalLink, Monitor, Maximize2, AlertCircle, Loader2, Video, RefreshCw, Play, Clock, CheckCircle } from "lucide-react";
import { LobbyWaitingRoom } from "@/components/meeting/LobbyWaitingRoom";
import { StudioEntryShell, StudioSoundButton, initialsOf } from "@/components/meeting/StudioEntry";
import { VideoOff, MicOff, UserRound, ShieldCheck, CirclePlay } from "lucide-react";
import { format } from "date-fns";
import { pl, enUS } from "date-fns/locale";
import { useLanguage } from "@/contexts/LanguageContext";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MeetingRoomWrapper, MeetingPlatform } from "@/components/meeting/MeetingRoomWrapper";
import { useVideoRoom } from "@/hooks/useVideoRoom";
import { useIsMobile } from "@/hooks/use-mobile";
import { getMeetingGuest, rememberMeetingGuest } from "@/lib/meetingAccess";
import { personalRoomEntry } from "@/lib/roomGuestLink";
import { Input } from "@/components/ui/input";

interface Meeting {
  id: string;
  title: string;
  description: string | null;
  scheduled_date: string;
  clickmeeting_embed_url: string | null;
  clickmeeting_room_url: string | null;
  clickmeeting_room_id: string | null;
  zoom_join_url: string | null;
  duration_minutes: number | null;
  twentythree_video_id: string | null;
  twentythree_embed_url: string | null;
  twentythree_join_url: string | null;
  video_room_id: string | null;
  meeting_platform: string | null;
  created_by: string;
  ended_at: string | null;
  is_open_registration: boolean;
}


interface VideoRoom {
  id: string;
  room_name: string;
  room_password: string | null;
  status: string;
  host_user_id: string | null;
  enable_lobby: boolean;
  enable_chat: boolean;
  enable_screen_share: boolean;
  start_video_muted: boolean;
  start_audio_muted: boolean;
  ended_at?: string | null;
  started_at?: string | null;
}

const MeetingRoom = () => {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isV2 = useIsModernV2();
  const { language } = useLanguage();
  const { toast } = useToast();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [showEmbed, setShowEmbed] = useState(false);
  const [popupOpened, setPopupOpened] = useState(false);
  const [embedError, setEmbedError] = useState(false);
  const [autologinUrl, setAutologinUrl] = useState<string | null>(null);
  const [roomUrlWithAutologin, setRoomUrlWithAutologin] = useState<string | null>(null);
  const [loadingAutologin, setLoadingAutologin] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fallbackTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [videoRoom, setVideoRoom] = useState<VideoRoom | null>(null);
  const [userProfile, setUserProfile] = useState<{ display_name: string | null; email: string | null; avatar_url?: string | null } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [creatingVideoRoom, setCreatingVideoRoom] = useState(false);
  const [startingMeeting, setStartingMeeting] = useState(false);
  const [hostProfile, setHostProfile] = useState<{ display_name: string | null; avatar_url: string | null } | null>(null);
  const guestId = useMemo(() => crypto.randomUUID(), []);
  const { getRoom, createRoom, updateRoomStatus } = useVideoRoom();
  
  const dateLocale = language === 'en' ? enUS : pl;

  // Guest data: URL params (from MeetingInvite) with a persistent localStorage fallback
  // so guests keep access after a refresh or when returning from an email link.
  const storedGuest = meetingId ? getMeetingGuest(meetingId) : null;
  const guestEmail = searchParams.get('email') || storedGuest?.email || null;
  const [resolvedGuestName, setResolvedGuestName] = useState<string | null>(null);
  const [needName, setNeedName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const guestName = searchParams.get('name') || storedGuest?.name || resolvedGuestName || null;

  // Detect mobile device
  const isMobile = useIsMobile();

  useEffect(() => {
    loadMeeting();
     loadUserProfile();
  }, [meetingId]);

  // Realtime subscription on video_rooms for status changes
  useEffect(() => {
    if (!videoRoom?.id) return;

    const channel = supabase
      .channel(`video-room-status-${videoRoom.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'video_rooms',
          filter: `id=eq.${videoRoom.id}`,
        },
        (payload) => {
          const updated = payload.new as any;
          setVideoRoom(prev => prev ? { ...prev, status: updated.status } : prev);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [videoRoom?.id]);

  // For non-host participants: poll for video_room creation when none exists yet
  useEffect(() => {
    if (!meeting || !isInternalMeetingCheck(meeting) || videoRoom) return;
    // Don't poll if user is host - they create the room themselves
    if (currentUserId && (currentUserId === meeting.created_by)) return;

    const interval = setInterval(async () => {
      const { data } = await supabase
        .from('video_rooms')
        .select('*')
        .eq('meeting_id', meeting.id)
        .maybeSingle();
      if (data) {
        setVideoRoom(data as VideoRoom);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [meeting?.id, videoRoom, currentUserId]);

   const loadUserProfile = async () => {
     try {
       const { data: { user } } = await supabase.auth.getUser();
       if (user) {
         setCurrentUserId(user.id);
         const { data: profile } = await withContacts(supabase
           .from('profiles')
           .select('user_id, display_name')
           .eq('user_id', user.id)
           .single());
         
         if (profile) {
           setUserProfile(profile);
         }
       }
     } catch (error) {
       console.error("Error loading user profile:", error);
     }
   };

  const isInternalMeetingCheck = (m: Meeting) => 
    m.meeting_platform === 'jitsi' || m.meeting_platform === 'webrtc';

  const loadMeeting = async () => {
    if (!meetingId) {
      navigate("/meetings");
      return;
    }

    try {
      const direct = await supabase
        .from("meetings")
         .select("id, title, description, scheduled_date, clickmeeting_embed_url, clickmeeting_room_url, clickmeeting_room_id, zoom_join_url, duration_minutes, twentythree_video_id, twentythree_embed_url, twentythree_join_url, video_room_id, meeting_platform, created_by, ended_at, is_open_registration, meeting_type, guest_link_enabled")
        .eq("id", meetingId)
        .maybeSingle();
      let data: any = direct.data;
      let error: any = direct.error;
      // Guests and people entering a room from a link: one meeting by its link, never the list.
      if (!data) {
        const viaLink = await (supabase.rpc as any)("get_meeting_by_link", { p_meeting_id: meetingId }).maybeSingle();
        data = viaLink.data; error = viaLink.error;
      }

      if (error || !data) {
        toast({
          title: t('common.error'),
          description: t('meetings.notFound'),
          variant: "destructive",
        });
        navigate("/meetings");
        return;
      }

      setMeeting(data);

      // Access control: guests may only enter if the meeting is open-registration
      // or they came from a valid invite (email/name params). Otherwise, require login.
      const { data: { session } } = await supabase.auth.getSession();
      const personal = (data as any).meeting_type === 'personal_room';
      if (personal) {
        /* standing rooms follow their own rule below */
      } else if (!session && guestEmail) {
        // Guest coming from the e-mail link — confirm registration and recover the name
        const { data: isReg } = await supabase.rpc("is_meeting_guest_registered", { p_meeting_id: data.id, p_email: guestEmail });
        if (isReg && !guestName) {
          const { data: regName } = await supabase.rpc("get_guest_registration_name", { p_kind: "meeting", p_event_id: data.id, p_email: guestEmail });
          if (regName) setResolvedGuestName(regName as string);
        }
        if (!isReg && !data.is_open_registration && !guestName) {
          navigate(`/auth?redirect=/meeting-room/${meetingId}`);
          return;
        }
      } else if (!session && !data.is_open_registration) {
        navigate(`/auth?redirect=/meeting-room/${meetingId}`);
        return;
      }

      // "Mój pokój": team only, unless the host switched the guest link on.
      if (personal) {
        const step = personalRoomEntry({ guestLink: !!(data as any).guest_link_enabled, signedIn: !!session, guestName });
        if (step === "login") {
          navigate(`/auth?redirect=/meeting-room/${meetingId}`);
          return;
        }
        if (step === "name") setNeedName(true);
        if (step === "team") {
          const { data: allowed } = await (supabase.rpc as any)("can_enter_personal_room", { p_meeting_id: data.id });
          if (!allowed) {
            sonnerToast.error("Do tego pokoju mogą wejść tylko osoby z zespołu właściciela.");
            navigate('/dashboard');
            return;
          }
        }
      }

      // Load host profile for lobby display
      if (data.created_by) {
        const { data: hp } = await supabase
          .from('profiles')
          .select('display_name, avatar_url')
          .eq('user_id', data.created_by)
          .single();
        if (hp) setHostProfile(hp);
      }

      // Load video room if meeting uses internal platform
      if (data.video_room_id) {
        const room = await getRoom(data.video_room_id);
        if (room) {
          setVideoRoom(room);
        }
      } else if (isInternalMeetingCheck(data as Meeting)) {
        // Check if a video room exists for this meeting even without video_room_id
        const { data: existingRoom } = await supabase
          .from('video_rooms')
          .select('*')
          .eq('meeting_id', data.id)
          .maybeSingle();
        if (existingRoom) {
          setVideoRoom(existingRoom as VideoRoom);
        }
      }
    } catch (error) {
      console.error("Error loading meeting:", error);
      navigate("/meetings");
    } finally {
      setLoading(false);
    }
  };

  const generateAutologinUrl = async (): Promise<string | null> => {
    if (!meeting?.clickmeeting_room_id) {
      return null;
    }

    setLoadingAutologin(true);
    
    try {
      let email: string;
      let nickname: string;

      // Check if we have guest data from URL params
      if (guestEmail && guestName) {
        email = guestEmail;
        nickname = guestName;
      } else {
        // Try to get logged-in user's data
        const { data: { user } } = await supabase.auth.getUser();
        
        if (user) {
          const { data: profile } = await withContacts(supabase
            .from('profiles')
            .select('user_id, display_name')
            .eq('user_id', user.id)
            .single());

          email = profile?.email || user.email || 'guest@meeting.com';
          nickname = profile?.display_name || email.split('@')[0];
        } else {
          // No user data available, fall back to standard embed URL
          console.log('No user data available for autologin');
          return null;
        }
      }

      // Call the autologin edge function
      const { data, error } = await supabase.functions.invoke('clickmeeting-autologin', {
        body: {
          room_id: meeting.clickmeeting_room_id,
          room_url: meeting.clickmeeting_room_url,
          embed_url: meeting.clickmeeting_embed_url,
          email,
          nickname,
          role: 'listener',
        }
      });

      if (error) {
        console.error('Autologin function error:', error);
        return null;
      }

      // Handle meeting status errors
      if (data?.error) {
        console.error('Meeting error:', data.error, data.message);
        
        if (data.error === 'meeting_not_found' || data.error === 'meeting_ended') {
          toast({
            title: t('common.error'),
            description: data.error === 'meeting_ended' 
              ? t('meetings.meetingEnded', 'To spotkanie zostało zakończone.')
              : t('meetings.meetingNotFound', 'Spotkanie nie zostało znalezione.'),
            variant: "destructive",
          });
          setEmbedError(true);
          return null;
        }
        
        return null;
      }

      // Store room URL with autologin (preferred for new tab)
      if (data?.room_url_with_autologin) {
        console.log('Generated room URL with autologin successfully');
        setRoomUrlWithAutologin(data.room_url_with_autologin);
      }

      // Store embed URL with autologin (for iframe)
      if (data?.embed_url_with_autologin) {
        console.log('Generated embed URL with autologin successfully');
        setAutologinUrl(data.embed_url_with_autologin);
        return data.embed_url_with_autologin;
      }

      return null;
    } catch (error) {
      console.error('Error generating autologin URL:', error);
      return null;
    } finally {
      setLoadingAutologin(false);
    }
  };

  const handleOpenNewTab = async () => {
    if (meeting?.clickmeeting_room_id) {
      // Try to get autologin URLs
      if (!roomUrlWithAutologin && !autologinUrl) {
        await generateAutologinUrl();
      }
      
      // Prefer room URL with autologin (direct link, bypasses embed issues)
      if (roomUrlWithAutologin) {
        console.log('Opening room URL with autologin');
        window.open(roomUrlWithAutologin, '_blank');
        return;
      }
      
      // Fallback to embed URL with autologin
      if (autologinUrl) {
        console.log('Opening embed URL with autologin');
        window.open(autologinUrl, '_blank');
        return;
      }
    }
    
    // Fallback: prefer room URL over embed URL (direct link is better)
    if (meeting?.clickmeeting_room_url) {
      window.open(meeting.clickmeeting_room_url, '_blank');
    } else if (meeting?.clickmeeting_embed_url) {
      window.open(meeting.clickmeeting_embed_url, '_blank');
    } else if (meeting?.zoom_join_url) {
      window.open(meeting.zoom_join_url, '_blank');
    }
  };

  const handleShowEmbed = async () => {
    setEmbedError(false);
    
    // For ClickMeeting - use popup window instead of iframe
    // ClickMeeting doesn't support full functionality in embedded mode (no RWD support)
    if (meeting?.clickmeeting_room_id) {
      // Generate autologin URL if not already available
      if (!roomUrlWithAutologin && !autologinUrl) {
        await generateAutologinUrl();
      }
      
      // Get the best URL for popup (prefer room URL with autologin)
      const popupUrl = roomUrlWithAutologin || meeting.clickmeeting_room_url;
      
      if (popupUrl) {
        // Calculate popup dimensions and position
        const popupWidth = Math.min(1200, window.screen.width - 100);
        const popupHeight = Math.min(800, window.screen.height - 100);
        const left = (window.screen.width - popupWidth) / 2;
        const top = (window.screen.height - popupHeight) / 2;
        
        // Open popup window with full ClickMeeting experience
        window.open(
          popupUrl,
          'ClickMeetingRoom',
          `width=${popupWidth},height=${popupHeight},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`
        );
        
        // Show placeholder indicating meeting is open in popup
        setPopupOpened(true);
        setShowEmbed(true);
      } else {
        // Fallback if no URL available
        toast({
          title: t('common.error'),
          description: t('meetings.noUrlAvailable', 'Nie można otworzyć spotkania. Spróbuj ponownie.'),
          variant: "destructive",
        });
      }
      return;
    }
    
    // For Zoom and other meetings - use iframe
    setShowEmbed(true);
  };

  const handleIframeError = () => {
    setEmbedError(true);
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
    }
  };

  const handleIframeLoad = () => {
    setIframeLoaded(true);
    // Set a timeout to show fallback suggestion if iframe appears to be blank
    fallbackTimerRef.current = setTimeout(() => {
      if (meeting?.clickmeeting_room_id) {
        toast({
          title: t('meetings.embedIssue', 'Problemy z wyświetlaniem?'),
          description: t('meetings.tryNewTabSuggestion', 'Jeśli spotkanie nie wyświetla się poprawnie, spróbuj otworzyć je w nowej karcie.'),
          duration: 10000,
        });
      }
    }, 8000);
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const handleFullscreen = () => {
    if (iframeRef.current) {
      if (iframeRef.current.requestFullscreen) {
        iframeRef.current.requestFullscreen();
      }
    }
  };

  // Auto-append ?host=1 for host so refresh/back-nav does not drop them into the guest lobby.
  // NOTE: This hook MUST be declared before any early return to keep hook order stable.
  const isHostForEffect = !!(currentUserId && meeting && (currentUserId === meeting.created_by || currentUserId === videoRoom?.host_user_id));
  useEffect(() => {
    if (!meeting || !currentUserId) return;
    if (isHostForEffect && !searchParams.get('host')) {
      const next = new URLSearchParams(searchParams);
      next.set('host', '1');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHostForEffect, meeting?.id, currentUserId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (meeting && needName && !guestName) {
    const saveName = (e: React.FormEvent) => {
      e.preventDefault();
      const n = nameDraft.trim();
      if (!n || !meetingId) return;
      rememberMeetingGuest(meetingId, "", n);
      setResolvedGuestName(n);
      setNeedName(false);
    };
    if (isV2) {
      return (
        <StudioEntryShell kind="Zaproszenie" title={meeting.title} hostName={hostProfile?.display_name} hostAvatar={hostProfile?.avatar_url} testId="room-guest-entry">
          <form onSubmit={saveName}>
            <h2>Dołącz jako gość</h2>
            <div className="eq-entry-quiet"><VideoOff className="h-[18px] w-[18px]" /><MicOff className="h-[18px] w-[18px]" /><span>Kamerę i mikrofon ustawisz w następnym kroku</span></div>
            <label className="eq-entry-field">Imię lub pseudonim
              <div className="eq-entry-fieldline">
                <UserRound className="h-5 w-5" />
                <input autoFocus aria-label="Twoje imię" placeholder="np. Anna Nowak" maxLength={60} autoComplete="off" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
                {nameDraft.trim() && <span className="eq-entry-sign">{initialsOf(nameDraft)}</span>}
              </div>
            </label>
            <div className="eq-entry-hint"><ShieldCheck className="h-[22px] w-[22px]" /><span>Konto nie jest potrzebne. Prowadzący widzi wpisaną nazwę.</span></div>
            <button type="submit" className="eq-go" disabled={!nameDraft.trim()}><CirclePlay className="h-[23px] w-[23px]" /><span>Wejdź do pokoju</span></button>
            <StudioSoundButton />
          </form>
        </StudioEntryShell>
      );
    }
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-transparent">
        <Card className="w-full max-w-md rounded-2xl">
          <CardHeader>
            <CardTitle>{meeting.title}</CardTitle>
            <CardDescription>Podaj swoje imię, aby wejść do pokoju. Konto nie jest potrzebne.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveName} className="space-y-3">
              <Input autoFocus aria-label="Twoje imię" placeholder="Twoje imię" maxLength={60} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
              <Button type="submit" className="w-full gap-2" disabled={!nameDraft.trim()}><Video className="w-4 h-4" />Wejdź do pokoju</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col">
        <Header />
        <div className="flex-1 container mx-auto px-4 pt-header-safe pb-12 flex items-center justify-center">
          <Card className="bg-card-elevated border-border max-w-md w-full">
            <CardContent className="pt-6 text-center space-y-6">
              <AlertCircle className="w-16 h-16 mx-auto text-status-warning" />
              <h2 className="text-xl font-semibold">{t('meetings.notFound')}</h2>
              <p className="text-muted-foreground">{t('meetings.notFoundDesc', 'Spotkanie nie zostało znalezione lub nie masz do niego dostępu.')}</p>
              <Button onClick={() => navigate(currentUserId ? "/meetings" : "/")} className="gap-2">
                {t('meetings.backToList', 'Wróć')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Use autologin URL if available, otherwise fall back to standard embed URL
  // Priority: ClickMeeting autologin > TwentyThree embed > ClickMeeting embed > Zoom
  const embedUrl = autologinUrl || meeting.twentythree_embed_url || meeting.clickmeeting_embed_url;
  const externalUrl = meeting.clickmeeting_room_url || meeting.clickmeeting_embed_url || meeting.twentythree_join_url || meeting.zoom_join_url;
  const hasTwentyThree = !!meeting.twentythree_video_id;
  const isInternalMeeting = meeting.meeting_platform === 'jitsi' || meeting.meeting_platform === 'webrtc';
  const meetingPlatform: MeetingPlatform = 'webrtc';
  const isHost = isHostForEffect;
  const hostMode = isHost && searchParams.get('host') === '1';
  const participantId = currentUserId || guestId;


  // Unified handler: create room (if needed) + set status to live (single step, like webinars)
  const handleCreateAndStartMeeting = async () => {
    if (!meeting || !currentUserId) return;
    
    setCreatingVideoRoom(true);
    setStartingMeeting(true);
    try {
      let room = videoRoom;

      // Step 1: Create room if it doesn't exist
      if (!room) {
        const newRoom = await createRoom({
          meetingId: meeting.id,
          hostUserId: currentUserId,
          roomType: "webinar",
          enableLobby: true,
          enableChat: true,
          enableScreenShare: true,
           startVideoMuted: false,
           startAudioMuted: false,
        });
        
        if (!newRoom) {
          toast({
            title: t('common.error'),
            description: t('meetings.createRoomError', 'Nie udało się utworzyć pokoju spotkania.'),
            variant: "destructive",
          });
          return;
        }

        // Link room to meeting
        await supabase
          .from('meetings')
          .update({ video_room_id: newRoom.id })
          .eq('id', meeting.id);

        room = newRoom;
      }

      // Room stays in "waiting" status — host enters preparation mode
      // Status will be set to "live" when host clicks "Go Live" inside the room

      setVideoRoom(room);

      // Send start notification to all target users (a standing room notifies on "go live", see onGoLive)
      if (meeting.scheduled_date && (meeting as any).meeting_type !== 'personal_room') {
        try {
          const { data: meetingData } = await supabase
            .from('meetings')
            .select('reminder_enabled, email_reminder_enabled, push_reminder_enabled, target_roles, target_user_ids, target_team_leader_ids, team_leader_id, meeting_type')
            .eq('id', meeting.id)
            .single();

          if (meetingData) {
            await supabase.functions.invoke('send-early-start-notification', {
              body: {
                eventType: 'meeting',
                eventId: meeting.id,
                title: meeting.title,
                scheduledDate: meeting.scheduled_date,
                smsEnabled: !!meetingData.reminder_enabled,
                emailEnabled: !!meetingData.email_reminder_enabled,
                pushEnabled: !!meetingData.push_reminder_enabled,
                targetRoles: meetingData.target_roles,
                targetUserIds: meetingData.target_user_ids,
                targetTeamLeaderIds: meetingData.target_team_leader_ids,
                teamLeaderId: meetingData.team_leader_id,
                meetingType: meetingData.meeting_type,
              },
            });
            console.log('Start notification sent for meeting');
          }
        } catch (notifError) {
          console.error('Failed to send start notification:', notifError);
          toast({
            title: t('meetings.notificationWarning', 'Nie wysłano powiadomienia'),
            description: t('meetings.notificationWarningDesc', 'Spotkanie zostało uruchomione, ale nie udało się powiadomić uczestników.'),
            variant: 'destructive',
          });
        }
      }
    } catch (error) {
      console.error("Error creating/starting meeting:", error);
      toast({
        title: t('common.error'),
        description: t('meetings.createRoomError', 'Nie udało się utworzyć pokoju spotkania.'),
        variant: "destructive",
      });
    } finally {
      setCreatingVideoRoom(false);
      setStartingMeeting(false);
    }
  };

  // Handler for host to end meeting
  // video_rooms status is already updated inside WebRTCVideoRoom.handleEndMeeting
  // This callback only needs toast + navigation
  const handleEndMeeting = async () => {
    // ended_at is already set in WebRTCVideoRoom.handleEndMeeting
    toast({
      title: t('meetings.meetingEnded', 'Spotkanie zakończone'),
      description: t('meetings.meetingEndedDesc', 'Spotkanie zostało zakończone dla wszystkich uczestników.'),
    });
    navigate("/admin/meetings");
  };

  // Handler for host to resume meeting after temporary leave / auto-expire
  const handleResumeMeeting = async () => {
    if (!videoRoom || !meeting?.id) return;
    setStartingMeeting(true);
    try {
      await supabase.functions.invoke('resume-meeting', {
        body: {
          meetingId: meeting.id,
          videoRoomId: videoRoom.id,
        },
      });
      setMeeting(prev => prev ? { ...prev, ended_at: null } : prev);
      setVideoRoom({ ...videoRoom, status: "waiting", ended_at: null, started_at: null });
    } catch (err) {
      console.error("Error resuming meeting:", err);
      toast({
        title: t('common.error'),
        description: t('meetings.resumeError', 'Nie udało się wznowić spotkania.'),
        variant: "destructive",
      });
    } finally {
      setStartingMeeting(false);
    }
  };

  const isPersonal = (meeting as any).meeting_type === 'personal_room';
  return (
    <div className={isV2 ? "min-h-screen bg-transparent flex flex-col" : "h-screen bg-transparent flex flex-col overflow-hidden"}>
      <Header />
      
      <div className={isV2 ? "flex-1 container mx-auto px-4 pt-header-safe pb-6 flex flex-col v2-room-page" : "flex-1 min-h-0 container mx-auto px-4 pt-header-safe pb-6 flex flex-col"}>
        {!isV2 && <BackButton fallbackPath="/meetings" />}
        
        {isV2 ? (
          <section className="v2l-head mb-4"><span className="v2l-eyebrow">Wideospotkania</span><h1>{isPersonal && currentUserId ? "Mój pokój" : meeting.title}</h1><p>{isPersonal ? (currentUserId ? `${meeting.title} · stały pokój do spotkań z zespołem.` : "Pokój spotkań wideo.") : <>{format(new Date(meeting.scheduled_date), "PPP", { locale: dateLocale })} {t('dates.at')} <EventTime date={meeting.scheduled_date} /></>}</p></section>
        ) : (
        <Card className="bg-card-elevated border-border mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-gold text-lg">{meeting.title}</CardTitle>
                <CardDescription className="text-muted-foreground text-sm">
                  {format(new Date(meeting.scheduled_date), "PPP", { locale: dateLocale })} {t('dates.at')} <EventTime date={meeting.scheduled_date} />
                </CardDescription>
              </div>
              <div className="flex gap-2">
                 {showEmbed && (embedUrl || isInternalMeeting) && !isInternalMeeting && (
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={handleFullscreen}
                    className="gap-2"
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('common.fullscreen')}</span>
                  </Button>
                )}
                 {!isInternalMeeting && (
                   <Button 
                     variant="outline" 
                     size="sm"
                     onClick={handleOpenNewTab}
                     className="gap-2"
                   >
                     <ExternalLink className="w-4 h-4" />
                     <span className="hidden sm:inline">{t('meetings.openNewTab')}</span>
                   </Button>
                 )}
              </div>
            </div>
          </CardHeader>
        </Card>
        )}

        {/* Mobile recommendation alert - especially for ClickMeeting */}
        {isMobile && meeting?.clickmeeting_room_id && (
          <Alert className="mb-4 border-status-warning/50 bg-status-warning/10">
            <AlertCircle className="h-4 w-4 text-status-warning" />
            <AlertDescription className="text-status-warning">
              {t('meetings.clickmeetingMobileWarning', 'ClickMeeting może nie działać poprawnie w osadzonym widoku na urządzeniach mobilnych. Zalecamy kliknięcie "Otwórz w nowej karcie" dla najlepszego doświadczenia.')}
            </AlertDescription>
          </Alert>
        )}
        
        {/* General mobile recommendation */}
         {isMobile && !meeting?.clickmeeting_room_id && !isInternalMeeting && (
          <Alert className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {t('meetings.mobileRecommendation')}
            </AlertDescription>
          </Alert>
        )}

        {/* Internal Meeting Room (WebRTC) - status-based flow like webinars */}
        {isInternalMeeting && isHost && !hostMode ? (
          /* Host entered without ?host=1 — redirect to admin panel */
          <Card className="bg-card-elevated border-border flex-1 flex flex-col items-center justify-center min-h-[400px]">
            <CardContent className="pt-6 text-center space-y-6">
              <AlertCircle className="w-16 h-16 mx-auto text-status-warning" />
              <h2 className="text-xl font-semibold">{t('meetings.hostAccessBlocked')}</h2>
              <p className="text-muted-foreground max-w-md">
                {t('meetings.hostAccessBlockedDesc')}
              </p>
              <Button onClick={() => navigate("/admin/meetings")} variant="default" className="gap-2">
                <Video className="w-4 h-4" />
                {t('meetings.goToAdmin')}
              </Button>
            </CardContent>
          </Card>
        ) : isInternalMeeting && hostMode && (videoRoom?.status === 'live' || videoRoom?.status === 'waiting') ? (
          /* Host + live or waiting = show WebRTC room (preparation mode if waiting) */
          <div className="fixed inset-0 z-50 bg-background eq-studio">
            <MeetingRoomWrapper
              platform={meetingPlatform}
              roomId={videoRoom.id}
              roomName={meeting.title}
              roomType="webinar"
              displayName={userProfile?.display_name || guestName || 'Gość'}
              avatarUrl={userProfile?.avatar_url}
              email={userProfile?.email || guestEmail || undefined}
              participantId={participantId}
              isModerator={isHost}
              password={videoRoom.room_password || undefined}
              eventId={meeting.id}
              eventType="meeting"
              initialRoomStatus={videoRoom.status}
              scheduledDate={meeting.scheduled_date}
              durationMinutes={meeting.duration_minutes ?? undefined}
              onGoLive={async () => {
                setVideoRoom(prev => prev ? { ...prev, status: 'live' } : prev);
                // Standing room: tell the people the host chose, only once the host really starts.
                if ((meeting as any).meeting_type === 'personal_room') {
                  supabase.functions.invoke('send-early-start-notification', {
                    body: { eventType: 'meeting', eventId: meeting.id, title: meeting.title, scheduledDate: meeting.scheduled_date,
                      smsEnabled: false, emailEnabled: false, pushEnabled: true, meetingType: 'personal_room' },
                  }).catch((e) => console.error('Room start notification failed:', e));
                }
              }}
              onClose={() => navigate("/admin/meetings")}
              onEndMeeting={handleEndMeeting}
              config={{
                startWithAudioMuted: videoRoom.start_audio_muted,
                startWithVideoMuted: videoRoom.start_video_muted,
                enableLobby: videoRoom.enable_lobby,
                roomPassword: videoRoom.room_password || undefined,
                enableChat: videoRoom.enable_chat,
                enableScreenShare: videoRoom.enable_screen_share,
                roomSubject: meeting.title,
              }}
            />
          </div>
        ) : isInternalMeeting && hostMode && videoRoom?.status === 'ended' ? (
          /* Host + ended room = allow recovery/resume into preparation mode */
          <Card className="bg-card-elevated border-border flex-1 flex flex-col items-center justify-center min-h-[400px]">
            <CardContent className="pt-6 text-center space-y-6">
              <RefreshCw className="w-16 h-16 mx-auto text-primary" />
              <h2 className="text-xl font-semibold">{t('meetings.meetingPaused')}</h2>
              <p className="text-muted-foreground max-w-md">
                {t('meetings.meetingPausedDesc')}
              </p>
              <Button onClick={handleResumeMeeting} disabled={startingMeeting} size="lg" className="gap-2">
                {startingMeeting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {t('meetings.resumeMeeting')}
              </Button>
            </CardContent>
          </Card>
        ) : isInternalMeeting && hostMode && (!videoRoom || videoRoom.status === 'waiting') ? (
          /* Host + no room or waiting = single "Start" card */
          isV2 ? (
            <div className="v2-room-split">
              <div className="v2-room-media"><img src="/v2/workshop.jpg" alt="" /><span className="v2-room-badge">Podgląd pokoju</span><span className="v2-room-cam"><Video className="h-7 w-7" /></span></div>
              <div className="v2-room-body">
                <span className="v2-room-eyebrow">Pokój gospodarza</span>
                <h2>{isPersonal ? "Spotkanie zespołu" : t('meetings.readyToStart')}</h2>
                <p>{t('meetings.readyToStartDesc')}</p>
                <p>Kamera i mikrofon włączą się dopiero po kliknięciu przycisku.</p>
                <Button onClick={handleCreateAndStartMeeting} disabled={creatingVideoRoom || startingMeeting} size="lg" className="gap-2 self-start">
                  {(creatingVideoRoom || startingMeeting) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                  {t('meetings.startBroadcast')}
                </Button>
              </div>
            </div>
          ) :
          <Card className="bg-card-elevated border-border flex-1 flex flex-col items-center justify-center min-h-[400px]">
            <CardContent className="pt-6 text-center space-y-6">
              <Play className="w-16 h-16 mx-auto text-primary" />
              <h2 className="text-xl font-semibold">{t('meetings.readyToStart')}</h2>
              <p className="text-muted-foreground max-w-md">
                {t('meetings.readyToStartDesc')}
              </p>
              <Button onClick={handleCreateAndStartMeeting} disabled={creatingVideoRoom || startingMeeting} size="lg" className="gap-2">
                {(creatingVideoRoom || startingMeeting) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {t('meetings.startBroadcast')}
              </Button>
            </CardContent>
          </Card>
        ) : isInternalMeeting && !isHost && videoRoom?.status === 'live' ? (
          /* Participant + live = show WebRTC room (authenticated user or guest) */
          <div className="fixed inset-0 z-50 bg-background eq-studio">
            <MeetingRoomWrapper
              platform={meetingPlatform}
              roomId={videoRoom.id}
              roomName={meeting.title}
              roomType="webinar"
              displayName={userProfile?.display_name || guestName || 'Gość'}
              avatarUrl={userProfile?.avatar_url}
              email={userProfile?.email || guestEmail || undefined}
              participantId={participantId}
              isModerator={false}
              password={videoRoom.room_password || undefined}
              eventId={meeting.id}
              eventType="meeting"
              initialRoomStatus={videoRoom.status}
              scheduledDate={meeting.scheduled_date}
              durationMinutes={meeting.duration_minutes ?? undefined}
              onClose={() => navigate(currentUserId ? "/meetings?tab=past" : "/")}
              config={{
                startWithAudioMuted: videoRoom.start_audio_muted,
                startWithVideoMuted: videoRoom.start_video_muted,
                enableLobby: videoRoom.enable_lobby,
                roomPassword: videoRoom.room_password || undefined,
                enableChat: videoRoom.enable_chat,
                enableScreenShare: videoRoom.enable_screen_share,
                roomSubject: meeting.title,
              }}
            />
          </div>
        ) : isInternalMeeting && !isHost && videoRoom?.status === 'waiting' ? (
          /* Participant + waiting = show lobby waiting room */
          <LobbyWaitingRoom
            fullScreen
            onLeave={() => navigate(currentUserId ? "/meetings" : "/")}
            roomId={videoRoom.id}
            eventTitle={meeting.title}
            scheduledDate={meeting.scheduled_date}
            lobbyMessage={(videoRoom as any).lobby_message}
            lobbyVideoUrl={(videoRoom as any).lobby_video_url}
            hostAvatarUrl={hostProfile?.avatar_url}
            hostDisplayName={hostProfile?.display_name}
            eventThumbnailUrl={(meeting as any).thumbnail_url}
            onRoomLive={() => {
              setVideoRoom(prev => prev ? { ...prev, status: 'live' } : prev);
            }}
          />
        ) : isInternalMeeting && !isHost ? (
          /* Participant + no room yet = waiting for host to create */
          <LobbyWaitingRoom
            fullScreen
            onLeave={() => navigate(currentUserId ? "/meetings" : "/")}
            meetingId={meeting.id}
            eventTitle={meeting.title}
            scheduledDate={meeting.scheduled_date}
            hostAvatarUrl={hostProfile?.avatar_url}
            hostDisplayName={hostProfile?.display_name}
            eventThumbnailUrl={(meeting as any).thumbnail_url}
            onRoomLive={() => {
              // Room was discovered and went live — reload room data
              const loadRoom = async () => {
                const { data } = await supabase
                  .from('video_rooms')
                  .select('*')
                  .eq('meeting_id', meeting.id)
                  .maybeSingle();
                if (data) setVideoRoom({ ...data, status: 'live' } as VideoRoom);
              };
              loadRoom();
            }}
          />
        ) : !showEmbed ? (
          <Card className="bg-card-elevated border-border flex-1 flex flex-col items-center justify-center">
            <CardContent className="pt-6 text-center space-y-6">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold">{t('meetings.howToJoin')}</h2>
                <p className="text-muted-foreground">{t('meetings.chooseJoinMethod')}</p>
              </div>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                {(meeting.clickmeeting_embed_url || meeting.clickmeeting_room_id || meeting.twentythree_embed_url) && (
                  <Button 
                    variant="default" 
                    size="lg"
                    onClick={handleShowEmbed}
                    disabled={loadingAutologin}
                    className="gap-2"
                  >
                    {loadingAutologin ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Video className="w-5 h-5" />
                    )}
                    {meeting.twentythree_video_id 
                      ? t('meetings.joinTwentyThree', 'Dołącz przez TwentyThree')
                      : meeting.clickmeeting_room_id 
                        ? t('meetings.joinMeeting', 'Dołącz do spotkania')
                        : t('meetings.joinInApp')}
                  </Button>
                )}
                <Button 
                  variant="outline" 
                  size="lg"
                  onClick={handleOpenNewTab}
                  className="gap-2"
                >
                  <ExternalLink className="w-5 h-5" />
                  {t('meetings.openNewTab')}
                </Button>
              </div>
              
              {(meeting.clickmeeting_embed_url || meeting.clickmeeting_room_id || meeting.twentythree_embed_url) && (
                <p className="text-sm text-muted-foreground max-w-md">
                  {hasTwentyThree 
                    ? t('meetings.twentythreeNote', 'Spotkanie zostanie otwarte w osadzonym widoku TwentyThree Videos.')
                    : t('meetings.embedNote')}
                </p>
              )}
            </CardContent>
          </Card>
        ) : popupOpened && meeting?.clickmeeting_room_id ? (
          /* ClickMeeting popup placeholder */
          <Card className="flex-1 flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10 min-h-[500px]">
            <CardContent className="text-center p-8">
              <Video className="h-16 w-16 mx-auto mb-4 text-primary" />
              <h3 className="text-xl font-semibold mb-2">
                {t('meetings.meetingOpenedInPopup', 'Spotkanie otwarte w osobnym oknie')}
              </h3>
              <p className="text-muted-foreground mb-6 max-w-md">
                {t('meetings.popupInfo', 'Spotkanie ClickMeeting zostało otwarte w nowym oknie z pełną funkcjonalnością (kamera, mikrofon, czat).')}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button variant="default" onClick={handleShowEmbed} className="gap-2">
                  <RefreshCw className="h-4 w-4" />
                  {t('meetings.reopenPopup', 'Otwórz ponownie')}
                </Button>
                <Button variant="outline" onClick={() => { setShowEmbed(false); setPopupOpened(false); }}>
                  {t('common.back', 'Wróć')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          /* Zoom and other meetings - use iframe */
          <div className="flex-1 flex flex-col">
            {embedError && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {t('meetings.embedError')}
                  <Button 
                    variant="link" 
                    className="ml-2 p-0 h-auto" 
                    onClick={handleOpenNewTab}
                  >
                    {t('meetings.openNewTab')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            
            {loadingAutologin ? (
              <div className="flex-1 flex items-center justify-center bg-overlay-dark rounded-lg min-h-[500px]">
                <div className="text-center space-y-4">
                  <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
                  <p className="text-muted-foreground">{t('meetings.preparingRoom')}</p>
                </div>
              </div>
            ) : embedUrl ? (
              <div className="flex-1 bg-overlay-dark rounded-lg overflow-hidden min-h-[500px]">
                <iframe
                  ref={iframeRef}
                  src={embedUrl}
                  className="w-full h-full border-0"
                  allow="camera; microphone; display-capture; fullscreen; clipboard-read; clipboard-write; speaker-selection; autoplay; encrypted-media; picture-in-picture; web-share"
                  allowFullScreen
                  sandbox="allow-same-origin allow-scripts allow-popups allow-forms allow-modals allow-downloads allow-presentation"
                  referrerPolicy="no-referrer-when-downgrade"
                  onLoad={handleIframeLoad}
                  onError={handleIframeError}
                />
              </div>
            ) : (
              <Alert variant="destructive" className="mt-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {t('meetings.embedError')}
                  <Button 
                    variant="link" 
                    className="ml-2 p-0 h-auto" 
                    onClick={handleOpenNewTab}
                  >
                    {t('meetings.openNewTab')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MeetingRoom;
