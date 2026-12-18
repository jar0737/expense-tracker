"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig, MotionGlobalConfig } from "motion/react";
import { useState, type ReactNode } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api/client";

/**
 * MotionConfig's "user" mode still fades opacity and colours. With reduced motion asked for,
 * every Motion animation jumps to its end instead (step 21: no animation runs at all). Set
 * when the module loads, before the first component animates, and kept in step with the system.
 */
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  MotionGlobalConfig.skipAnimations = query.matches;
  query.addEventListener?.("change", (event) => {
    MotionGlobalConfig.skipAnimations = event.matches;
  });
}

/** Client-side context for every page: data cache, reduced motion and toasts. */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // Client errors do not get better by asking again.
            retry: (count, error) =>
              !(error instanceof ApiError && error.status < 500) && count < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <ToastProvider>{children}</ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
