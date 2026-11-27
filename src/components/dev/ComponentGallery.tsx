"use client";

import { useState, type ReactNode } from "react";
import { BurnChart } from "@/components/charts/BurnChart";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BulletBar, FanChart, HeatGrid, Ring, Sparkline } from "@/components/charts/small";
import { Button, IconButton } from "@/components/ui/Button";
import { Range, Segmented, Switch } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { Board, CategorySwatch, Cell, Money, StatusLabel } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";

// October 2026 of the seed data, as on the overview mockup.
const DAILY = [108898, 4960, 6730, 5815, 1399, 4785, 5170, 2450, 10150, 7140, 12920, 6430];
const CUMULATIVE = DAILY.map((_, index) => DAILY.slice(0, index + 1).reduce((a, b) => a + b, 0));
const CATEGORIES = [
  { name: "Wohnen", color: "#3987E5", budget: 95000, spent: 95000 },
  { name: "Lebensmittel", color: "#D95926", budget: 42000, spent: 28640 },
  { name: "Mobilität", color: "#199E70", budget: 18000, spent: 14290 },
  { name: "Freizeit", color: "#C98500", budget: 20000, spent: 23150 },
  { name: "Abos & Verträge", color: "#D55181", budget: 11000, spent: 9497 },
  { name: "Gesundheit", color: "#008300", budget: 8000, spent: 2450 },
  { name: "Sonstiges", color: "#9085E9", budget: 16000, spent: 3820 },
];
const MONTHS = ["Nov", "Dez", "Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt"];
const EXPENSES = [
  190200, 226400, 185600, 181100, 194800, 200300, 193400, 201800, 218700, 195100, 178760, 176847,
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="text-xl">{title}</h2>
      {children}
    </section>
  );
}

