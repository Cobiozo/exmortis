import { useState, useEffect } from "react";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  StickyNote, Plus, Trash2, Edit3, Clock, Bookmark, BookmarkCheck, X, Check, Download
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ContextualHint } from "@/components/ContextualHint";

interface Note {
  id: string;
  content: string;
  video_timestamp_seconds: number | null;
  is_bookmark: boolean;
  created_at: string;
}

interface MeetingNotesProps {
  meetingId: string;
  meetingTitle: string;
  currentTime: number;
  onSeekTo?: (seconds: number) => void;
  onPause?: () => void;
  onResume?: () => void;
  onNoteAdded?: () => void;
}

const formatTimestamp = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const MeetingNotes = ({
  meetingId, meetingTitle, currentTime, onSeekTo, onPause, onResume, onNoteAdded
}: MeetingNotesProps) => {
  const { t } = useTranslation();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [newNoteContent, setNewNoteContent] = useState("");
  const [addWithTimestamp, setAddWithTimestamp] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);

  useEffect(() => {
    if (isOpen) loadNotes();
  }, [isOpen, meetingId]);

  const loadNotes = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from("meeting_notes" as any)
        .select("*")
        .eq("meeting_id", meetingId)
        .eq("user_id", user.id)
        .order("video_timestamp_seconds", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      setNotes((data as any[]) || []);
      const bookmark = (data as any[])?.find((n: any) => n.is_bookmark && !n.content);
      setIsBookmarked(!!bookmark);
    } catch (error) {
      console.error("Error loading notes:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddNote = async () => {
    if (!newNoteContent.trim()) return;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from("meeting_notes" as any).insert({
        user_id: user.id, meeting_id: meetingId,
        content: newNoteContent.trim(),
        video_timestamp_seconds: addWithTimestamp ? Math.floor(currentTime) : null,
        is_bookmark: false,
      } as any);
      if (error) throw error;
      setNewNoteContent("");
      setIsOpen(false);
      loadNotes();
      toast.success(t('training.notes.noteAdded'));
      if (addWithTimestamp) onNoteAdded?.();
      onResume?.();
    } catch (error) {
      console.error("Error adding note:", error);
      toast.error(t('training.notes.errorAdding'));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateNote = async () => {
    if (!editingNote || !editContent.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("meeting_notes" as any)
        .update({ content: editContent.trim() } as any).eq("id", editingNote.id);
      if (error) throw error;
      setEditingNote(null); setEditContent("");
      loadNotes();
      toast.success(t('training.notes.noteUpdated'));
      onResume?.();
    } catch (error) {
      console.error("Error updating note:", error);
      toast.error(t('training.notes.errorUpdating'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!deleteNoteId) return;
    try {
      const { error } = await supabase.from("meeting_notes" as any).delete().eq("id", deleteNoteId);
      if (error) throw error;
      setDeleteNoteId(null);
      loadNotes();
      toast.success(t('training.notes.noteDeleted'));
    } catch (error) {
      console.error("Error deleting note:", error);
      toast.error(t('training.notes.errorDeleting'));
    }
  };

  const handleToggleBookmark = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      if (isBookmarked) {
        const { error } = await supabase.from("meeting_notes" as any).delete()
          .eq("meeting_id", meetingId).eq("user_id", user.id)
          .eq("is_bookmark", true).is("content", null);
        if (error) throw error;
        setIsBookmarked(false);
        toast.success(t('training.notes.bookmarkRemoved'));
      } else {
        const { error } = await supabase.from("meeting_notes" as any).insert({
          user_id: user.id, meeting_id: meetingId, content: "", is_bookmark: true,
        } as any);
        if (error) throw error;
        setIsBookmarked(true);
        toast.success(t('training.notes.bookmarkAdded'));
      }
      loadNotes();
    } catch (error) {
      console.error("Error toggling bookmark:", error);
    }
  };

  const handleExportNotes = () => {
    const contentNotes = notes.filter(n => n.content);
    if (contentNotes.length === 0) { toast.error(t('training.notes.noNotesToExport')); return; }
    let exportContent = `# ${t('training.notes.title')}: ${meetingTitle}\n`;
    exportContent += `${t('training.notes.exportedAt')}: ${new Date().toLocaleString()}\n\n`;
    contentNotes.forEach((note, index) => {
      const timestamp = note.video_timestamp_seconds !== null
        ? `[${formatTimestamp(note.video_timestamp_seconds)}] ` : "";
      exportContent += `${index + 1}. ${timestamp}${note.content}\n\n`;
    });
    const blob = new Blob([exportContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notes-${meetingTitle.replace(/[^a-z0-9]/gi, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t('training.notes.exported'));
  };

  const contentNotes = notes.filter(n => n.content);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => { setIsOpen(open); if (open) onPause?.(); }}>
        <div className="flex items-center gap-2">
          <ContextualHint hintKey="first_meeting_note" title={t('hints.firstNoteTitle')} description={t('hints.firstNoteDesc')} side="bottom">
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <StickyNote className="h-4 w-4" />
                {t('training.notes.addNote')}
                {contentNotes.length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5">{contentNotes.length}</Badge>
                )}
              </Button>
            </DialogTrigger>
          </ContextualHint>
          <Button variant={isBookmarked ? "default" : "outline"} size="sm" onClick={handleToggleBookmark}
            title={isBookmarked ? t('training.notes.removeBookmark') : t('training.notes.addBookmark')}>
            {isBookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </Button>
        </div>

        <DialogContent className="max-w-lg w-[calc(100%-2rem)] sm:w-full max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2"><StickyNote className="h-5 w-5" />{t('training.notes.title')}</span>
              {contentNotes.length > 0 && (
                <Button variant="outline" size="sm" onClick={handleExportNotes}>
                  <Download className="h-4 w-4 mr-1" />{t('training.notes.export')}
                </Button>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
            <Card className="bg-secondary/30">
              <CardContent className="p-3 space-y-3">
                <Textarea placeholder={t('training.notes.placeholder')} value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)} className="min-h-[80px] resize-none" />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                    <Checkbox checked={addWithTimestamp}
                      onCheckedChange={(checked) => setAddWithTimestamp(!!checked)} />
                    <Clock className="h-4 w-4" />{formatTimestamp(currentTime)}
                  </label>
                  <Button size="sm" onClick={handleAddNote} disabled={!newNoteContent.trim() || saving}>
                    <Plus className="h-4 w-4 mr-1" />{t('training.notes.add')}
                  </Button>
                </div>
              </CardContent>
            </Card>
            <ScrollArea className="flex-1">
              <div className="space-y-2 pr-2">
                {loading ? (
                  <p className="text-sm text-muted-foreground text-center py-4">{t('common.loading')}</p>
                ) : contentNotes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">{t('training.notes.empty')}</p>
                ) : contentNotes.map((note) => (
                  <Card key={note.id} className="bg-card">
                    <CardContent className="p-3">
                      {editingNote?.id === note.id ? (
                        <div className="space-y-2">
                          <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} className="min-h-[60px] resize-none" />
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="ghost" onClick={() => { setEditingNote(null); setEditContent(""); }}><X className="h-4 w-4" /></Button>
                            <Button size="sm" onClick={handleUpdateNote} disabled={!editContent.trim() || saving}><Check className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm flex-1">{note.content}</p>
                            <div className="flex gap-1 flex-shrink-0">
                              <Button size="icon" variant="ghost" className="h-7 w-7"
                                onClick={() => { setEditingNote(note); setEditContent(note.content); }}>
                                <Edit3 className="h-3 w-3" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() => setDeleteNoteId(note.id)}>
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                          {note.video_timestamp_seconds !== null && (
                            <button onClick={() => onSeekTo?.(note.video_timestamp_seconds!)}
                              className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline">
                              <Clock className="h-3 w-3" />{formatTimestamp(note.video_timestamp_seconds)}
                            </button>
                          )}
                        </>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteNoteId} onOpenChange={() => setDeleteNoteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('training.notes.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('training.notes.deleteDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteNote}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
