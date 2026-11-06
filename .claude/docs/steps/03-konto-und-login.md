# Schritt 03: Konto und Login

**Ziel:** Registrieren, Bestätigungsmail, Anmelden, Abmelden und Passwort-Reset (US-01, US-22, QA-03).

**Lies zuerst:** `docs/API.md` Abschnitt „Konto und Login“, `CLAUDE.md` Regeln 3, 5 und 7. Dazu die aktuelle Better-Auth-Doku zu E-Mail und Passwort, E-Mail-Bestätigung und Passwort-Reset.

## Aufgaben

1. `src/server/auth/auth.ts`: Better Auth mit Prisma-Adapter.
   - E-Mail und Passwort aktiv, `requireEmailVerification: true`.
   - Passwortregeln wie im Mockup: mindestens 12 Zeichen, Groß- und Kleinbuchstaben und eine Zahl. Bei Verstoß eine deutsche Fehlermeldung.
   - Sessions in der Datenbank, 30 Tage gültig, verlängern sich bei Nutzung. Cookies `httpOnly`, `secure` in Produktion, `sameSite=lax`.
2. Route `/api/auth/[...all]` gemäß Better-Auth-Doku.
3. `src/server/mail/`: Nodemailer-Transport aus der env, zwei Vorlagen auf Deutsch, jeweils als HTML und Text:
   - **„Bestätige deine E-Mail-Adresse“:** Link 24 Stunden gültig.
   - **„Passwort zurücksetzen“:** Link 1 Stunde gültig, mit dem Hinweis, dass man die Mail ignorieren kann, wenn man sie nicht angefordert hat.
4. Nach der Registrierung werden automatisch `UserSettings` mit Standardwerten angelegt, dazu die Starter-Kategorien:
   - Ausgaben: Wohnen, Lebensmittel, Mobilität, Freizeit, Sonstiges, ohne Budget
   - Einnahmen: Gehalt, Sonstige Einnahme
5. `src/server/auth/require-user.ts`: `requireUser(request)` liefert den Nutzer oder wirft 401. Ist die E-Mail nicht bestätigt, wirft es 403 mit dem Code `EMAIL_NOT_VERIFIED`. Alle weiteren Endpunkte verwenden diesen Helfer.
6. `GET /api/me`: Profil und Einstellungen.
7. Begrenzung von Anfragen (Rate Limiting) für Login, Registrierung und Reset: höchstens 5 Versuche pro 15 Minuten und IP plus E-Mail. Die eingebaute Funktion von Better Auth nutzen, falls vorhanden, sonst ein einfaches Limit in der Datenbank.
8. Login-Antworten verraten nicht, ob eine E-Mail registriert ist. Reset-Anfragen antworten immer gleich.

## Akzeptanzkriterien

- [ ] Registrieren schickt eine Bestätigungsmail, sichtbar in Mailpit. Vor der Bestätigung ist kein Login möglich; danach schon.
- [ ] Passwort-Reset per Mail funktioniert. Danach ist das alte Passwort ungültig und andere Sessions sind beendet.
- [ ] Abmelden beendet die Session; `/api/me` antwortet danach mit 401.
- [ ] Nach 5 falschen Passwörtern antwortet der Login mit 429.
- [ ] Der Demo-Nutzer aus dem Seed kann sich anmelden.

## Tests

Integrationstests gegen die Testdatenbank. Den Mail-Transport für Tests durch einen Speicher ersetzen, aus dem der Test den Link liest:

- Registrierung → Mail mit Link → Bestätigung → Login → `/api/me`
- Login vor der Bestätigung schlägt fehl
- Zu schwaches Passwort wird abgelehnt (deutsche Meldung)
- Reset-Ablauf inklusive abgelaufenem Token
- Rate Limit
- Starter-Kategorien und Einstellungen sind nach der Registrierung vorhanden
