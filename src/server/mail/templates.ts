import type { MailMessage } from "./send";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderHtml(greeting: string, intro: string, url: string, label: string, outro: string) {
  const link = escapeHtml(url);
  return `<!doctype html>
<html lang="de">
  <body style="font-family: Arial, sans-serif; color: #0E1729; line-height: 1.5">
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(intro)}</p>
    <p><a href="${link}" style="display: inline-block; padding: 12px 18px; background: #2F6BFF; color: #FFFFFF; text-decoration: none">${escapeHtml(label)}</a></p>
    <p>Falls der Knopf nicht funktioniert, kopiere diesen Link in deinen Browser:<br>${link}</p>
    <p>${escapeHtml(outro)}</p>
  </body>
</html>`;
}

export function verificationMail(to: string, name: string, url: string): MailMessage {
  const greeting = `Hallo ${name},`;
  const intro = "bitte bestätige deine E-Mail-Adresse, damit du dein Konto nutzen kannst.";
  const outro = "Der Link gilt 24 Stunden. Hast du dich nicht registriert, ignoriere diese Mail.";
  return {
    to,
    subject: "Bestätige deine E-Mail-Adresse",
    text: `${greeting}\n\n${intro}\n\n${url}\n\n${outro}\n`,
    html: renderHtml(greeting, intro, url, "E-Mail-Adresse bestätigen", outro),
  };
}

export function passwordResetMail(to: string, name: string, url: string): MailMessage {
  const greeting = `Hallo ${name},`;
  const intro = "über diesen Link kannst du ein neues Passwort festlegen.";
  const outro =
    "Der Link gilt 1 Stunde. Hast du das nicht angefordert, kannst du diese Mail ignorieren. Dein Passwort bleibt dann unverändert.";
  return {
    to,
    subject: "Passwort zurücksetzen",
    text: `${greeting}\n\n${intro}\n\n${url}\n\n${outro}\n`,
    html: renderHtml(greeting, intro, url, "Neues Passwort festlegen", outro),
  };
}