export function ComponentGallery() {
  const toast = useToast();
  const [amount, setAmount] = useState<number | null | undefined>(6430);
  const [period, setPeriod] = useState<"3" | "6" | "12">("6");
  const [help, setHelp] = useState(true);
  const [threshold, setThreshold] = useState(80);
  const [dialog, setDialog] = useState(false);
  const [animate, setAnimate] = useState(true);
  const [key, setKey] = useState(0);

  return (
    <main className="mx-auto grid max-w-6xl gap-12 px-5 py-10 sm:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="text-4xl">Bausteine</h1>
          <p className="text-text-2">
            Alle UI- und Diagramm-Bausteine mit Beispieldaten aus dem Oktober 2026.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Switch label="Animationen" checked={animate} onChange={setAnimate} />
          <Button variant="secondary" onClick={() => setKey((value) => value + 1)}>
            Neu abspielen
          </Button>
        </div>
      </header>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button icon="plus">Buchung erfassen</Button>
          <Button variant="secondary">Abbrechen</Button>
          <Button variant="danger">Konto löschen</Button>
          <Button variant="quiet">Mehr anzeigen</Button>
          <Button loading>Speichern</Button>
          <Button disabled>Nicht verfügbar</Button>
          <IconButton icon="close" aria-label="Schließen" />
        </div>
      </Section>

      <Section title="Felder">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Beschreibung" hint="Was hast du gekauft?">
            <Input placeholder="REWE Wocheneinkauf" />
          </Field>
          <Field
            label="Betrag"
            error={amount === undefined ? "Bitte gib einen gültigen Betrag ein." : null}
          >
            <MoneyInput value={amount ?? null} onValueChange={setAmount} />
          </Field>
          <Field label="Kategorie">
            <Select defaultValue="Lebensmittel">
              {CATEGORIES.map((category) => (
                <option key={category.name}>{category.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="E-Mail" error="Diese Adresse ist nicht gültig.">
            <Input type="email" defaultValue="demo@" />
          </Field>
          <Field label="Notiz" className="sm:col-span-2">
            <Textarea placeholder="Optional" />
          </Field>
        </div>
      </Section>

      <Section title="Umschalter">
        <div className="grid gap-6 sm:grid-cols-2">
          <Segmented
            label="Zeitraum"
            value={period}
            onChange={setPeriod}
            options={[
              { value: "3", label: "3 Monate" },
              { value: "6", label: "6 Monate" },
              { value: "12", label: "12 Monate" },
            ]}
          />
          <Switch
            label="Erklärungen anzeigen"
            description="Kurze Hilfen zu Begriffen wie Auslastung"
            checked={help}
            onChange={setHelp}
          />
          <Range
            label="Warnschwelle"
            value={threshold}
            min={50}
            max={100}
            step={5}
            onChange={setThreshold}
            format={(value) => `${value} %`}
          />
        </div>
      </Section>

      <Section title="Flächen, Status und Beträge">
        <Board columns="repeat(auto-fit, minmax(220px, 1fr))">
          <Cell>
            <p className="text-sm text-text-2">Einnahmen</p>
            <Money cents={367000} className="text-2xl" />
          </Cell>
          <Cell>
            <p className="text-sm text-text-2">Ausgaben</p>
            <Money cents={176847} className="text-2xl" />
          </Cell>
          <Cell className="grid gap-2">
            <StatusLabel status="OK" />
            <StatusLabel status="WARN" />
            <StatusLabel status="FULL" />
            <StatusLabel status="OVER" label="31,50 € über Budget" />
          </Cell>
          <Cell className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((category) => (
              <CategorySwatch key={category.name} color={category.color} size={16} />
            ))}
            <CategorySwatch color="#3987E5" patterned size={16} />
          </Cell>
        </Board>
      </Section>

      <Section title="Dialog und Meldung">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Dialog öffnen
          </Button>
          <Button variant="secondary" onClick={() => toast("Buchung gespeichert")}>
            Meldung zeigen
          </Button>
          <Button variant="secondary" onClick={() => toast("Das hat nicht geklappt.", "error")}>
            Fehler zeigen
          </Button>
        </div>
        <Dialog
          open={dialog}
          onClose={() => setDialog(false)}
          title="Kategorie löschen"
          description="Freizeit hat 14 Buchungen. Wohin sollen sie umziehen?"
        >
          <Field label="Neue Kategorie">
            <Select>
              <option>Sonstiges</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setDialog(false)}>
              Abbrechen
            </Button>
            <Button variant="danger" onClick={() => setDialog(false)}>
              Löschen und umziehen
            </Button>
          </div>
        </Dialog>
      </Section>

      <div key={key} className="grid gap-12">
        <Section title="BurnChart">
          <BurnChart
            month="2026-10"
            daysInMonth={31}
            cumulative={CUMULATIVE}
            budgetCents={210000}
            planStartCents={108898}
            projectedEndCents={223587}
            animate={animate}
          />
        </Section>

        <Section title="ColumnChart">
          <ColumnChart
            label="Ausgaben der letzten 12 Monate, höchster Wert Dezember mit 2.264,00 €"
            budget={210000}
            animate={animate}
            data={MONTHS.map((label, index) => ({ label, value: EXPENSES[index]! }))}
          />
          <ColumnChart
            label="Prognose November bis Januar"
            animate={animate}
            data={[
              { label: "Nov", value: 186728, range: [177392, 196065], forecast: true },
              { label: "Dez", value: 201300, range: [189000, 213600], forecast: true },
              { label: "Jan", value: 0, empty: true },
            ]}
          />
        </Section>

        <Section title="BulletBar">
          <div className="grid gap-4">
            {CATEGORIES.map((category, index) => (
              <div
                key={category.name}
                className="grid grid-cols-[9rem_1fr_5rem] items-center gap-3 text-sm"
              >
                <span className="flex items-center gap-2">
                  <CategorySwatch color={category.color} />
                  {category.name}
                </span>
                <BulletBar
                  spentCents={category.spent}
                  budgetCents={category.budget}
                  thresholdPct={threshold}
                  label={`${category.name}: ${Math.round((category.spent / category.budget) * 100)} Prozent des Budgets`}
                  animate={animate}
                  delay={0.45 + index * 0.07}
                />
                <Money cents={category.spent} short className="text-right" />
              </div>
            ))}
          </div>
        </Section>

        <div className="grid gap-12 md:grid-cols-2">
          <Section title="Ring">
            <Ring
              label="Ausgaben im Oktober nach Kategorie"
              animate={animate}
              data={CATEGORIES.map((category) => ({
                label: category.name,
                value: category.spent,
                color: category.color,
              }))}
            />
          </Section>
          <Section title="Sparkline">
            <div className="grid gap-3">
              <Sparkline values={EXPENSES} label="Ausgaben der letzten 12 Monate" />
              <Sparkline
                values={[325000, 325000, 348000, 325000, 351000, 342000, 367000]}
                color="var(--data-2)"
                label="Einnahmen"
              />
            </div>
          </Section>
        </div>

        <Section title="HeatGrid">
          <HeatGrid
            label="Auslastung der Budgets je Monat"
            columns={["Jul", "Aug", "Sep", "Okt"]}
            rows={CATEGORIES.slice(0, 4).map((category, index) => ({
              label: category.name,
              values: [
                92 + index * 4,
                88,
                index === 3 ? 118 : 74,
                Math.round((category.spent / category.budget) * 100),
              ],
            }))}
            format={(value) => `${value} %`}
            max={130}
            overAt={100}
          />
        </Section>

        <Section title="FanChart">
          <FanChart
            label="Notgroschen: erwarteter Stand der nächsten 12 Monate, Ziel 5.000,00 €"
            target={500000}
            targetLabel="Ziel 5.000 €"
            animate={animate}
            data={MONTHS.map((label, index) => {
              const expected = 337208 + index * 11000;
              return {
                label,
                expected,
                low: expected - index * 2500,
                high: expected + index * 2500,
              };
            })}
          />
        </Section>
      </div>
    </main>
  );
}
