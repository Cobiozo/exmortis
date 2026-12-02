import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { isPublic, hasAudio, ytId } from "@/components/exmortis/glos/musicUtils";

// Biblioteka Głos dla Studia: opublikowane utwory (własne audio albo tylko YouTube) i playlisty muzyczne.
export default function useStudioLibrary() {
  const [lib, setLib] = useState(null);
  useEffect(() => {
    let off = false;
    Promise.all([
      base44.entities.Utwor.filter({ widoczny: true }, { sort: "kolejnosc", limit: 300 }).then((r) => r.items || r || []).catch(() => []),
      base44.entities.PodcastPlaylist.filter({ widoczna: true }, { sort: "kolejnosc", limit: 50 }).then((r) => r.items || r || []).catch(() => []),
    ]).then(([songs, pls]) => {
      if (off) return;
      const list = (Array.isArray(songs) ? songs : []).filter((s) => isPublic(s) && (hasAudio(s) || ytId(s)));
      const playlists = (Array.isArray(pls) ? pls : []).filter((p) => p.typ === "muzyka" && p.utwory?.length);
      setLib({ songs: list, playlists });
    });
    return () => { off = true; };
  }, []);
  return lib;
}
