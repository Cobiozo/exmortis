import React,{useState,useRef,useEffect,useCallback,useMemo} from "react";
import { Pin,PinOff,PictureInPicture2,VolumeX,Mic,MicOff,Video,VideoOff,MonitorUp,MonitorOff,PhoneOff,Hand,Users,MessageCircle,MessageSquareText,BarChart3,Radio,RefreshCw,LayoutGrid,Focus,Droplets,Presentation,CircleDot,Square,Settings2,X,Copy,MoreHorizontal,UserPlus,Check } from "lucide-react";
import { useWebRTCPeer, DEFAULT_VIDEO_RESOLUTION, HD_VIDEO_RESOLUTION } from "@/hooks/useWebRTCPeer";
import { useRoomSignaling } from "@/hooks/useRoomSignaling";
import { useDeviceInfo } from "@/hooks/useDeviceInfo";
import { useMultiVoiceActivity } from "@/hooks/useVoiceActivity";
import { useCameraBackground } from "@/hooks/useCameraBackground";
import StudioPoll from "./StudioPoll";
import { useSceneBridge, SceneHostBar, SceneView, CtaHostForm, CtaView, RecBanner } from "./StudioScene";
import LobbyCheck from "./LobbyCheck";
import useLobbyAlert from "./useLobbyAlert";
import useSpeakerSink from "./useSpeakerSink";
import { studioCall } from "@/api/studioRoom";
import { ui, initials } from "./room/roomKit";
import RoomStage from "./room/RoomStage";
import RoomContentMenu from "./room/RoomContentMenu";
import useRoomContent from "./room/useRoomContent";
import { PeoplePanel, ChatPanel, QuestionsPanel, PinnedQuestion } from "./room/RoomPanels";
import { useRoomReactions, ReactionsOverlay, ReactionPicker } from "./room/RoomReactions";
import useRoomRecording from "./room/useRoomRecording";
import useCleanRecording from "./room/useCleanRecording";
import DevicesPanel from "./room/DevicesPanel";
import { useMutedSpeechHint, useRoomShortcuts, canPip, togglePip } from "./room/roomExtras";

// EXLIVE v2 (17.12.2026): układ pokoju jak w noweeqq (scena + kolumna boczna z zakładkami, okrągły pasek sterowania,
// pytania, reakcje, treści sceny, nagrywanie na hosting) w kolorach Exmortis. Silnik połączeń bez zmian.
const noStreams={};

// Kafel wideo (19.12.2026): bez nadmiernego przybliżenia. Proporcje prawdziwego obrazu (pionowy z telefonu, poziomy z komputera):
//  - fit="adapt": kafel przyjmuje kształt obrazu (rozmowa indywidualna, własny podgląd) — widać cały kadr;
//  - siatka: kafel 16:9, obraz o innym kształcie jest pokazany w całości (pasy po bokach), a nie przycięty.
const clampRatio=r=>Math.min(16/9,Math.max(9/16,r||16/9));
function VideoTile({stream,name,local=false,off=false,muted=false,share=false,speaking=false,compact=false,host=false,fit="grid",onRatio,pinned=false,onPin}){
 const ref=useRef(null);const [blocked,setBlocked]=useState(false);const [ratio,setRatio]=useState(16/9);
 const play=useCallback(()=>{const el=ref.current;if(el){el.play().then(()=>setBlocked(false)).catch(()=>setBlocked(true));}},[]);
 useEffect(()=>{const el=ref.current;if(!el)return;el.srcObject=stream||null;if(stream)play();return()=>{el.srcObject=null;};},[stream,play]);
 useEffect(()=>{const fn=()=>{if(document.visibilityState==="visible")play()};document.addEventListener("visibilitychange",fn);return()=>document.removeEventListener("visibilitychange",fn)},[play]);
 const measure=useCallback(()=>{const el=ref.current;if(el?.videoWidth&&el.videoHeight){const r=clampRatio(el.videoWidth/el.videoHeight);setRatio(r);onRatio?.(r);}},[onRatio]);
 const adapt=fit==="adapt"&&!share;
 const fill=adapt||(!share&&Math.abs(ratio-16/9)<0.2);
 return <div className={`group relative overflow-hidden rounded-xl bg-[#151515] border-2 ${speaking?"border-[#C9A24A]":"border-white/10"} ${adapt?"":"aspect-video"} min-w-0 transition-colors`} style={adapt?{aspectRatio:String(ratio)}:undefined}>
  {/* Przypnij i obraz w obrazie (19.12.2026): na komputerze po najechaniu, na telefonie zawsze. */}
  {(onPin||(!compact&&!local&&stream&&canPip()))&&<div className="absolute right-2 top-2 z-10 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
   {onPin&&<button type="button" onClick={onPin} className="grid h-8 w-8 place-content-center rounded-full bg-black/65 text-[#F5EFE1] hover:text-[#E6C57C]" aria-pressed={pinned} aria-label={pinned?`Odepnij: ${name}`:`Przypnij: ${name}`} title={pinned?"Odepnij":"Przypnij na dużym obrazie"}>{pinned?<PinOff size={15}/>:<Pin size={15}/>}</button>}
   {!compact&&!local&&stream&&canPip()&&<button type="button" onClick={()=>togglePip(ref.current)} className="grid h-8 w-8 place-content-center rounded-full bg-black/65 text-[#F5EFE1] hover:text-[#E6C57C]" aria-label={`Obraz w obrazie: ${name}`} title="Obraz w obrazie (okienko nad innymi programami)"><PictureInPicture2 size={15}/></button>}
  </div>}
  <video ref={ref} autoPlay playsInline muted={local} onLoadedMetadata={measure} onResize={measure} className={`h-full w-full ${fill?"object-cover":"object-contain"} ${local&&!share?"-scale-x-100":""} ${off?"opacity-0":""}`} />
  {(!stream||off)&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none bg-gradient-to-b from-[#1b1813] to-[#0f0f10]"><div className={`rounded-full ${compact?"w-10 h-10 text-sm":"w-16 h-16 text-xl"} grid place-content-center bg-[#292420] text-[#E6C57C] font-semibold`}>{initials(name)}</div>{!compact&&<span className="text-sm text-[#F5EFE1]/80">{name}</span>}</div>}
  {blocked&&stream&&!local&&<button className={ui.primary+" absolute top-2 left-2"} onClick={play}>Włącz dźwięk</button>}
  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2"><span className="truncate rounded-md bg-black/65 px-2 py-1 text-xs">{share?"Ekran · ":""}{name}{local?" (Ty)":""}{host&&!share?" · prowadzący":""}</span>{!share&&<span className={`grid h-6 w-6 place-content-center rounded-full ${muted?"bg-red-900/80":"bg-black/65"}`}>{muted?<MicOff size={13}/>:<Mic size={13}/>}</span>}</div>
 </div>;
}

// Zegar spotkania (19.12.2026): odświeża tylko siebie co sekundę — wcześniej przerysowywał cały pokój.
function Clock({since}){
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id);},[]);
 const t=Math.max(0,Math.floor((now-since)/1000)),p=n=>String(n).padStart(2,"0");
 return <span className="font-mono text-[#F5EFE1]/80" aria-label="Czas trwania">{`${p(Math.floor(t/3600))}:${p(Math.floor(t/60)%60)}:${p(t%60)}`}</span>;
}

