import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Admin-editable V2 page content stored as JSON in app_settings (public read, admin-only write). */
export function useV2Setting<T>(key: string, fallback: T) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["v2-setting", key],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("setting_value").eq("setting_key", key).maybeSingle();
      if (!data?.setting_value) return null;
      try { return JSON.parse(data.setting_value) as T; } catch { return null; }
    },
  });
  const save = async (value: T) => {
    const { error } = await supabase.from("app_settings").upsert({ setting_key: key, setting_value: JSON.stringify(value) }, { onConflict: "setting_key" });
    if (error) throw error;
    qc.setQueryData(["v2-setting", key], value);
  };
  return { value: (q.data ?? fallback) as T, stored: q.data as T | null | undefined, loading: q.isLoading, save };
}

export type KTab = { key: string; label: string; visible: boolean; custom?: boolean };
export const DEFAULT_KTABS: KTab[] = [
  { key: "koncept", label: "Koncept", visible: true },
  { key: "formuly", label: "Formuły i skład", visible: true },
  { key: "test", label: "Test omega 3", visible: true },
  { key: "jakosc", label: "Jakość", visible: true },
  { key: "pochodzenie", label: "Pochodzenie", visible: true },
  { key: "dokumenty", label: "Wszystkie dokumenty", visible: true },
];

/** Tabs shown to readers: visible ones, saved order, any built-in missing from a stored list appended. */
export function visibleKTabs(stored: KTab[] | null | undefined): KTab[] {
  const list = stored?.length ? [...stored] : [...DEFAULT_KTABS];
  for (const d of DEFAULT_KTABS) if (!list.some((t) => t.key === d.key)) list.push(d);
  return list.filter((t) => t.visible && t.label.trim());
}

export const newTabKey = () => `wlasna-${Date.now().toString(36)}`;
