# Schritt 14: Härtung und Abnahme

**Ziel:** Das Backend ist sicher, schnell genug (QA-01) und vollständig dokumentiert, bevor das Frontend beginnt.

**Lies zuerst:** `CLAUDE.md`, `docs/SPEC.md` Abschnitt 2 (Abdeckung der User Stories).

## Aufgaben

1. **Sicherheits-Header** über die Next.js-Konfiguration bzw. Middleware:
   - Content-Security-Policy (strikt, `frame-ancestors 'none'`)
   - `Strict-Transport-Security`
   - `X-Content-Type-Options`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Permissions-Policy`, die Kamera nur für die eigene Seite erlaubt (für den Belegscan)
2. **CSRF:** Prüfen, dass zustandsändernde Anfragen nur vom eigenen Origin kommen. Better Auth bringt dafür eigene Mechanismen mit; die übrigen Routen absichern und testen.
3. **Rate Limits** zusammenführen: Login, Reset, Upload, Export und Bulk. Ein Limit gilt pro Nutzer, ein globales pro IP.
4. **Mandantentrennung automatisiert prüfen:**
   - Ein Testmodul läuft alle Routen unter `src/app/api` durch.
   - Für jede Route mit `:id` fragt es mit Nutzer B die ID eines Objekts von Nutzer A an und erwartet 404.
   - Neue Routen ohne Test lassen diesen Test fehlschlagen.
5. **Abhängigkeiten:** `pnpm audit` ohne hohe oder kritische Funde; Versionen festschreiben.
6. **Performance:**
   - Jeder Lese-Endpunkt antwortet lokal mit Seed-Daten unter 200 ms (Messung als Test oder Skript `pnpm bench`).
   - Abfragen ohne Index mit `EXPLAIN` prüfen.
   - Ergebnisse in `docs/PERFORMANCE.md` festhalten.
7. **Logs:** strukturiertes Logging, etwa mit `pino`, inklusive Request-ID. Felder wie `amountCents`, `description`, `note`, `email`, `password` und `token` werden automatisch geschwärzt.
8. **Fehlerseiten:** unerwartete Fehler geben 500 im Standard-Fehlerformat zurück, ohne Stacktrace in Produktion.
9. **Dokumentation:**
   - Eine OpenAPI-Datei `docs/openapi.yaml`, aus den Zod-Schemas erzeugt (etwa mit `zod-openapi`), passend zu `docs/API.md`.
   - `README.md` aktualisieren: Betrieb, Cron-Einträge, Umgebungsvariablen, Backup-Hinweis.
10. **Abnahme:** eine Checkliste `docs/ABNAHME.md` mit allen User Stories aus SPEC 2, jeweils Endpunkt und Test, der sie abdeckt.

## Akzeptanzkriterien

- [ ] Alle Tests grün, `pnpm audit` ohne hohe Funde, `pnpm typecheck` und `pnpm lint` grün.
- [ ] Der Mandantentrennungs-Test deckt jede Route mit ID ab.
- [ ] `docs/ABNAHME.md` hat für jede User Story einen Haken mit Verweis auf einen Test.
- [ ] Ein Log-Auszug eines Buchungsaufrufs enthält keinen Betrag und keine Beschreibung.

## Danach

Das Backend ist fertig. Weiter mit Schritt 15, dem Frontend.
