# Schritt 13: Konto und Datenschutz

**Ziel:** Profil und Einstellungen pflegen (US-02, US-28, US-25), Daten exportieren (DSGVO Art. 20) und das Konto vollständig löschen (US-23).

**Lies zuerst:** `docs/API.md` Abschnitt „Konto und Login“, `CLAUDE.md` Regel 7.

## Aufgaben

1. `PATCH /api/me`:
   - `firstName` und `lastName`: je höchstens 60 Zeichen
   - `accountNotes`: höchstens 2.000 Zeichen
   - Eine Änderung der E-Mail läuft über den Better-Auth-Ablauf mit erneuter Bestätigung an die neue Adresse.
2. `PATCH /api/me/settings`:
   - `theme` (`DARK`, `LIGHT`, `SYSTEM`) und `showHelp`
   - `warnThresholdPct` (50 bis 100 in 5er-Schritten)
   - Anomalie-Einstellungen (Grenzen aus Schritt 11)
   - `monthlyTotalCents`
3. **Passwort ändern:** über Better Auth, mit dem aktuellen Passwort. Alle anderen Sessions werden beendet.
4. **Datenexport** `POST /api/me/export`:
   - Eine JSON-Datei mit allen Daten des Nutzers: Profil, Einstellungen, Kategorien, Budgets, Buchungen, Regeln, Vorlagen, Sparziele, Transfers, Abschlüsse und Alerts.
   - Belege erscheinen als Liste mit Dateinamen und signierten Links (24 Stunden gültig). Die Dateien werden nicht mitgeschickt.
   - Ohne Passwort-Hashes, Session-Tokens oder interne Schlüssel.
5. **Konto löschen** `DELETE /api/me`:
   - Body `{ "confirm": "LÖSCHEN" }` und das aktuelle Passwort.
   - Ablauf: alle Belegdateien im Bucket unter `users/{userId}/` löschen, dann den Nutzer in einer Transaktion löschen (Cascade) und die Session beenden.
   - Schlägt das Löschen im Bucket fehl, wird der Nutzer trotzdem gelöscht. Der Präfix kommt dann in eine Tabelle `PendingStorageDeletion`, die ein Cron-Job nachträglich abarbeitet. Die Tabelle per Migration ergänzen und das in DECISIONS.md vermerken.
6. Ein Protokoll ohne personenbezogene Inhalte: Zeitpunkt, Aktion (`ACCOUNT_DELETED`, `DATA_EXPORTED`) und eine gehashte Nutzer-ID. Gespeichert in einer Tabelle `AuditLog`, Aufbewahrung 90 Tage.

## Akzeptanzkriterien

- [ ] Nach dem Löschen des Demo-Nutzers gibt es in keiner Tabelle mehr Zeilen mit seiner ID, und im Bucket liegt nichts mehr unter seinem Präfix.
- [ ] Löschen ohne das richtige Bestätigungswort oder Passwort → 400 bzw. 401.
- [ ] Der JSON-Export enthält alle 22 Oktober-Buchungen und keine Felder `password`, `token` oder `secret`.
- [ ] Theme und `showHelp` werden gespeichert und von `/api/me` zurückgegeben.

## Tests

- Vollständigkeitstest für das Löschen: dynamisch über alle Prisma-Modelle mit `userId` prüfen. So bleibt der Test auch bei neuen Tabellen gültig.
- Export-Inhalt, Settings-Grenzen, Passwortänderung beendet die anderen Sessions.
