import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Ellipsis, Headphones, ShoppingBag, X } from "lucide-react";
import { CandleFlame } from "../icons/ExmIcons";
import * as Dialog from "@radix-ui/react-dialog";
import { useCart } from "../CartContext";
import { useBottomBar, useOfferBarVisible } from "@/lib/bottomBar";
import { isActive, NAV } from "./navItems";
import { useSiteNav } from "./useSiteNav";
import { MobileMenuItems } from "./MobileMenu";

const sections = [
  ["/skarbiec", ShoppingBag],
  ["/glos", Headphones],
  ["/cisza", CandleFlame],
  ["/spotkania", CalendarDays],
];
const pathOf = (to) => to.split(/[?#]/)[0];
const hidesNav = (path) => /^\/(konto|kasa)(\/|$)/.test(path) || /^\/powrot\/platnosc\/?$/.test(path) || /\/dolacz\/?$/.test(path) || /^\/pokoj\//.test(path);
const buttonStyle = "relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-exm-gold";
// Aktywna sekcja: złoty pasek pod ikoną i podpisem, przy dolnej krawędzi przycisku (16.12.2026, wcześniej nad ikoną).
const activeStyle = "bg-exm-gold/10 font-semibold text-exm-gold after:absolute after:inset-x-5 after:bottom-1 after:h-0.5 after:rounded-full after:bg-exm-gold";

export default function MobileBottomNav() {
  const { pathname, key } = useLocation();
  const { open: cartOpen } = useCart();
  const offerVisible = useOfferBarVisible();
  const { menu, test } = useSiteNav();
  const [dialogKey, setDialogKey] = useState(null);
  const ref = React.useRef(null);
  const visible = !cartOpen && !offerVisible && !hidesNav(pathname);
  const opened = visible && dialogKey === key;
  useBottomBar(ref, "navigation", visible);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) setDialogKey(null); };
    if (desktop.addEventListener) {
      desktop.addEventListener("change", closeOnDesktop);
      return () => desktop.removeEventListener("change", closeOnDesktop);
    }
    desktop.addListener?.(closeOnDesktop);
    return () => desktop.removeListener?.(closeOnDesktop);
  }, []);

  if (!visible) return null;
  const moreActive = !sections.some(([path]) => isActive(pathname, path))
    && [...menu, test].some((item) => pathOf(item.to) !== "/" && isActive(pathname, pathOf(item.to)));

  return (
    <Dialog.Root open={opened} onOpenChange={(open) => setDialogKey(open ? key : null)}>
      <nav ref={ref} aria-label="Skróty EXMORTIS"
        className="exm-keyboard-hide fixed inset-x-0 bottom-0 z-40 border-t border-exm-line bg-exm-bg/95 pl-[max(8px,env(safe-area-inset-left))] pr-[max(8px,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="mx-auto grid min-h-[62px] max-w-lg grid-cols-5 items-center gap-0.5">
          {sections.map(([path, Icon]) => {
            const item = menu.find(({ to }) => pathOf(to) === path) || NAV.find(({ to }) => pathOf(to) === path);
            const active = isActive(pathname, path);
            return (
              <Link key={path} to={item.to} aria-current={active ? "location" : undefined}
                className={`${buttonStyle} ${active ? activeStyle : "text-exm-ivory hover:text-exm-gold"}`}>
                <Icon className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Dialog.Trigger className={`${buttonStyle} ${moreActive ? activeStyle : "text-exm-ivory hover:text-exm-gold"}`}
            aria-current={moreActive ? "location" : undefined}>
            <Ellipsis className="h-5 w-5" aria-hidden="true" />
            <span>Więcej</span>
          </Dialog.Trigger>
        </div>
      </nav>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/70 md:hidden" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[101] max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl border border-exm-line bg-exm-surface pb-[env(safe-area-inset-bottom)] md:hidden">
          <div className="sticky top-0 z-10 flex min-h-14 items-center justify-between border-b border-exm-line bg-exm-surface px-4">
            <Dialog.Title className="font-exm-serif text-xl text-exm-ivory">Więcej</Dialog.Title>
            <Dialog.Description className="sr-only">Menu i dostęp do konta EXMORTIS</Dialog.Description>
            <Dialog.Close aria-label="Zamknij menu" className="grid h-11 w-11 place-items-center rounded-full text-exm-ivory hover:bg-white/10">
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <MobileMenuItems onClose={() => setDialogKey(null)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
