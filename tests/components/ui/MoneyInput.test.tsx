// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Field } from "@/components/ui/Field";
import { centsToInput, inputToCents, MoneyInput } from "@/components/ui/MoneyInput";

afterEach(cleanup);

function Harness({ initial = null }: { initial?: number | null }) {
  const [cents, setCents] = useState<number | null | undefined>(initial);
  return (
    <>
      <Field
        label="Betrag"
        error={cents === undefined ? "Bitte gib einen gültigen Betrag ein." : null}
      >
        <MoneyInput value={cents ?? null} onValueChange={setCents} />
      </Field>
      <output data-testid="cents">{String(cents)}</output>
    </>
  );
}

describe("MoneyInput", () => {
  it.each([
    ["64,30", 6430],
    ["64.30", 6430],
    ["1.234,56", 123456],
    ["24,5", 2450],
    ["12", 1200],
  ])("reads %s as %i cents", async (typed, cents) => {
    render(<Harness />);
    await userEvent.type(screen.getByLabelText("Betrag"), typed);
    expect(screen.getByTestId("cents").textContent).toBe(String(cents));
  });

  it("formats the amount in German when the field is left", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Betrag");
    await userEvent.type(input, "1234.5");
    await userEvent.tab();
    expect((input as HTMLInputElement).value).toBe("1.234,50");
  });

  it("reports an invalid amount and marks the field", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Betrag");
    await userEvent.type(input, "12,345");
    expect(screen.getByTestId("cents").textContent).toBe("undefined");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Bitte gib einen gültigen Betrag ein.").closest("[id]")?.id).toBe(
      input.getAttribute("aria-describedby"),
    );
  });

  it("shows a value given from outside and is empty for null", () => {
    render(<Harness initial={6500} />);
    expect((screen.getByLabelText("Betrag") as HTMLInputElement).value).toBe("65,00");
    expect(centsToInput(null)).toBe("");
    expect(inputToCents("  ")).toBeNull();
  });
});
