// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Segmented } from "@/components/ui/controls";

afterEach(cleanup);

const OPTIONS = [
  { value: "3", label: "3 Monate" },
  { value: "6", label: "6 Monate" },
  { value: "12", label: "12 Monate" },
] as const;

function Harness() {
  const [value, setValue] = useState<"3" | "6" | "12">("6");
  return (
    <>
      <button type="button">davor</button>
      <Segmented label="Zeitraum" options={[...OPTIONS]} value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("Segmented", () => {
  it("is a radio group with the chosen option checked", () => {
    render(<Harness />);
    expect(screen.getByRole("radiogroup", { name: "Zeitraum" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "6 Monate" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("enters at the chosen option with Tab and moves with the arrow keys", async () => {
    render(<Harness />);
    screen.getByText("davor").focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "6 Monate" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByTestId("value").textContent).toBe("12");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "12 Monate" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByTestId("value").textContent).toBe("3");
    await userEvent.keyboard("{End}");
    expect(screen.getByTestId("value").textContent).toBe("12");
  });

  it("chooses on click", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("radio", { name: "3 Monate" }));
    expect(screen.getByTestId("value").textContent).toBe("3");
  });
});
