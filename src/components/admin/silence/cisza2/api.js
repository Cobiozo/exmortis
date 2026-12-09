import { base44 } from "@/api/base44Client";

// Panel CISZY 2.0 (9.12.2026): wszystkie operacje przez funkcję `cisza` (rola admin sprawdzana na serwerze).
export const cisza = async (action, payload = {}) => {
  try { return (await base44.functions.invoke("cisza", { action, ...payload })).data; }
  catch (e) { throw new Error(e?.response?.data?.error || "Nie udało się połączyć z serwerem. Spróbuj ponownie."); }
};
export const inp = "w-full bg-[#0A0A0B] border hairline px-3 py-2 text-sm focus:border-[#C9A24A] focus:outline-none";
export const lbl = "block text-xs text-foreground/60 space-y-1.5";
export const btnIcon = "grid h-9 w-9 place-items-center text-foreground/50 hover:text-[#C9A24A] disabled:opacity-20";
