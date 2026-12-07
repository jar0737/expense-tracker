"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

type Tone = "success" | "error";

export interface ToastOptions {
  /** A button in the toast, such as „Rückgängig“. */
  action?: { label: string; onClick: () => void };
  /** How long the toast stays, in milliseconds. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  message: string;
  tone: Tone;
}

type Show = (message: string, tone?: Tone, options?: ToastOptions) => void;

const ToastContext = createContext<Show | null>(null);

/** Shows a short confirmation, such as „Buchung gespeichert“. */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs a ToastProvider");
  return show;
}

const DURATION_MS = 4500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const remove = useCallback(
    (id: number) => setItems((current) => current.filter((item) => item.id !== id)),
    [],
  );

  const show = useCallback<Show>(
    (message, tone = "success", options = {}) => {
      const id = nextId.current++;
      setItems((current) => [...current.slice(-2), { id, message, tone, ...options }]);
      setTimeout(() => remove(id), options.duration ?? DURATION_MS);
    },
    [remove],
  );

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Always present, so screen readers announce what is added to it. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
              className={cn(
                "flex min-h-12 items-center gap-2.5 rounded-control border bg-glass py-1 pr-1.5 pl-5 text-[15px] font-medium backdrop-blur-[16px]",
                "shadow-[var(--shadow-float)]",
                !item.action && "pr-5",
                item.tone === "error"
                  ? "border-error/50 text-text"
                  : "border-line-strong text-text",
              )}
            >
              <Icon
                name={item.tone === "error" ? "warn" : "check"}
                size={18}
                strokeWidth={2.2}
                className={item.tone === "error" ? "text-error" : "text-ok"}
              />
              <span>{item.message}</span>
              {item.action && (
                <button
                  type="button"
                  className="pointer-events-auto ml-2 min-h-10 rounded-control px-4 text-sm font-bold text-ok hover:bg-raised"
                  onClick={() => {
                    item.action!.onClick();
                    remove(item.id);
                  }}
                >
                  {item.action.label}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