// „Na wizji” (19.12.2026): prowadzący widzi dokładnie to, co w tej chwili widzą uczestnicy — z tych samych danych
// i tymi samymi komponentami (scena Studia albo treść „Pokaż”). YouTube jako plansza (drugi odtwarzacz grałby podwójnie).
function OnAir({sceneVis,scene,content,cameras}){
 const label=content?(content.kind==="slides"?`Pokaż: slajd ${Number(content.index||0)+1}/${content.pages?.length||0}`:content.kind==="youtube"?"Pokaż: film YouTube":"Pokaż: tablica"):sceneVis?"Scena Studia":"Kamery";
 return <section className={ui.panel+" p-2 space-y-2"} aria-label="Na wizji — tak widzą uczestnicy">
  <p className="flex items-center gap-2 px-1 text-xs"><span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true"/><strong className="text-[#F5EFE1]">Na wizji</strong><span className="truncate text-[#F5EFE1]/60">· {label}</span></p>
  {content?(content.kind==="youtube"
    ?<div className="grid aspect-video place-content-center rounded-lg border border-white/10 bg-black text-center text-xs text-[#F5EFE1]/70">Film YouTube<br/>{content.playing?"odtwarzany":"zatrzymany"} u uczestników</div>
    :<div className="pointer-events-none"><RoomStage content={content} isHost={false} publish={()=>{}}/></div>)
   :sceneVis?<SceneView scene={scene} preview/>
   :<p className="px-1 pb-1 text-xs text-[#F5EFE1]/60">Uczestnicy widzą kamery {cameras} — tak jak na Twojej scenie.</p>}
 </section>;
}

function Badge({n}){return n>0?<span className="ml-1 min-w-5 rounded-full bg-[#C9A24A] px-1.5 text-[11px] font-semibold leading-5 text-[#0C0C0D]">{n>99?"99+":n}</span>:null;}

export default function StudioRoom({initial,onExit}){
 const {session,user_id:userId,room_id:roomId,is_host:isHost,title}=initial;
 const [streams,setStreams]=useState(noStreams),[screens,setScreens]=useState(noStreams);
 const [ice,setIce]=useState({iceServers:initial.iceServers,turnEnabled:initial.turnEnabled,iceExpiresAt:initial.iceExpiresAt});
 const [iceReady,setIceReady]=useState(!!initial.admitted);
 const [closed,setClosed]=useState(""),[note,setNote]=useState(""),[tab,setTab]=useState("chat"),[raised,setRaised]=useState(false);
 const [quality,setQuality]=useState(DEFAULT_VIDEO_RESOLUTION),[layout,setLayout]=useState("spotlight");
 const [busy,setBusy]=useState(false);
 const [sheet,setSheet]=useState(false);       // telefon: panel boczny jako arkusz
 const [hostTools,setHostTools]=useState(false); // narzędzia prowadzącego
 const [stageMenu,setStageMenu]=useState(false); // „Pokaż na scenie”
 const [more,setMore]=useState(false);           // telefon: „Więcej” — rzadziej używane przyciski
 const [copied,setCopied]=useState(false);
 const [liveSince,setLiveSince]=useState(null);
 const [remoteRatio,setRemoteRatio]=useState(16/9); // rozmowa indywidualna: kształt obrazu drugiej osoby
 // Układ z makiet (18.12.2026): pokój na całym ekranie, bez nagłówka strony, panelu i odtwarzacza w tle.
 useEffect(()=>{const b=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=b;};},[]);
 const active=useRef(true);
 const signalRef=useRef(async()=>{});
 const onSignal=useCallback(s=>signalRef.current(s),[]);
 const onClosed=useCallback(reason=>{setClosed(reason);},[]);
 // Widz webinaru (bez głosu) pyta serwer rzadziej — mniejsze obciążenie przy dużej liczbie osób (EXLIVE, 17.12.2026).
 const idleMs=useRef(750);
 const signaling=useRoomSignaling({session,enabled:!closed,onSignal,onClosed,idleMs});
 const snap=signaling.snapshot, self=snap.participants?.find(p=>p.user_id===userId);
 const mode=snap.mode||initial.mode;
 // Scena Studia spotkań (odliczanie, przerwa, zakończenie) — stan od prowadzącego.
 const bridge=useSceneBridge({isHost,action:signaling.action});
 useLobbyAlert(snap.lobby,isHost);
 // Strażnik pamięci (19.12.2026): przy długiej rozmowie z tłem kamery słabszy komputer potrafi się zawiesić.
 // Gdy karta zbliża się do limitu (Chrome/Edge podają zużycie), pokój proponuje lżejszy tryb zamiast czekać na zawieszenie.
 useEffect(()=>{
  const m=performance?.memory;if(!m?.jsHeapSizeLimit)return undefined;
  let warned=false;
  const id=setInterval(()=>{const used=m.usedJSHeapSize/m.jsHeapSizeLimit;if(!warned&&used>0.7){warned=true;setNote("Przeglądarka zużywa dużo pamięci. Wyłącz tło kamery albo obniż jakość obrazu, żeby rozmowa nie zwolniła.");}},30000);
  return()=>clearInterval(id);
 },[]);
 useSpeakerSink();
 const scene=snap.state?.scene;
 const sceneOn=!!(scene?.on&&scene?.live?.on);
 // Treść sceny: slajdy, film YouTube, tablica.
 const stage=useRoomContent({isHost,action:signaling.action,remote:snap.content});
 const reactions=useRoomReactions({incoming:snap.reactions,sendChat:signaling.sendChat});
 useEffect(()=>{if(snap.poll?.is_active&&snap.poll?.my_vote==null&&!isHost){setTab("poll");}},[snap.poll?.id]);
 const canSpeak=isHost||mode!=="broadcast"||!!self?.is_speaker;
 useEffect(()=>{if(snap.status==="live"&&!liveSince)setLiveSince(Date.now());},[snap.status,liveSince]);
 const invite=async()=>{if(!initial.invite_url)return;try{await navigator.clipboard.writeText(initial.invite_url);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{setNote(`Link do pokoju: ${initial.invite_url}`);}};
 idleMs.current=canSpeak?750:2000;
 const onStream=useCallback((id,stream)=>setStreams(prev=>({...prev,[id]:stream})),[]);
 const onRemoved=useCallback(id=>setStreams(prev=>{const n={...prev};delete n[id];return n}),[]);
 const onScreen=useCallback((id,stream)=>setScreens(prev=>({...prev,[id]:stream})),[]);
 const removeScreen=useCallback(id=>setScreens(prev=>{const n={...prev};delete n[id];return n}),[]);
 const deviceInfo=useDeviceInfo();
 const peer=useWebRTCPeer({roomId,userId,displayName:self?.display_name||"Ja",isHost,onRemoteStream:onStream,onRemoteStreamRemoved:onRemoved,onRemoteScreenStream:onScreen,onRemoteScreenStreamRemoved:removeScreen,sendSignal:signaling.sendSignal,deviceInfo,videoResolution:quality,iceServers:ice.iceServers});
 const peerRef=useRef(peer);peerRef.current=peer;
 const background=useCameraBackground({stream:peer.localStream,userKey:userId,onTrack:peer.setVideoOverride});
 const [showBackground,setShowBackground]=useState(false);
 const [showDevices,setShowDevices]=useState(false); // kamera, mikrofon, głośniki w trakcie spotkania
 const [pinned,setPinned]=useState(null); // przypięta osoba — duży obraz, reszta w pasku
 const mutedHint=useMutedSpeechHint(peer.localStream,peer.isMuted,canSpeak&&!self?.force_muted);
 const ownInput=useRef(null);
 const recording=useRoomRecording({micStream:peer.localStream});
 // Nagranie na komputer: tylko kamery prowadzącego i osób na scenie (źródła ustawiane niżej, po wyliczeniu uczestników).
 const cleanSrc=useRef(()=>[]);
 const clean=useCleanRecording(()=>cleanSrc.current());
 useEffect(()=>{if(isHost)bridge.setRec(!!(recording.on||clean.on));},[isHost,recording.on,clean.on]);
 signalRef.current=async signal=>{
   if(!iceReady||!peerRef.current.isInitialized)throw new Error("Media pending");
   await peerRef.current.handleSignal(signal);
 };
 useEffect(()=>{
   if(!snap.admitted||closed)return;
   let cancelled=false;
   const refresh=async()=>{try{const data=await studioCall("ice",{session});if(!cancelled){setIce(data);setIceReady(true);}}catch(e){if(!cancelled){setNote(e.message);}}};
   if(!iceReady)refresh();
   const id=setInterval(refresh,iceReady?45*60*1000:3000);
   return()=>{cancelled=true;clearInterval(id);};
 },[snap.admitted,session,closed,iceReady]);
 useEffect(()=>{
   if(!iceReady||!snap.admitted||closed)return;
   if(!peerRef.current.isInitialized)peerRef.current.setExistingStream(new MediaStream(),false,false);
 },[iceReady,snap.admitted,closed]);
 // Initiate exactly one side of each pair. A webinar connects the presenter(s) to
 // viewers; a meeting uses a mesh. The migrated peer engine handles glare/recovery.
 const previous=useRef(new Set());
 useEffect(()=>{
   if(!iceReady||!peer.isInitialized||!snap.admitted||closed)return;
   const members=(snap.participants||[]).filter(p=>p.user_id!==userId && (mode!=="broadcast"||isHost||self?.is_speaker||p.is_host||p.is_speaker));
   const next=new Set(members.map(p=>p.user_id));
   for(const id of previous.current)if(!next.has(id)){peerRef.current.closePeerConnection(id);onRemoved(id);removeScreen(id);}
   const newMembers=members.filter(p=>!previous.current.has(p.user_id));
   previous.current=next;
   // Presenter/speaker initiates links to viewers. In symmetric calls the higher ID initiates.
   const initiators=newMembers.filter(p=>{
     if(mode==="broadcast"){
       const mine=isHost||!!self?.is_speaker,theirs=p.is_host||p.is_speaker;
       if(mine!==theirs)return mine;
     }
     return userId>p.user_id;
   });
   if(initiators.length)peerRef.current.connectToParticipants(initiators).catch(console.warn);
 },[snap.participants,snap.admitted,mode,iceReady,peer.isInitialized,closed,userId,isHost,self?.is_speaker,onRemoved,removeScreen]);
 // Siatka bezpieczeństwa połączeń (19.12.2026): jeśli z osobą, z którą mamy się połączyć, po 8 s nie ma połączenia,
 // pokój sam robi to, co dotąd trzeba było klikać („Ponów”) albo co działo się dopiero po przełączeniu karty.
 // Tylko strona inicjująca parę (ta sama zasada co wyżej), najwyżej 4 próby z rosnącą przerwą.
 const live=useRef({});live.current={streams,participants:snap.participants,self,mode,peerStates:peer.peerStates};
 useEffect(()=>{
   if(!iceReady||!peer.isInitialized||!snap.admitted||closed)return undefined;
   const seenAt=new Map(),tries=new Map();
   const id=setInterval(()=>{
     const {streams:st,participants,self:me,mode:md,peerStates}=live.current;const now=Date.now();
     const mine=isHost||!!me?.is_speaker;
     const present=new Set();
     for(const p of participants||[]){
       if(p.user_id===userId)continue;
       const theirs=p.is_host||p.is_speaker;
       if(md==="broadcast"){if(!mine&&!theirs)continue;if(mine!==theirs?!mine:!(userId>p.user_id))continue;}
       else if(!(userId>p.user_id))continue;
       present.add(p.user_id);
       if(!seenAt.has(p.user_id))seenAt.set(p.user_id,now);
       const ice=peerStates?.get?.(p.user_id);
       if(st[p.user_id]||ice==="connected"||ice==="completed"){tries.delete(p.user_id);continue;}
       const n=tries.get(p.user_id)||0;
       if(n>=4||now-seenAt.get(p.user_id)<8000+n*10000)continue;
       tries.set(p.user_id,n+1);
       // pierwsza próba: STUN z TURN w zapasie; każda kolejna (po 8 s bez połączenia) już przez TURN
       peerRef.current.reconnectToPeer(p.user_id,{relay:true}).catch(()=>{});
     }
     for(const k of [...seenAt.keys()])if(!present.has(k)){seenAt.delete(k);tries.delete(k);}
   },3000);
   return()=>clearInterval(id);
 },[iceReady,peer.isInitialized,snap.admitted,closed,userId,isHost]);
 useEffect(()=>{
   if(!snap.admitted||!peer.isInitialized)return;
   signaling.updateParticipantStatus({is_muted:peer.isMuted,is_video_off:peer.isVideoOff,is_screen_sharing:peer.isScreenSharing,hand_raised:raised});
 },[peer.isMuted,peer.isVideoOff,peer.isScreenSharing,peer.isInitialized,snap.admitted,raised,signaling.updateParticipantStatus]);
 useEffect(()=>{
   if(!canSpeak||self?.force_muted){
     if(!peer.isMuted)peerRef.current.toggleMute().catch(console.warn); // sync UI and disable
   }
   if(!canSpeak){
     if(!peer.isVideoOff)peerRef.current.toggleVideo().catch(console.warn);
     if(peer.isScreenSharing)peerRef.current.toggleScreenShare().catch(console.warn);
   }
 },[canSpeak,self?.force_muted]); // server moderation, not participant-controlled
 const stopRecording=recording.stop;
 const cleanup=useCallback(()=>{peerRef.current.cleanup();stopRecording();},[stopRecording]);
 useEffect(()=>{if(closed)cleanup();},[closed,cleanup]);
 useEffect(()=>{active.current=true;return()=>{active.current=false;cleanup();};},[cleanup]);
 const run=useCallback(async(action,params={})=>{setNote("");try{await signaling.action(action,params);}catch(e){setNote(e.message);}},[signaling.action]);
 const leave=async()=>{cleanup();await signaling.action("leave").catch(()=>{});onExit();};
 const media=async(kind)=>{
   setNote("");setBusy(true);
   try{await (kind==="mic"?peerRef.current.toggleMute():kind==="cam"?peerRef.current.toggleVideo():peerRef.current.toggleScreenShare());}catch(e){setNote(e.message);}finally{setBusy(false);}
 };
 // Skróty: M — mikrofon, V — kamera, spacja przytrzymana — mów (19.12.2026).
 useRoomShortcuts({enabled:canSpeak&&!!snap.admitted&&!closed,muted:peer.isMuted,onMic:()=>{if(!self?.force_muted)media("mic");},onCam:()=>media("cam")});
 // Wycisz wszystkich (jak w Zoomie): wyciszenie u każdego, potem zdjęcie blokady — każdy może sam włączyć mikrofon.
 const muteAll=()=>{
  const targets=(snap.participants||[]).filter(p=>p.user_id!==userId&&!p.is_muted&&!p.force_muted).map(p=>p.user_id);
  if(!targets.length){setNote("Wszyscy mają już wyciszone mikrofony.");return;}
  targets.forEach(target=>run("force_mute",{target,value:true}));
  setTimeout(()=>targets.forEach(target=>run("force_mute",{target,value:false})),4000);
  setNote(`Wyciszono ${targets.length} ${targets.length===1?"osobę":"osoby"}. Każdy może sam włączyć mikrofon.`);
 };
 const members=(snap.participants||[]).filter(p=>p.user_id!==userId);
 const streamMap=useMemo(()=>new Map(Object.entries(streams)),[streams]);
 const speaking=useMultiVoiceActivity(streamMap);
 const shared=Object.entries(screens).filter(([id])=>members.some(p=>p.user_id===id&&p.is_screen_sharing));
 const showShare=peer.isScreenSharing||shared.length>0;
 const visible=members.filter(p=>mode!=="broadcast"||p.is_host||p.is_speaker);
 cleanSrc.current=()=>{
  const me=background.viewStream||peer.localStream;
  const mine=me?[{id:"me",stream:new MediaStream([...me.getVideoTracks(),...(peer.localStream?.getAudioTracks()||[])])}]:[];
  return [...mine,...members.filter(p=>p.is_host||p.is_speaker).map(p=>({id:p.user_id,stream:streams[p.user_id]})).filter(x=>x.stream)];
 };
 const questions=snap.questions||[];
 const openQuestions=isHost?questions.filter(q=>!q.answered_at).length:0;
 const chatCount=(snap.messages||[]).filter(m=>!m.message_type||m.message_type==="chat").length;
 const seenChat=useRef(0);
 if(tab==="chat"&&(sheet||typeof window==="undefined"||window.innerWidth>=1024))seenChat.current=chatCount;
 const unreadChat=Math.max(0,chatCount-seenChat.current);

 if(closed)return <section className="fixed inset-0 z-[200] overflow-y-auto p-8 text-center grid place-content-center gap-5 bg-[#0C0C0D] text-[#F5EFE1]"><h2 className="text-2xl">{closed}</h2><button className={ui.primary} onClick={onExit}>Wróć</button></section>;
 if(!snap.admitted||!iceReady)return <section className="fixed inset-0 z-[200] overflow-y-auto p-6 md:p-10 text-center grid place-content-center gap-5 bg-[#0C0C0D] text-[#F5EFE1]">
  {sceneOn?<div className="w-full max-w-3xl mx-auto"><SceneView scene={scene}/></div>:<div className="mx-auto grid h-16 w-16 place-content-center rounded-full border border-[#C9A24A]/50"><Radio className="text-[#C9A24A] animate-pulse"/></div>}
  <div className="text-xs uppercase tracking-[0.2em] text-[#C9A24A]">Poczekalnia</div>
  <h2 className="shop-heading text-3xl md:text-4xl">{title}</h2>
  <p className="text-[#F5EFE1]/75">{snap.status==="waiting"?"Prowadzący jeszcze nie rozpoczął spotkania.":"Prowadzący zaraz Cię wpuści."}</p>
  {!isHost&&<LobbyCheck/>}
  {signaling.error&&<p role="alert" className="text-amber-200">{signaling.error}</p>}
  <button className={ui.control+" mx-auto"} onClick={leave}>Opuść poczekalnię</button>
 </section>;

 const content=stage.content;
 // Co jest „na wizji” (19.12.2026): Pokaż (na całą scenę) > scena Studia > kamery. Zakończenie Pokaż przywraca scenę.
 const contentOn=!!content;
 const sceneVis=sceneOn&&!contentOn;
 // Kamery: przy treści/udostępnianiu na komputerze idą do kolumny bocznej (nie zasłaniają slajdu), na telefonie — pasek pod sceną.
 // Przypinanie (19.12.2026): kliknięta osoba na dużym obrazie, reszta w pasku pod nią; drugie kliknięcie odpina.
 const pin=(id)=>()=>setPinned(v=>v===id?null:id);
 const meTile=(compact,props={})=><VideoTile compact={compact} stream={background.viewStream} name={self?.display_name||"Ja"} local off={peer.isVideoOff} muted={peer.isMuted} host={isHost} {...props}/>;
 const personTile=(p,compact,props={})=><VideoTile compact={compact} key={p.user_id} stream={streams[p.user_id]} name={p.display_name} off={p.is_video_off} muted={p.is_muted} host={p.is_host} speaking={speaking?.get?.(p.user_id)} {...props}/>;
 const cameraTiles=(compact,pinnable=false)=><>
  {canSpeak&&meTile(compact,pinnable?{onPin:pin("me"),pinned:pinned==="me"}:{})}
  {visible.map(p=>personTile(p,compact,pinnable?{onPin:pin(p.user_id),pinned:pinned===p.user_id}:{}))}
 </>;
 const pinnedOk=pinned&&(pinned==="me"?canSpeak:visible.some(p=>p.user_id===pinned));
 const shareTiles=<>{peer.isScreenSharing&&<VideoTile stream={peer.screenStream} name="Mój ekran" local share/>}{shared.map(([id,s])=><VideoTile key={"s"+id} stream={s} name={members.find(p=>p.user_id===id)?.display_name} share/>)}</>;
 const focusMode=contentOn||(showShare&&layout==="spotlight");
 const speakerCount=(canSpeak?1:0)+visible.length;
 const gridCols=speakerCount<=1?"grid-cols-1":speakerCount<=4?"grid-cols-1 sm:grid-cols-2":"grid-cols-2 xl:grid-cols-3";

 const tabs=[
  ["chat","Czat",MessageCircle,unreadChat],
  ["questions","Pytania",MessageSquareText,openQuestions],
  ["people","Osoby",Users,isHost?(snap.lobby?.length||0):0],
  ["poll","Ankieta",BarChart3,snap.poll?.is_active&&snap.poll?.my_vote==null&&!isHost?1:0],
 ];
 const openTab=(t)=>{setTab(t);setSheet(true);};
 const hostToolsEl=<section className={ui.panel+" p-3 space-y-3"} aria-label="Narzędzia prowadzącego">
     <div className="flex flex-wrap gap-2">
      {snap.status==="waiting"&&<button className={ui.primary} onClick={()=>run("start")}><Radio size={17}/> Rozpocznij spotkanie</button>}
      <button className={ui.control} onClick={()=>{const q=quality.width===1280?HD_VIDEO_RESOLUTION:DEFAULT_VIDEO_RESOLUTION;setQuality(q);peerRef.current.changeVideoQuality(q);}}>Jakość obrazu: {quality.width===1280?"720p":"1080p"}</button>
      <button className={ui.control+" sm:hidden"} onClick={recording.on?recording.stop:recording.start}>{recording.on?"Zakończ nagranie":"Nagraj"}</button>
      <button className={clean.on?ui.danger:ui.control} onClick={clean.on?clean.stop:clean.start} title="Tylko Ty i osoby na scenie, plik na Twoim komputerze — do obróbki">{clean.on?<><Square size={14}/> Zakończ nagrywanie na komputer</>:<><CircleDot size={14}/> Nagraj na komputer (Ty i prelegenci)</>}</button>
      <button className={ui.control} onClick={muteAll}><VolumeX size={15}/> Wycisz wszystkich</button>
      <button className={ui.danger} onClick={()=>{if(window.confirm("Zakończyć spotkanie dla wszystkich?"))run("end")}}>Zakończ dla wszystkich</button>
     </div>
     <SceneHostBar bridge={bridge} control={ui.control} primary={ui.primary} onSceneShown={()=>{if(!peerRef.current.isMuted)peerRef.current.toggleMute().catch(console.warn);setNote("Mikrofon wyciszony na czas sceny Studia. Włącz go, gdy zaczniesz mówić.");}}/>
     <CtaHostForm bridge={bridge} control={ui.control} primary={ui.primary} title={title}/>
    </section>;

 const panel=<div className="flex h-full min-h-0 flex-col">
  <div className="grid grid-cols-4 gap-1 border-b border-white/10 p-1" role="tablist">
   {tabs.map(([k,label,Icon,n])=><button key={k} role="tab" aria-label={n?`${label} (${n})`:label} aria-selected={tab===k} onClick={()=>setTab(k)} className={`flex items-center justify-center gap-1 rounded-md px-1 py-2 text-xs sm:text-sm ${tab===k?"bg-[#C9A24A]/15 text-[#E6C57C]":"text-[#F5EFE1]/70 hover:bg-white/5"}`}><Icon size={15}/><span>{label}</span><Badge n={n}/></button>)}
  </div>
  <div className="min-h-0 flex-1 overflow-y-auto p-3" role="tabpanel">
   {tab==="people"&&<PeoplePanel snap={snap} userId={userId} isHost={isHost} run={run}/>}
   {tab==="chat"&&<ChatPanel messages={snap.messages} userId={userId} isHost={isHost} muted={!!self?.chat_muted} sendChat={signaling.sendChat} run={run}/>}
   {tab==="questions"&&<QuestionsPanel questions={questions} pinned={snap.pinned} userId={userId} isHost={isHost} mode={mode} muted={!!self?.chat_muted} sendChat={signaling.sendChat} run={run}/>}
   {tab==="poll"&&<StudioPoll poll={snap.poll} host={isHost} action={signaling.action} control={ui.control} primary={ui.primary}/>}
  </div>
 </div>;

 return <section className="fixed inset-0 z-[200] flex flex-col bg-[#0C0C0D] text-[#F5EFE1] overflow-hidden" aria-label="Studio spotkań EXLIVE">
  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-3 py-3 md:px-5">
   <div className="min-w-0">
    <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#C9A24A]">Exmortis · EXLIVE
     {snap.status==="live"&&<span className="inline-flex items-center gap-1 rounded-full bg-red-700/90 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white"><span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse"/>Na żywo</span>}
     {(recording.on||clean.on)&&<span className="inline-flex items-center gap-1 rounded-full border border-red-500 px-2 py-0.5 text-[10px] text-red-300"><CircleDot size={10}/>REC</span>}
    </div>
    <h2 className="shop-heading truncate text-xl md:text-2xl">{title}</h2>
   </div>
   <div className="flex items-center gap-3 text-xs text-[#F5EFE1]/65">
    {liveSince&&<Clock since={liveSince}/>}
    {isHost&&initial.invite_url&&<button className={ui.primary+" !min-h-8 !py-1"} onClick={invite}>{copied?<Check size={14}/>:<UserPlus size={14}/>}<span className="hidden sm:inline">{copied?"Skopiowano link":"Zaproś"}</span></button>}
    <span title={ice.turnEnabled?"Połączenie przez ExpressTURN":"Połączenie bezpośrednie"}>{signaling.isConnected?"● Połączono":"○ Ponawianie…"}</span>
    <span className="inline-flex items-center gap-1"><Users size={14}/>{members.length+1}</span>
   </div>
  </header>

  {isHost&&snap.lobby?.length>0&&<div className="flex flex-wrap items-center gap-2 border-b border-[#C9A24A]/40 bg-[#C9A24A]/10 px-3 py-2 md:px-5" role="status" aria-live="polite">
   <span className="text-xs uppercase tracking-[0.18em] text-[#E6C57C]">W poczekalni</span>
   {snap.lobby.slice(0,3).map(p=><span key={p.user_id} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 py-1 pl-3 pr-1 text-sm">{p.display_name}
    <button className={ui.small+" !border-[#C9A24A] !text-[#E6C57C]"} onClick={()=>run("admit",{target:p.user_id})}>Wpuść</button>
    <button className={ui.small} onClick={()=>run("kick",{target:p.user_id})}>Odrzuć</button></span>)}
   {snap.lobby.length>3&&<button className={ui.small} onClick={()=>openTab("people")}>+{snap.lobby.length-3} — zobacz wszystkich</button>}
  </div>}
  {(note||signaling.error||peer.error||stage.error)&&<p className="border-b border-amber-900/40 bg-amber-950/30 px-4 py-2 text-sm text-amber-200" role="status">{note||signaling.error||peer.error||stage.error}</p>}

  <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_360px]">
   <div className="flex min-w-0 min-h-0 flex-col space-y-3 overflow-y-auto p-3 md:p-4 [&>*]:shrink-0">
    {!isHost&&<RecBanner on={!!snap.state?.rec}/>}
    {!isHost&&<CtaView cta={snap.state?.cta}/>}
    <PinnedQuestion pinned={snap.pinned}/>
    <div className="relative">
     <ReactionsOverlay flying={reactions.flying}/>
     {sceneVis&&<SceneView scene={scene} preview={isHost}/>}
     {contentOn&&<RoomStage content={content} isHost={isHost} publish={stage.publish}/>}
     {isHost&&contentOn&&sceneOn&&<p className="text-xs text-[#E6C57C]">Na wizji: Pokaż. Scena Studia wróci po „Zakończ pokazywanie”.</p>}
     {!sceneVis&&!contentOn&&showShare&&layout==="spotlight"&&<div className="grid gap-2">{shareTiles}</div>}
     {!sceneVis&&!focusMode&&canSpeak&&visible.length===1&&!showShare&&<div className="relative mx-auto w-full" style={{maxWidth:`min(100%, calc((100dvh - 260px) * ${remoteRatio.toFixed(4)}))`}}>
       <VideoTile fit="adapt" onRatio={setRemoteRatio} stream={streams[visible[0].user_id]} name={visible[0].display_name} off={visible[0].is_video_off} muted={visible[0].is_muted} host={visible[0].is_host} speaking={speaking?.get?.(visible[0].user_id)}/>
       <div className="absolute right-2 top-2 z-10 w-20 shadow-xl sm:right-3 sm:top-3 sm:w-36 lg:w-44"><VideoTile fit="adapt" compact stream={background.viewStream} name={self?.display_name||"Ja"} local off={peer.isVideoOff} muted={peer.isMuted} host={isHost}/></div>
     </div>}
     {!sceneVis&&!focusMode&&pinnedOk&&speakerCount>2&&<div className="space-y-2">
       <div className="mx-auto w-full" style={{maxWidth:"min(100%, calc((100dvh - 400px) * 16 / 9))"}}>{pinned==="me"?meTile(false,{onPin:pin("me"),pinned:true}):personTile(visible.find(p=>p.user_id===pinned),false,{onPin:pin(pinned),pinned:true})}</div>
       <div className="flex justify-center gap-2 overflow-x-auto pb-1 [&>*]:w-40 [&>*]:shrink-0 sm:[&>*]:w-48">
        {canSpeak&&pinned!=="me"&&meTile(true,{onPin:pin("me")})}
        {visible.filter(p=>p.user_id!==pinned).map(p=>personTile(p,true,{onPin:pin(p.user_id)}))}
       </div>
     </div>}
     {!sceneVis&&!focusMode&&!(pinnedOk&&speakerCount>2)&&!(canSpeak&&visible.length===1&&!showShare)&&<div className={`grid gap-2 ${gridCols}`}>
       {layout==="grid"&&showShare&&shareTiles}
       {cameraTiles(false,true)}
       {!canSpeak&&!visible.length&&<div className="grid aspect-video place-content-center rounded-xl border border-white/10 bg-[#121212] p-8 text-center text-[#F5EFE1]/70">Oczekiwanie na prowadzącego.</div>}
     </div>}
    </div>
    {/* Kamery przy scenie: telefon i tablet pod sceną (pasek), komputer — w kolumnie bocznej. */}
    {(focusMode||(sceneVis&&isHost))&&speakerCount>0&&<div className="flex gap-2 overflow-x-auto pb-1 lg:hidden [&>*]:w-40 [&>*]:shrink-0">{cameraTiles(true)}</div>}
    {sceneVis&&!isHost&&speakerCount>0&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:hidden">{cameraTiles(true)}</div>}

    {mutedHint&&peer.isMuted&&<div role="status" className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#C9A24A]/50 bg-[#1a160f] px-3 py-2 text-sm text-[#F5EFE1]"><VolumeX size={16} className="text-[#E6C57C]"/>Mówisz, ale masz wyciszony mikrofon.<button className={ui.small+" !border-[#C9A24A] !text-[#E6C57C]"} onClick={()=>media("mic")}>Włącz mikrofon</button><span className="hidden text-xs text-[#F5EFE1]/60 sm:inline">albo przytrzymaj spację</span></div>}
    {/* Pasek sterowania */}
    <nav className="sticky bottom-0 z-10 -mx-3 !mt-auto flex flex-nowrap sm:flex-wrap items-start justify-around sm:justify-center gap-x-2 gap-y-3 border-t border-white/10 bg-[#0C0C0D]/95 px-2 pb-3 pt-3 backdrop-blur md:-mx-4" aria-label="Sterowanie pokojem">
     {canSpeak&&<>
      <button className={ui.round} onClick={()=>media("mic")} disabled={busy||!!self?.force_muted} aria-pressed={!peer.isMuted}><span className={peer.isMuted?ui.discOff:ui.disc}>{peer.isMuted?<MicOff size={20}/>:<Mic size={20}/>}</span>Mikrofon</button>
      <button className={ui.round} onClick={()=>media("cam")} disabled={busy} aria-pressed={!peer.isVideoOff}><span className={peer.isVideoOff?ui.discOff:ui.disc}>{peer.isVideoOff?<VideoOff size={20}/>:<Video size={20}/>}</span>Kamera</button>
      <button className={ui.round+" hidden sm:flex"} onClick={()=>media("screen")} disabled={busy||!navigator.mediaDevices?.getDisplayMedia} aria-pressed={peer.isScreenSharing}><span className={peer.isScreenSharing?ui.discOn:ui.disc}>{peer.isScreenSharing?<MonitorOff size={20}/>:<MonitorUp size={20}/>}</span>Ekran</button>
      {background.supported&&<button className={ui.round+" hidden sm:flex"} onClick={()=>setShowBackground(v=>!v)} aria-expanded={showBackground}><span className={background.choice.kind!=="none"?ui.discOn:ui.disc}><Droplets size={20}/></span>Tło</button>}
      <button className={ui.round+" hidden sm:flex"} onClick={()=>setShowDevices(v=>!v)} aria-expanded={showDevices} title="Kamera, mikrofon i głośniki"><span className={showDevices?ui.discOn:ui.disc}><Settings2 size={20}/></span>Urządzenia</button>
     </>}
     {!isHost&&<button className={ui.round} onClick={()=>setRaised(v=>!v)} aria-pressed={raised}><span className={raised?ui.discOn:ui.disc}><Hand size={20}/></span>{raised?"Opuść rękę":"Ręka"}</button>}
     <span className="hidden sm:contents"><ReactionPicker onPick={reactions.send} disabled={!!self?.chat_muted}/></span>
     {isHost&&<button className={ui.round+" hidden sm:flex"} onClick={()=>setStageMenu(v=>!v)} aria-expanded={stageMenu}><span className={contentOn?ui.discOn:ui.disc}><Presentation size={20}/></span>Pokaż</button>}
     {isHost&&<button className={ui.round+" hidden sm:flex"} onClick={recording.on?recording.stop:recording.start}><span className={recording.on?ui.discOff:ui.disc}>{recording.on?<Square size={18}/>:<CircleDot size={20}/>}</span>{recording.on?"Zakończ nagr.":"Nagraj"}</button>}
     <button className={ui.round+" hidden sm:flex"} onClick={()=>setLayout(v=>v==="spotlight"?"grid":"spotlight")}><span className={ui.disc}>{layout==="spotlight"?<LayoutGrid size={20}/>:<Focus size={20}/>}</span>{layout==="spotlight"?"Siatka":"Scena"}</button>
     <button className={ui.round+" lg:hidden"} onClick={()=>openTab(tab)}><span className={ui.disc}><MessageCircle size={20}/></span><span className="inline-flex items-center">Czat<Badge n={unreadChat+openQuestions+(isHost?(snap.lobby?.length||0):0)}/></span></button>
     {isHost&&<button className={ui.round+" hidden sm:flex"} onClick={()=>setHostTools(v=>!v)} aria-expanded={hostTools}><span className={hostTools?ui.discOn:ui.disc}><Settings2 size={20}/></span>Prowadzący</button>}
     <button className={ui.round+" sm:hidden"} onClick={()=>setMore(true)} aria-expanded={more}><span className={ui.disc}><MoreHorizontal size={20}/></span>Więcej</button>
     <button className={ui.round+" hidden sm:flex"} onClick={()=>visible.forEach(p=>peerRef.current.reconnectToPeer(p.user_id))} title="Połącz ponownie obraz i dźwięk"><span className={ui.disc}><RefreshCw size={18}/></span>Ponów</button>
     <button className={ui.round} onClick={leave}><span className={ui.discDanger}><PhoneOff size={20}/></span>Wyjdź</button>
    </nav>

    {showDevices&&canSpeak&&<DevicesPanel stream={peer.localStream} switchDevice={peerRef.current.switchDevice||(async()=>false)} onClose={()=>setShowDevices(false)}/>}
    {showBackground&&canSpeak&&<section className={ui.panel+" p-3 space-y-3"} aria-label="Tło kamery">
      <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Tło kamery {background.busy?"· przygotowanie…":""}</h3><button className={ui.small} onClick={()=>setShowBackground(false)} aria-label="Zamknij"><X size={14}/></button></div>
      <div className="flex flex-wrap gap-2">
        {[["none","Bez tła"],["blur-light","Lekkie rozmycie"],["blur-strong","Silne rozmycie"]].map(([kind,label])=><button key={kind} className={background.choice.kind===kind?ui.primary:ui.control} onClick={()=>background.choose({kind})}>{label}</button>)}
        {background.presets.map(p=><button key={p.id} className={background.choice.imageId===p.id?ui.primary:ui.control} onClick={()=>background.choose({kind:"image",imageId:p.id})}><img src={p.url} alt="" className="w-10 h-7 rounded object-cover"/>{p.name}</button>)}
        <input hidden ref={ownInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)background.setOwnImage(file);e.target.value="";}}/>
        <button className={ui.control} onClick={()=>ownInput.current?.click()}>Własny obraz</button>
        {background.ownUrl&&<button className={ui.control} onClick={()=>background.choose({kind:"image",imageId:"own"})}>Użyj własnego obrazu</button>}
        {background.ownUrl&&<button className={ui.control} onClick={background.clearOwnImage}>Usuń obraz</button>}
      </div>
    </section>}

    {isHost&&stageMenu&&<section className={ui.panel+" p-3 space-y-3"} aria-label="Pokaż na scenie">
      <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-[#E6C57C]">Pokaż na scenie</h3><button className={ui.small} onClick={()=>setStageMenu(false)} aria-label="Zamknij"><X size={14}/></button></div>
      <RoomContentMenu content={content} publish={stage.publish} onDone={()=>setStageMenu(false)}/>
    </section>}

    {isHost&&(clean.note||clean.on)&&<section className={ui.panel+" p-3 text-sm space-y-2"} aria-live="polite">
      {clean.on&&<p>Nagrywanie na komputer trwa · {clean.mb} MB · zapis: <strong className="text-[#E6C57C]">{clean.where}</strong>. Nagrywany jest tylko obraz i głos Twój oraz osób na scenie — bez czatu i paneli. {clean.toDisk?"Plik rośnie na dysku na bieżąco.":"Co 5 minut pobierze się kolejna część — jeśli przeglądarka zapyta o pobieranie wielu plików, zezwól."}</p>}
      {clean.note&&<p>{clean.note}</p>}
      {clean.on&&<button className={ui.danger} onClick={clean.stop}><Square size={14}/> Zakończ nagrywanie na komputer</button>}
    </section>}

    {isHost&&(recording.note||recording.on)&&<section className={ui.panel+" p-3 text-sm space-y-2"} aria-live="polite">
      {recording.on&&<p>Nagrywanie trwa · na serwerze: {Math.round(recording.sent/1048576)} MB. Nagrywana jest wybrana karta lub ekran razem z Twoim mikrofonem.</p>}
      {recording.note&&<p>{recording.note}</p>}
      {recording.link&&<div className="flex flex-wrap gap-2"><a className={ui.primary} href={recording.link} target="_blank" rel="noopener noreferrer">Otwórz nagranie</a><button className={ui.control} onClick={()=>navigator.clipboard?.writeText(recording.link)}><Copy size={14}/> Kopiuj link (ważny 7 dni)</button></div>}
    </section>}

    {isHost&&hostTools&&<div className="lg:hidden">{hostToolsEl}</div>}
   </div>

   {/* Kolumna boczna (komputer): kamery przy treści + zakładki. */}
   <aside className="hidden lg:flex min-h-0 flex-col gap-3 border-l border-white/10 p-3">
    {isHost&&(contentOn||sceneOn)&&<div className="shrink-0"><OnAir sceneVis={sceneVis} scene={scene} content={contentOn?content:null} cameras={speakerCount>1?"osób na scenie":"prowadzącego"}/></div>}
    {isHost&&hostTools&&<div className="max-h-[55%] shrink-0 overflow-y-auto">{hostToolsEl}</div>}
    {(focusMode||sceneVis)&&speakerCount>0&&<div className="grid max-h-[40%] shrink-0 grid-cols-2 gap-2 overflow-y-auto">{cameraTiles(true)}</div>}
    <div className={ui.panel+" min-h-0 flex-1 overflow-hidden"}>{panel}</div>
   </aside>
  </div>

  {/* Telefon: „Więcej” — rzadziej używane przyciski. */}
  {more&&<div className="fixed inset-0 z-[210] flex flex-col justify-end bg-black/60 sm:hidden" onClick={e=>{if(e.target===e.currentTarget)setMore(false);}}>
   <div className="rounded-t-2xl border-t border-white/15 bg-[#0f0f10] p-4 pb-6 text-[#F5EFE1]" role="dialog" aria-modal="true" aria-label="Więcej">
    <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold">Więcej</span><button className={ui.small} onClick={()=>setMore(false)} aria-label="Zamknij"><X size={14}/></button></div>
    <div className="grid grid-cols-4 gap-3" onClick={()=>setMore(false)}>
     {canSpeak&&background.supported&&<button className={ui.round} onClick={()=>setShowBackground(v=>!v)}><span className={background.choice.kind!=="none"?ui.discOn:ui.disc}><Droplets size={20}/></span>Tło</button>}
     {canSpeak&&<button className={ui.round} onClick={()=>setShowDevices(v=>!v)}><span className={ui.disc}><Settings2 size={20}/></span>Urządzenia</button>}
     {isHost&&<button className={ui.round} onClick={()=>setStageMenu(v=>!v)}><span className={contentOn?ui.discOn:ui.disc}><Presentation size={20}/></span>Pokaż</button>}
     {isHost&&<button className={ui.round} onClick={()=>setHostTools(v=>!v)}><span className={hostTools?ui.discOn:ui.disc}><Settings2 size={20}/></span>Prowadzący</button>}
     {isHost&&<button className={ui.round} onClick={recording.on?recording.stop:recording.start}><span className={recording.on?ui.discOff:ui.disc}>{recording.on?<Square size={18}/>:<CircleDot size={20}/>}</span>{recording.on?"Zakończ nagr.":"Nagraj"}</button>}
     <button className={ui.round} onClick={()=>visible.forEach(p=>peerRef.current.reconnectToPeer(p.user_id))}><span className={ui.disc}><RefreshCw size={18}/></span>Ponów</button>
    </div>
    <div className="mt-4 flex justify-center" onClick={e=>e.stopPropagation()}><ReactionPicker onPick={(r)=>{reactions.send(r);setMore(false);}} disabled={!!self?.chat_muted}/></div>
   </div>
  </div>}

  {/* Telefon: panel boczny jako arkusz od dołu. */}
  {sheet&&<div className="fixed inset-0 z-[210] flex flex-col justify-end bg-black/60 lg:hidden" onClick={e=>{if(e.target===e.currentTarget)setSheet(false);}}>
   <div className="flex h-[78svh] flex-col rounded-t-2xl border-t border-white/15 bg-[#0f0f10] text-[#F5EFE1]" role="dialog" aria-modal="true" aria-label="Czat, pytania i osoby">
    <div className="flex items-center justify-between px-3 pt-3"><span className="mx-auto h-1 w-10 rounded-full bg-white/20"/><button className={ui.small} onClick={()=>setSheet(false)} aria-label="Zamknij"><X size={14}/></button></div>
    <div className="min-h-0 flex-1">{panel}</div>
   </div>
  </div>}
 </section>;
}
