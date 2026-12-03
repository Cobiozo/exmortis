import { createContext, useContext } from "react";

// Wspólny stan panelu Studia 2.0 (konfiguracja, stan nadawania, dźwięk, akcje) — dostarcza go StudioPanel.
export const StudioCtx = createContext(null);
export const useStudio = () => useContext(StudioCtx);
