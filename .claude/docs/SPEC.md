# Fachliche Spezifikation

Quelle: Projektdokumentation Expenses Tracker (Version 0.1) und das Dark-Mockup. Wenn diese Datei und die Projektdoku sich widersprechen, gilt die Projektdoku, und die Abweichung kommt nach `docs/DECISIONS.md`.

## 1. Begriffe

| Begriff | Bedeutung |
|---|---|
| Buchung | Eine Einnahme oder Ausgabe mit Betrag, Datum, Beschreibung und Kategorie. |
| Kategorie | Frei definierbar, gehört einem Nutzer, hat Name, Farbe und Art (Ausgabe oder Einnahme). |
| Kategorie-Budget | Geplanter Monatsbetrag für eine Ausgabenkategorie. Gilt ab einem Monat, bis ein neuer Wert gesetzt wird. |
| Monatsbudget | Summe aller Kategorie-Budgets eines Monats. Optional mit einem Zielwert `totalCents`; die Differenz wird als „frei“ angezeigt. |
| Auslastung | Ausgaben einer Kategorie im Monat geteilt durch ihr Budget, in Prozent. |
| Warnschwelle | Auslastung in Prozent, ab der gewarnt wird. Standard 80, einstellbar von 50 bis 100 in 5er-Schritten. |
| Wiederkehrende Buchung | Eine Regel, die Buchungen automatisch anlegt: wöchentlich, monatlich, quartalsweise oder jährlich. |
| Vorlage | Gespeicherte Buchung ohne Datum für die Schnellerfassung. |
| Monatsabschluss | Läuft nach Monatsende. Ermittelt ungenutztes Budget und überträgt es auf die Sparziele. |
| Sparziel | Name, Zielbetrag, Zieldatum, Startbetrag und Anteil am Übertrag in Prozent. |
| Sparsumme | Summe der aktuellen Stände aller Sparziele. |
| Fixkosten | Buchungen, die aus einer wiederkehrenden Regel stammen. |
| Variable Ausgaben | Alle anderen Ausgaben. |

## 2. Zuordnung zu den User Stories

| ID | Kurzfassung | Schritt |
|---|---|---|
| US-01 | Registrieren und anmelden | 03 |
| US-02 | Konto bearbeiten, Notizen ablegen | 13 |
| US-03 | Zwischen Übersichten navigieren | Frontend, Daten in 08 |
| US-04 | Übersicht: Ausgaben, Budget, verbleibend, Auslastung, Buchungen je Kategorie | 08 |
| US-05 | Ausgaben und Einnahmen erfassen | 05 |
| US-06 | Monatliches Budget anpassen | 04 |
| US-07 | Nach Monaten filtern | 05, 08 |
| US-08 | Suchen nach Datum, Beschreibung, Kategorie und mehr | 05 |
| US-22 | Abmelden, Passwort per Mail zurücksetzen | 03 |
| US-23 | Konto mit allen Daten löschen | 13 |
| US-24 | Kategorien bearbeiten und löschen, betroffene Buchungen neu zuordnen | 04 |
| US-25 | Erklärungen zu Begriffen | Frontend (Einstellung `showHelp` in 13) |
| US-26 | Vorlagen | 06 |
| US-27 | Mehrere Sparziele mit Verteilung des Restbetrags | 09 |
| US-28 | Helles oder dunkles Design | 13 (Einstellung `theme`) |
| US-39 | Veränderung der Ausgaben je Kategorie | 08 |
| QA-01 | App-Start unter 2 Sekunden | 14 |
| QA-03 | Konto wird per Bestätigungsmail aktiviert | 03 |

Außerdem aus den Zielen der Doku: Belege (07), Export mit Prognose (12), Budget-Empfehlungen (10), Warnung bei auffälligem Kaufverhalten (11). Ausdrücklich nicht dabei: Bankanbindung, mehrere Währungen, Steuerfunktionen, Depot und Benachrichtigungs-Mails.

## 3. Rechenregeln

Alle Beträge in Cent. Ein „Monat“ ist der Kalendermonat in Europe/Berlin.

### 3.1 Monatswerte

- `incomeCents(m)`: Summe der Einnahmen im Monat m.
- `expenseCents(m)`: Summe der Ausgaben im Monat m.
- `budgetCents(m)`: Summe der Kategorie-Budgets, die in m gelten.
- `remainingCents(m) = budgetCents(m) − expenseCents(m)`. Darf negativ werden.
- `utilizationPct(m) = expenseCents / budgetCents × 100`, auf eine ganze Zahl gerundet.
- Je Kategorie analog: `spent`, `budget`, `utilizationPct` und `status`:
  - `OVER`, wenn spent > budget
  - `FULL`, wenn spent = budget
  - `WARN`, wenn utilizationPct ≥ Warnschwelle
  - sonst `OK`

