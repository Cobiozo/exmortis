import React from "react";
import { useParams } from "react-router-dom";
import { useNoIndex } from "@/lib/useNoIndex";
import GuestJoin from "@/components/studio/GuestJoin";

// /pokoj/:slug — stały pokój prowadzącego (EXLIVE, 17.12.2026). Adres prowadzi tylko do poczekalni.
export default function PokojOsobisty() {
  useNoIndex();
  const { slug } = useParams();
  return <GuestJoin mode="personal" slug={slug} />;
}
