"use client";

import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog: focus moves in and stays inside, Esc and the close button close it, and
 * focus returns to where it came from. Everything behind it is inert.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(() => onClose());
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const siblings = [...document.body.children].filter(
      (element) => !element.contains(panel.current) && !element.hasAttribute("inert"),
    );
    siblings.forEach((element) => element.setAttribute("inert", ""));

    const focusables = () => [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    // The first field, or the dialog itself when it has none besides the close button.
    const first = focusables().find((element) => !element.dataset.dialogClose) ?? panel.current;
    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const firstItem = items[0]!;
      const lastItem = items.at(-1)!;
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      siblings.forEach((element) => element.removeAttribute("inert"));
      previous?.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div
        aria-hidden="true"
        className="dialog-backdrop absolute inset-0 bg-[rgba(3,5,12,0.72)] backdrop-blur-[6px]"
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "dialog-panel relative grid max-h-[calc(100dvh-2rem)] w-full max-w-[460px] gap-5 overflow-y-auto",
          "rounded-panel border border-line-strong bg-panel p-6 shadow-[var(--shadow-float)] sm:p-8",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1.5">
            <h2 id={titleId} className="text-2xl">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-[15px] text-text-2">
                {description}
              </p>
            )}
          </div>
          <IconButton
            icon="close"
            aria-label="Schließen"
            onClick={onClose}
            data-dialog-close="true"
            className="-mt-2 -mr-3"
          />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
