# Schritt 02: Datenbank und Seed

**Ziel:** Das vollständige Prisma-Schema und ein Seed mit den Demodaten aus dem Mockup.

**Lies zuerst:** `docs/DATA_MODEL.md` (komplett), `docs/SPEC.md` Abschnitt 4 (Demodaten).

## Aufgaben

1. Better Auth installieren und das Prisma-Schema für die Login-Tabellen mit dem Better-Auth-CLI erzeugen. Die eigentliche Login-Konfiguration folgt in Schritt 03, hier nur so viel wie das Schema braucht.
2. Alle Modelle aus `DATA_MODEL.md` übernehmen, inklusive Indizes, `onDelete`-Regeln und Enums. Abweichungen vom Entwurf, etwa weil Better Auth andere Feldnamen verlangt, in `docs/DECISIONS.md` begründen.
3. Erste Migration: `pnpm db:migrate --name init`.
4. `src/server/db.ts`: Prisma-Client als Singleton. Im Dev-Modus über Hot-Reload hinweg wiederverwenden.
5. `src/server/domain/budget.ts`:
   - `budgetForMonth(budgets, month)`: wählt pro Kategorie den Eintrag mit dem größten `effectiveFrom ≤ month`
   - `categoryStatus(spent, budget, thresholdPct)`: liefert `OK`, `WARN`, `FULL` oder `OVER`, wie in SPEC 3.1
6. `prisma/seed.ts` nach SPEC Abschnitt 4:
   - Demo-Nutzer über die Better-Auth-API anlegen, damit der Passwort-Hash stimmt, und `emailVerified = true` setzen.
   - Kategorien mit Farben in der Reihenfolge aus `DESIGN.md`. Budgets mit `effectiveFrom = "2025-11"`.
   - Wiederkehrende Regeln und die daraus entstandenen Buchungen für alle Monate.
   - Variable Buchungen pro Vormonat so erzeugen, dass die Monatssummen exakt den Werten in SPEC 4 entsprechen. Dafür einen festen Zufallsstartwert verwenden, damit jeder Seed-Lauf dieselben Daten ergibt. Die 22 Oktober-Buchungen genau wie im Mockup anlegen.
   - `MonthClose` und `SavingsTransfer` für November 2025 bis September 2026 nach SPEC 3.4. Die Startbeträge der Sparziele (Transfer mit `source START`) so wählen, dass die Stände genau 3.140 € und 480 € ergeben.
   - Der Seed muss mehrfach laufen können: vorher die Daten des Demo-Nutzers löschen.

## Akzeptanzkriterien

- [ ] `pnpm db:reset` läuft durch, und in Prisma Studio sind alle Tabellen befüllt.
- [ ] Die Oktober-Ausgaben des Demo-Nutzers ergeben 176.847 Cent, die Einnahmen 367.000 Cent.
- [ ] Die Monatssummen November 2025 bis September 2026 stimmen exakt mit SPEC 4 überein.
- [ ] Die Stände der Sparziele sind 314.000 und 48.000 Cent.
- [ ] Zwei Seed-Läufe nacheinander ergeben identische Summen.

## Tests

- `budget.test.ts`: `budgetForMonth` mit mehreren `effectiveFrom`-Einträgen, Monat vor dem ersten Eintrag (Ergebnis 0) und `categoryStatus` an allen Grenzen (79, 80, 100, 101 %).
- `seed.test.ts` gegen die Testdatenbank: Seed ausführen und die Summen aus den Akzeptanzkriterien prüfen.
