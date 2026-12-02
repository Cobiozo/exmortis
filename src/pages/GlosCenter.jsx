import React from "react";
import GlosShell from "@/components/exmortis/glos/center/GlosShell";
import { GlosAlbumy, GlosMuzyka, GlosSzukaj } from "@/components/exmortis/glos/center/GlosViews";
import GlosPodcastPanel from "@/components/exmortis/glos/GlosPodcastPanel";
import GlosAlbum from "@/pages/GlosAlbum";

// Podstrony centrum Głosu (2.12.2026, etap 2): /glos/muzyka, /glos/albumy, /glos/podcast, /glos/szukaj
// oraz strony wydawnictw — wszystkie we wspólnym układzie z menu Głosu. Strona /glos to nadal strona CMS
// (moduł „Głos: centrum”), dzięki temu bloki pod spodem (WhatsApp, gość, spotkania) edytuje się w panelu.
const VIEWS = {
  muzyka: GlosMuzyka,
  albumy: GlosAlbumy,
  szukaj: GlosSzukaj,
  album: GlosAlbum,
  podcast: () => (
    <div>
      <h1 className="exm-h2 mb-6">Podcast</h1>
      <GlosPodcastPanel />
    </div>
  ),
};

export default function GlosCenter({ view }) {
  const View = VIEWS[view] || GlosMuzyka;
  return <main><GlosShell><View /></GlosShell></main>;
}
