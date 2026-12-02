import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import GlosShell from "./center/GlosShell";
import { GlosStart } from "./center/GlosViews";

// /glos — moduł CMS „Głos: centrum” (2.12.2026, etap 2): strona główna Głosu z menu Głosu.
// Stare odnośniki /glos#muzyka i /glos#podcast prowadzą do nowych podstron (/glos/muzyka, /glos/podcast).
export default function GlosLibrary() {
  const navigate = useNavigate();
  useEffect(() => {
    const h = window.location.hash.replace("#", "");
    if (h === "muzyka" || h === "podcast") navigate(`/glos/${h}`, { replace: true });
  }, [navigate]);
  return <GlosShell><GlosStart /></GlosShell>;
}
