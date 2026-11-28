import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, Download, Mail } from "lucide-react";
import { base44 } from "@/api/base44Client";
import MessageForm from "@/components/admin/library/MessageForm";
import { SkeletonList, EmptyState, Notice } from "@/components/admin/ui/kit";

// Kto ma ten produkt (28.11.2026): aktywne dostępy bez próbek i kont testowych; CSV i wiadomość w koncie
// do osób z kontem (wiadomości w koncie trafiają tylko do zalogowanych — reszta jest w CSV).
const osob = (n) => (n === 1 ? "osoba" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "osoby" : "osób");
const day = (s) => (s ? new Date(s).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "");
const SRC = { zakup: "zakup", darmowy: "darmowy", reczny: "nadany ręcznie", pakiet: "pakiet" };

export default function HoldersPanel({ product, onClose }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [write, setWrite] = useState(false);
  useEffect(() => {
    base44.functions.invoke("adminProducts", { action: "holders", id: product.id })
      .then((r) => setRows(r.data.holders || []))
      .catch((e) => setErr(e?.response?.data?.error || "Nie udało się wczytać listy."));
  }, [product.id]);

  const withAccount = (rows || []).filter((r) => r.has_account).map((r) => r.email);
  const csv = () => {
    const lines = [["email", "od", "zrodlo", "wazny_do", "konto"], ...(rows || []).map((r) => [r.email, r.since || "", r.source || "", r.valid_until || "", r.has_account ? "tak" : "nie"])];
    const blob = new Blob(["﻿" + lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `dostep-${product.slug || product.id}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Kto ma ten produkt">
      <div className="absolute inset-0 bg-[#0A0A0B]/85" onClick={onClose} />
      <div className="relative w-full max-w-2xl border border-[#C9A24A]/30 bg-[#0D0D0E] p-6 md:p-8 my-8 space-y-5">
        <button onClick={onClose} className="absolute top-4 right-4 text-foreground/40 hover:text-foreground" aria-label="Zamknij"><X className="h-4 w-4" /></button>
        <div>
          <p className="technical text-[9px] gold-text mb-2">KTO MA TEN PRODUKT</p>
          <h3 className="relic-heading text-2xl mb-1">{product.name}</h3>
          <p className="text-sm text-foreground/60">
            {rows ? `${rows.length} ${osob(rows.length)} z aktywnym dostępem · z kontem: ${withAccount.length}` : "Wczytuję…"}
          </p>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
        {!rows && !err ? <SkeletonList rows={4} h="h-10" /> : rows && !rows.length ? (
          <EmptyState>Nikt nie ma jeszcze dostępu do tego produktu (konta testowe i próbki są pominięte).</EmptyState>
        ) : rows && (
          <>
            <div className="max-h-72 overflow-y-auto border hairline text-xs divide-y divide-[#3D3D3F]/40">
              {rows.map((r) => (
                <div key={r.email} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                  <Link to={`/admin/klienci?email=${encodeURIComponent(r.email)}`} onClick={onClose} className="text-foreground/85 break-all hover:gold-text underline-offset-2 hover:underline">{r.email}</Link>
                  <span className="text-foreground/45">
                    {SRC[r.source] || r.source || ""}{r.since ? ` · od ${day(r.since)}` : ""}{r.valid_until ? ` · do ${day(r.valid_until)}` : ""}{r.has_account ? " · konto" : ""}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={csv} className="btn-ghost !px-4 !py-2 text-[10px]"><Download className="h-4 w-4" /> Pobierz CSV</button>
              <button type="button" onClick={() => setWrite(true)} disabled={!withAccount.length} className="btn-ghost !px-4 !py-2 text-[10px] disabled:opacity-40"
                title={withAccount.length ? "Wiadomość pojawi się w Moim koncie (i mailem, jeśli powiadomienia są włączone)" : "Nikt z tej listy nie ma konta"}>
                <Mail className="h-4 w-4" /> Napisz w koncie ({withAccount.length})
              </button>
            </div>
            <p className="text-[11px] text-foreground/45">Wiadomość w koncie dostaną tylko osoby z kontem. Do pozostałych możesz napisać mailem, korzystając z pliku CSV.</p>
          </>
        )}
      </div>
      {write && (
        <MessageForm open onClose={() => setWrite(false)} onDone={() => setWrite(false)}
          presetTarget={{ kind: "osoba", emails: withAccount, group_id: "", group_mode: "OBECNI_I_PRZYSZLI", exceptions_add: [], exceptions_drop: [] }} />
      )}
    </div>
  );
}
