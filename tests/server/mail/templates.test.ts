import { describe, expect, it } from "vitest";
import { passwordResetMail, verificationMail } from "@/server/mail/templates";

describe("mail templates", () => {
  const url = "http://localhost:3000/link?token=a&callback=b";

  it("has both formats for the confirmation mail", () => {
    const mail = verificationMail("a@example.com", "Anna", url);
    expect(mail.to).toBe("a@example.com");
    expect(mail.subject).toBe("Bestätige deine E-Mail-Adresse");
    expect(mail.text).toContain(url);
    expect(mail.text).toContain("24 Stunden");
    expect(mail.html).toContain("token=a&amp;callback=b");
    expect(mail.html).toContain('lang="de"');
  });

  it("has both formats and the ignore hint for the reset mail", () => {
    const mail = passwordResetMail("a@example.com", "Anna", url);
    expect(mail.subject).toBe("Passwort zurücksetzen");
    expect(mail.text).toContain("1 Stunde");
    expect(mail.text).toContain("ignorieren");
    expect(mail.html).toContain("ignorieren");
  });

  it("escapes the name in the HTML part", () => {
    const mail = verificationMail("a@example.com", '<b onclick="x">Anna</b>', url);
    expect(mail.html).not.toContain("<b onclick");
    expect(mail.html).toContain("&lt;b onclick=&quot;x&quot;&gt;");
  });
});
