"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { formatEUR } from "@/lib/money";

/** A session cookie per view: set after the first loading sequence of a view in this session. */
export const introCookie = (view: string) => `seen-${view}`;

/**
 * Remembers that the loading sequence of a view has played. A cookie without expiry lasts for
 * the browser session, and the server can read it, so server and browser render the same.
 */
export function useMarkIntroSeen(view: string) {
  useEffect(() => {
    document.cookie = `${introCookie(view)}=1; Path=/; SameSite=Lax`;
  }, [view]);
}

const EASE_OUT_CUBIC = (t: number) => 1 - (1 - t) ** 3;

/**
 * The main figure: counts up from 0 on the first load (1100 ms, 200 ms delay) and glides to
 * new values afterwards. Without motion it shows the value at once.
 */
export function CountUp({ cents, intro }: { cents: number; intro: boolean }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(intro ? 0 : cents);
  const current = useRef(shown);

  useEffect(() => {
    if (reduce) {
      current.current = cents;
      return;
    }
    const first = intro && current.current === 0;
    const controls = animate(current.current, cents, {
      duration: first ? 1.1 : 0.45,
      delay: first ? 0.2 : 0,
      ease: EASE_OUT_CUBIC,
      onUpdate: (value) => {
        current.current = value;
        setShown(Math.round(value));
      },
    });
    return () => controls.stop();
  }, [cents, intro, reduce]);

  return (
    <>
      <span aria-hidden="true">{formatEUR(reduce ? cents : shown)}</span>
      <span className="sr-only">{formatEUR(cents)}</span>
    </>
  );
}
