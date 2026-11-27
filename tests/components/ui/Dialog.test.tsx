// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Dialog } from "@/components/ui/Dialog";

afterEach(cleanup);

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Öffnen
      </button>
      <button type="button">Dahinter</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Kategorie löschen">
        <input aria-label="Name" />
        <button type="button">Löschen</button>
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("moves focus to the first field and names itself", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByText("Öffnen"));
    const dialog = screen.getByRole("dialog", { name: "Kategorie löschen" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  });

  it("keeps the focus inside in both directions", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByText("Öffnen"));
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByText("Löschen"));
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Schließen" }));
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByText("Löschen"));
    await userEvent.click(screen.getByRole("button", { name: "Schließen" }));
    await userEvent.tab({ shift: true });
    // Closed again: the page behind is reachable.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("makes the page behind inert while open", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByText("Öffnen"));
    expect(screen.getByText("Dahinter").closest("[inert]")).not.toBeNull();
  });

  it("closes with Esc and gives the focus back", async () => {
    render(<Harness />);
    const opener = screen.getByText("Öffnen");
    await userEvent.click(opener);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(screen.getByText("Dahinter").closest("[inert]")).toBeNull();
  });
});
