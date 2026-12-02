import React from "react";
import GlosShell from "@/components/exmortis/glos/center/GlosShell";
import { GlosAlbumy, GlosMuzyka, GlosSzukaj } from "@/components/exmortis/glos/center/GlosViews";
import GlosPodcast from "@/components/exmortis/glos/center/GlosPodcast";
import GlosAlbum from "@/pages/GlosAlbum";
import { GlosWieczor, GlosWieczoryList } from "@/components/exmortis/glos/center/GlosWieczory";
import { GlosBibliotekaView, GlosMojaPlaylista } from "@/components/exmortis/glos/center/GlosBiblioteka";

// Podstrony centrum Głosu (2.12.2026, etap 2): /glos/muzyka, /glos/albumy, /glos/podcast, /glos/szukaj
// oraz strony wydawnictw — wszystkie we wspólnym układzie z menu Głosu. Strona /glos to nadal strona CMS
// (moduł „Głos: centrum”), dzięki temu bloki pod spodem (WhatsApp, gość, spotkania) edytuje się w panelu.
const VIEWS = {
  muzyka: GlosMuzyka,
  albumy: GlosAlbumy,
  szukaj: GlosSzukaj,
  album: GlosAlbum,
  podcast: GlosPodcast,
  wieczory: GlosWieczoryList,
  wieczor: GlosWieczor,
  biblioteka: GlosBibliotekaView,
  playlista: GlosMojaPlaylista,
};

export default function GlosCenter({ view }) {
  const View = VIEWS[view] || GlosMuzyka;
  return <main><GlosShell><View /></GlosShell></main>;
}
