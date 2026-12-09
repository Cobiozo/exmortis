import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink, Mic, Music, PenLine, Settings, Video } from "lucide-react";
import EpisodesTab from "@/components/admin/podcast/EpisodesTab";
import PlaylistsTab from "@/components/admin/podcast/PlaylistsTab";
import GuestsTab from "@/components/admin/podcast/GuestsTab";
import KomentarzeTab from "@/components/admin/podcast/KomentarzeTab";
import SettingsTab from "@/components/admin/podcast/SettingsTab";
import SongsTab from "@/components/admin/podcast/SongsTab";
import MusicPlaylistsTab from "@/components/admin/podcast/MusicPlaylistsTab";
import ApplicationsTab from "@/components/admin/applications/ApplicationsTab";
import WideoAdmin from "@/components/admin/glos/video/WideoAdmin";
import KolekcjeTab from "@/components/admin/glos/video/KolekcjeTab";
import { APP } from "@/components/admin/applications/appUtils";
import PlaysBox from "./PlaysBox";
import { ViewTabs } from "@/components/admin/ui/kit";

// Głos w panelu (27.11.2026): jedna sekcja zamiast „Głos” i „Podcast” — jak na stronie /glos:
// Podcast (odcinki, sezony i serie, goście, zgłoszenia gości), Muzyka (utwory, playlisty), Ustawienia.
// Widok i zakładka w adresie (?widok=muzyka&tab=utwory), więc link z maila albo zakładki przeglądarki trafia w to samo miejsce.
const AREAS = [
  ["podcast", "Podcast", Mic, [
    ["odcinki", "Odcinki", EpisodesTab],
    ["sezony", "Sezony i serie", PlaylistsTab],
    ["komentarze", "Komentarze", KomentarzeTab],
    ["goscie", "Goście", GuestsTab],
    ["zgloszenia", "Zgłoszenia gości", ApplicationsTab],
  ]],
  ["muzyka", "Muzyka", Music, [
    ["utwory", "Utwory", SongsTab],
    ["playlisty", "Playlisty muzyczne", MusicPlaylistsTab],
  ]],
  ["wideo", "Wideo", Video, [
    ["filmy", "Filmy", WideoAdmin],
    ["kolekcje", "Kolekcje", KolekcjeTab],
  ]],
  ["ustawienia", "Ustawienia", Settings, [
    ["podcast", "Podcast i RSS", SettingsTab],
    ["odtworzenia", "Odtworzenia", PlaysBox],
  ]],
];
const KEY = "exm_admin_glos";
const remembered = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };

export default function GlosAdmin() {
  const [params, setParams] = useSearchParams();
  const mem = remembered();
  const areaKey = AREAS.some(([k]) => k === params.get("widok")) ? params.get("widok") : AREAS.some(([k]) => k === mem.widok) ? mem.widok : "podcast";
  const area = AREAS.find(([k]) => k === areaKey);
  const tabs = area[3];
  const tabKey = tabs.some(([k]) => k === params.get("tab")) ? params.get("tab") : tabs.some(([k]) => k === mem[areaKey]) ? mem[areaKey] : tabs[0][0];
  const Cur = tabs.find(([k]) => k === tabKey)[2];
  const [fresh, setFresh] = useState(0); // nowe zgłoszenia gości

  useEffect(() => { APP.count({ status: "nowe" }).then((n) => setFresh(Number(n) || 0)).catch(() => {}); }, [areaKey, tabKey]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ ...remembered(), widok: areaKey, [areaKey]: tabKey })); } catch { /* bez pamięci */ } }, [areaKey, tabKey]);

  const go = (widok, tab) => setParams(tab ? { widok, tab } : { widok }, { replace: true });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Głos" className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-auto sm:grid-cols-4">
          {AREAS.map(([k, label, Icon]) => {
            const on = k === areaKey;
            return (
              <button key={k} role="tab" aria-selected={on} onClick={() => go(k)}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3 border text-sm transition-colors ${on ? "border-[#C9A24A] bg-[#C9A24A] text-[#0A0A0B] font-semibold" : "hairline text-foreground/70 hover:text-foreground hover:border-[#C9A24A]/50"}`}>
                <Icon className="h-4 w-4" /> {label}
                {k === "podcast" && fresh > 0 && <span className={`ml-1 rounded-full px-1.5 text-[10px] font-mono ${on ? "bg-[#0A0A0B] text-[#C9A24A]" : "bg-[#C9A24A] text-[#0A0A0B]"}`}>{fresh}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <Link to="/admin/tresci?slug=glos" className="inline-flex items-center gap-1.5 text-foreground/60 hover:gold-text"><PenLine className="h-3.5 w-3.5" /> Tekst strony /glos</Link>
          <a href="/glos" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-foreground/60 hover:gold-text"><ExternalLink className="h-3.5 w-3.5" /> Zobacz stronę</a>
        </div>
      </div>

      <ViewTabs tabs={tabs.map(([k, label]) => [k, label, k === "zgloszenia" && fresh > 0 ? fresh : null])} value={tabKey} onChange={(k) => go(areaKey, k)} label={area[1]} />

      <Cur key={`${areaKey}-${tabKey}`} />
    </div>
  );
}