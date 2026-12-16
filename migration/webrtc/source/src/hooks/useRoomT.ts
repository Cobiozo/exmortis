import i18n from "@/lib/i18n";

/** Texts of the meeting room, lobby and device check: always Polish, whatever language the app is set to (owner's rule). */
export const roomT = (key: string, options?: string | Record<string, unknown>): string => {
  const extra = typeof options === "string" ? { defaultValue: options } : options || {};
  return String(i18n.t(key, { ...extra, lng: "pl", fallbackLng: "pl" } as never));
};

/** Drop-in for useTranslation() inside src/components/meeting. */
export const useRoomT = () => ({ t: roomT });
