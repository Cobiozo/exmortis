import { SUPABASE_URL, ANON_KEY } from "./exmSupabase";
import { supaBearer } from "./exmAuth";

// This module deliberately bypasses the legacy adapter.
export async function studioCall(action, payload = {}, signal) {
  const jwt = await supaBearer().catch(() => null);
  const r = await fetch(`${SUPABASE_URL}/functions/v1/studioRoom`, {
    method: "POST", headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt || ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, action }), signal: signal || AbortSignal.timeout(15000)
  });
  const result = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(result.error || "Nie udało się połączyć ze Studio");
    e.status = r.status;
    e.response = { status: r.status, data: result };
    throw e;
  }
  return result;
}
