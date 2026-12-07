"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { GLOSSAR, type GlossarKey } from "@/content/glossar";
import { cn } from "@/lib/cn";

const HelpContext = createContext(true);

/** Carries the setting „Erklärungen anzeigen“ to every „?“. */
export function HelpProvider({ show, children }: { show: boolean; children: ReactNode }) {
  return <HelpContext.Provider value={show}>{children}</HelpContext.Provider>;
}

/**
 * A small „?“ next to a term. Click, Enter or Space opens a short explanation; Esc, a second
 * click or a click elsewhere closes it. Hidden when the user turned explanations off.
 */
export function HelpTip({ term, className }: { term: GlossarKey; className?: string }) {
  const show = useContext(HelpContext);
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const entry = GLOSSAR[term];

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!show) return null;
  return (
    <span ref={root} className={cn("relative inline-flex align-middle", className)}>
      <button
        ref={button}
        type="button"
        aria-label={`Was bedeutet ${entry.term}?`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
        className="grid size-6 place-items-center rounded-full text-[12px] font-bold text-text-2 ring-1 ring-line-strong ring-inset hover:bg-raised hover:text-text"
      >
        ?
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="absolute top-full left-1/2 z-50 mt-2 w-64 -translate-x-1/2 rounded-control border border-line-strong bg-panel p-3 text-left text-[13.5px] font-normal leading-snug tracking-normal text-text shadow-[var(--shadow-float)] max-sm:left-0 max-sm:translate-x-0"
        >
          <strong className="mb-0.5 block font-semibold">{entry.term}</strong>
          {entry.text}
        </span>
      )}
    </span>
  );
}
