import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import CrisisCard, { CRISIS_BOX, CRISIS_OVERLAY } from "./CrisisCard";

export { CRISIS_NUMBERS, CRISIS_REMINDER } from "./CrisisCard";

// Spokojne okno z numerami pomocowymi. Otwierane przyciskiem albo po pilnym zgłoszeniu.
// Bez zapisu, bez pomiaru. Fokus i Esc obsługuje Radix Dialog; wygląd jak okienka strony (CrisisCard).
export default function CrisisDialog({ open, onOpenChange }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={CRISIS_OVERLAY} />
        <DialogPrimitive.Content className={CRISIS_BOX} aria-describedby={undefined}>
          <CrisisCard onClose={() => onOpenChange(false)} Title={DialogPrimitive.Title} titleId="" />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
