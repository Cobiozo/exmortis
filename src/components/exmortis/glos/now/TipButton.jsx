import React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Przycisk-ikona z podpowiedzią i polską etykietą dla czytników ekranu.
export default function TipButton({ label, active = false, className = "", children, ...rest }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label}
          className={`grid h-11 w-11 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${active ? "text-exm-gold" : "text-exm-muted hover:text-exm-ivory"} ${className}`}
          {...rest}>
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent className="border-exm-line bg-exm-surface-2 text-[12px] text-exm-ivory">{label}</TooltipContent>
    </Tooltip>
  );
}