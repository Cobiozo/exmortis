import React from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useNoIndex } from "@/lib/useNoIndex";
import GuestJoin from "@/components/studio/GuestJoin";

// /pokoj/:slug — stały pokój prowadzącego (EXLIVE, 17.12.2026). Adres prowadzi tylko do poczekalni.
export default function PokojOsobisty() {
  useNoIndex();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const z = params.get("z") || "";
  // ?z=… — jednorazowe zaproszenie (wejście tylko do jednej rozmowy).
  return z ? <GuestJoin mode="invite" slug={slug} z={z} /> : <GuestJoin mode="personal" slug={slug} />;
}
