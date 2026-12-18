// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { adoptPrefilled } from "@/components/auth/adoptPrefilled";

afterEach(cleanup);

let formElement: HTMLFormElement | null = null;

function Harness() {
  const [email, setEmail] = useState("");
  const [accepted, setAccepted] = useState(false);
  return (
    <form
      ref={(element) => {
        formElement = element;
      }}
    >
      <input aria-label="E-Mail" value={email} onChange={(event) => setEmail(event.target.value)} />
      <input
        type="checkbox"
        aria-label="Zustimmen"
        checked={accepted}
        onChange={(event) => setAccepted(event.target.checked)}
      />
      <p>
        Stand: {email || "leer"}, {accepted ? "zugestimmt" : "offen"}
      </p>
    </form>
  );
}

/** Writes into the page as the browser does before React takes over: past React's tracking. */
function fillBehindReact(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
}

describe("adoptPrefilled", () => {
  it("gives values typed before hydration to React's state", () => {
    render(<Harness />);
    const email = screen.getByLabelText<HTMLInputElement>("E-Mail");
    const box = screen.getByLabelText<HTMLInputElement>("Zustimmen");
    fillBehindReact(email, "demo@expenses.local");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")!.set!.call(box, true);
    expect(screen.getByText(/Stand:/).textContent).toBe("Stand: leer, offen");

    act(() => adoptPrefilled(formElement));

    expect(screen.getByText(/Stand:/).textContent).toBe("Stand: demo@expenses.local, zugestimmt");
    expect(email.value).toBe("demo@expenses.local");
    expect(box.checked).toBe(true);
  });

  it("leaves empty fields alone", () => {
    render(<Harness />);
    act(() => adoptPrefilled(formElement));
    expect(screen.getByText(/Stand:/).textContent).toBe("Stand: leer, offen");
  });
});
