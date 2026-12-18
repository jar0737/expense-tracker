"use client";

import { useEffect, type RefObject } from "react";

const nativeValue = (input: HTMLInputElement, value: string) =>
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);

/**
 * Hands values that are already in the fields to React, through its own change events.
 *
 * Safari's autofill, or a quick typist on a slow phone, can fill a field before React has taken
 * over the page. The fields are controlled, so React's state stays empty, and the form would
 * call them missing on submit. Text fields are first cleared through React's tracked setter,
 * so the event counts as a change; ticked checkboxes are unticked and clicked again.
 */
export function adoptPrefilled(form: HTMLFormElement | null) {
  if (!form) return;
  // Every change re-renders the form, and React writes its state back into the other fields;
  // so all values are read first and handed over afterwards.
  const found = [...form.querySelectorAll("input")].map((input) => ({
    input,
    toggle: input.type === "checkbox" || input.type === "radio",
    checked: input.checked,
    value: input.value,
  }));
  for (const { input, toggle, checked, value } of found) {
    if (toggle) {
      if (!checked) continue;
      input.checked = false;
      input.click();
      continue;
    }
    if (!value) continue;
    input.value = "";
    nativeValue(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

export function useAdoptPrefilled(form: RefObject<HTMLFormElement | null>) {
  useEffect(() => adoptPrefilled(form.current), [form]);
}
