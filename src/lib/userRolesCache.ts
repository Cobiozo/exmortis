import { supabase } from "@/integrations/supabase/client";
import { withAuthTimeout } from "./authRecovery";

/** One shared, short-lived roles request per user, so page switches don't refetch roles in every header/guard. */
const TTL = 60_000;
const ROLE_READ_TIMEOUT_MS = 12_000;
const cache = new Map<string, { at: number; p: Promise<string[]> }>();
export function fetchUserRoles(uid: string): Promise<string[]> {
  const hit = cache.get(uid);
  if (hit && Date.now() - hit.at < TTL) return hit.p;
  const p = withAuthTimeout(supabase.from("user_roles").select("role").eq("user_id", uid), ROLE_READ_TIMEOUT_MS)
    .then(({ data, error }) => { if (error) throw error; return (data || []).map((r: any) => r.role as string); })
    .catch((e) => {
      // A late failure from an older request must not remove a newer login's read.
      if (cache.get(uid)?.p === p) cache.delete(uid);
      throw e;
    });
  cache.set(uid, { at: Date.now(), p });
  return p;
}
export const clearUserRolesCache = () => cache.clear();