### 3.2 Monatsverlauf (Burn-Chart der Übersicht)

- Pro Tag d des Monats bis heute: `cumulativeCents(d)`, die Summe der Ausgaben von Tag 1 bis d.
- **Plan-Tempo:** Gerade von den Fixkosten des Monats an Tag 1 bis `budgetCents` am letzten Tag.
- **Prognose bis Monatsende:** `cumulative(heute) + offeneFixkosten + restTage × tagesTempo`.
  - `offeneFixkosten`: Summe der wiederkehrenden Buchungen, die im Monat noch fällig werden.
  - `tagesTempo`: Durchschnitt der variablen Ausgaben pro Tag über die letzten 3 abgeschlossenen Monate. Gibt es noch keinen abgeschlossenen Monat, nimm das Tempo des laufenden Monats.
- Antwort: `projectedEndCents` und `projectedOverCents = max(0, projectedEnd − budget)`.

### 3.3 Auswertung

- Monatsreihe für 3, 6, 12 oder 24 Monate: income, expense, budget, Saldo und Übertrag je Monat. Ein Monat ohne Daten vor dem ersten Buchungsmonat fehlt in der Antwort. Das Frontend zeigt dann den Hinweis „noch nicht genug Daten“.
- Ausgaben pro Tag eines Monats, ohne Fixkosten.
- Durchschnitt nach Wochentag (Mo bis So) für einen Monat, ohne Fixkosten.
- Veränderung je Kategorie: Monat m gegen Monat m−1, in Prozent, auf eine ganze Zahl gerundet. Ist der Vormonat 0, dann `null` (Frontend zeigt „neu“).

### 3.4 Monatsabschluss und Übertrag

- Läuft für jeden Nutzer einmal pro abgeschlossenem Monat, idempotent über `MonthClose(userId, month)`.
- `rolloverCents = max(0, budgetCents(m) − expenseCents(m))`. Gerechnet wird über die Summe, nicht je Kategorie.
- Verteilung auf aktive Sparziele nach `sharePct`. Die Anteile ergeben zusammen 100. Rundungsreste gehen an das Ziel mit dem höchsten Anteil.
- Ziele mit erreichtem Zielbetrag bekommen nichts mehr. Ihr Anteil wird anteilig auf die übrigen verteilt.
- Sind keine Sparziele aktiv, wird der Übertrag trotzdem im `MonthClose` vermerkt, aber nicht verteilt.

### 3.5 Prognose (3, 6 oder 12 Monate)

Pro Ausgabenkategorie und Zukunftsmonat:

- `fix`: Summe der wiederkehrenden Regeln, die in dem Monat fällig werden. Jährliche Regeln zählen nur im Fälligkeitsmonat.
- `variabel`: gewichteter Durchschnitt der variablen Ausgaben der letzten 6 abgeschlossenen Monate, Gewichte 1, 1, 1, 2, 2, 3 (der jüngste Monat zählt am stärksten). Bei weniger Daten mit den vorhandenen Monaten rechnen.
- Erwartung: `fix + variabel`. Spanne: ± Standardabweichung der variablen Monatswerte, mindestens ± 5 %.

Daraus pro Monat: erwartete Ausgaben, `over = Erwartung > Budget`, erwarteter Übertrag `max(0, Budget − Erwartung)`, und je Sparziel der erwartete Stand (Übertrag × Anteil). Das Datum, an dem ein Ziel erreicht wird, ist der erste Monat, in dem der erwartete Stand den Zielbetrag erreicht. Nach 12 Monaten ohne Erreichen: `null`.

Bei jeder Prognose-Antwort steht `disclaimer: "Hochrechnung aus deinen bisherigen Buchungen, keine Finanzberatung."`.

### 3.6 Budget-Empfehlungen

Grundlage sind die letzten 6 abgeschlossenen Monate je Ausgabenkategorie:

- **Erhöhen**, wenn das Budget in mindestens 3 dieser Monate überschritten wurde. Vorschlag: 75. Perzentil der Ausgaben, auf 10 € aufgerundet.
- **Senken**, wenn die Auslastung im Schnitt unter 60 % lag. Vorschlag: Durchschnitt plus 10 %, auf 10 € aufgerundet.
- **Ausgleichen:** Erhöhungen werden zuerst aus Senkungen bezahlt, damit das Monatsbudget gleich bleibt. Was dann noch fehlt, wird als Erhöhung des Monatsbudgets ausgewiesen.
- Jede Empfehlung hat eine Begründung in einfachem Deutsch, etwa „Freizeit lag in 3 der letzten 6 Monate über Budget.“
- Empfehlungen lassen sich übernehmen (setzt neue Kategorie-Budgets ab dem nächsten Monat) oder ignorieren. Eine ignorierte Empfehlung erscheint 3 Monate lang nicht wieder.

### 3.7 Warnungen

- **Budget:** Beim Speichern einer Ausgabe die Auslastung der Kategorie neu berechnen. Überschreitet sie zum ersten Mal im Monat die Warnschwelle, entsteht ein Alert `BUDGET_THRESHOLD`; überschreitet sie 100 %, entsteht `BUDGET_EXCEEDED`. Pro Kategorie und Monat höchstens einer je Art.
- **Ungewöhnliches Ausgabeverhalten:** Ein Alert `ANOMALY` entsteht, wenn mindestens `anomalyCount` Ausgaben über `anomalyMinCents` innerhalb von `anomalyWindowHours` liegen. Standard: 4 Ausgaben, 50 €, 72 Stunden. Die betroffenen Buchungen werden im Alert gespeichert. Pro Zeitfenster gibt es nur einen Alert; überlappende Fenster werden zusammengeführt.
- Warnungen erscheinen nur in der App, nie per Mail. Ein Nutzer kann sie bestätigen („Das war ich“) oder schließen.

### 3.8 Belege

- Erlaubt: JPG, PNG, WebP, HEIC und PDF, bis 10 MB. Geprüft wird der echte Dateityp anhand der Datei-Signatur, nicht nur die Endung.
- Speicherung privat im Bucket; der Zugriff läuft nur über kurzlebige signierte URLs (5 Minuten).
- Texterkennung (OCR) ist nicht Teil der ersten Version. Das Datenmodell sieht aber ein Feld `extracted` für erkannte Werte vor (Händler, Datum, Betrag, Kategorievorschlag).

### 3.9 Export

- PDF und CSV über die letzten 12 abgeschlossenen Monate, wahlweise mit Prognose (3, 6 oder 12 Monate), Budgets, Einzelbuchungen und Sparzielen.
- CSV: UTF-8 mit BOM, Semikolon als Trenner, Dezimalkomma. So öffnet Excel die Datei in Deutschland korrekt.
- PDF: deutsche Beschriftung, Name des Nutzers, Erstellungsdatum und Hinweis „keine Finanzberatung“.

## 4. Demodaten

`pnpm db:seed` legt den Nutzer `demo@expenses.local` mit dem Passwort `Demo-Passwort-2026` und bestätigter E-Mail an. Er bekommt die Daten aus dem Mockup:

- **Kategorien und Budgets:** Wohnen 950 €, Lebensmittel 420 €, Mobilität 180 €, Freizeit 200 €, Abos & Verträge 110 €, Gesundheit 80 €, Sonstiges 160 €. Dazu die Einnahmenkategorien Gehalt, Nebenjob und Sonstige Einnahme.
- **Wiederkehrend, monatlich am 1.:**
  - Gehalt 3.250 €
  - Miete 950 €
  - Deutschlandticket 58 €
  - Handyvertrag 24,99 €
  - Spotify 10,99 €
  - Haftpflicht 45 €
- **Wiederkehrend, monatlich am 5.:** Netflix 13,99 €
- **Wiederkehrend, monatlich am 3.:** Fitnessstudio 34,90 €
- **Buchungen:** Die 22 Buchungen vom 1. bis 12. Oktober 2026 genau wie im Mockup, Summe der Ausgaben 1.768,47 €. Dazu die 11 Vormonate November 2025 bis September 2026 mit plausiblen Buchungen. Die Monatssummen der Ausgaben sollen diese Werte ergeben: 1.902, 2.264, 1.856, 1.811, 1.948, 2.003, 1.934, 2.018, 2.187, 1.951 und 1.787,60 €.
- **Sparziele:**
  - Notgroschen: 5.000 € bis 30.06.2027, Stand 3.140 €, Anteil 70 %
  - Urlaub Portugal: 1.200 € bis 31.05.2027, Stand 480 €, Anteil 30 %
- **Monatsabschlüsse:** Für alle Vormonate inklusive der Überträge aus dem Mockup, zum Beispiel September 312,40 € (davon 218,68 € Notgroschen und 93,72 € Urlaub).
