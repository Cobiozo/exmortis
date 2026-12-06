import React from "react";
import { Navigate, useParams } from "react-router-dom";

// Stare adresy nagrań (do 6.12.2026) → nowa zakładka Wideo. Linki z maili dalej działają.
export default function WieczoryRedirect() {
  const { slug } = useParams();
  return <Navigate to={slug ? `/glos/wideo/${slug}` : "/glos/wideo"} replace />;
}