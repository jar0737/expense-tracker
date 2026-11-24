import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getMe } from "@/app/api/me/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoData } from "../../../../prisma/seed";
import {
  authPostRequest,
  BASE_URL,
  captureMails,
  createVerifiedSession,
  followLink,
  linkIn,
  mails,
  nextMailTo,
  register,
  sessionCookie,
  signIn,
  STRONG_PASSWORD,
} from "../../../helpers/auth";
import { resetDb } from "../../../helpers/db";

const EMAIL = "anna@example.com";

function me(cookie?: string) {
  return getMe(new Request(`${BASE_URL}/api/me`, { headers: cookie ? { cookie } : {} }));
}

describe("account and login", () => {
  beforeEach(async () => {
    await resetDb();
    captureMails();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("registration", () => {
    it("runs from registration via mail link and login to /api/me", async () => {
      expect((await register(EMAIL)).status).toBe(200);

      const mail = await nextMailTo(EMAIL);
      expect(mail.subject).toBe("Bestätige deine E-Mail-Adresse");
      expect(mail.text).toContain("24 Stunden");
      expect(mail.html).toContain("<a href=");

      expect((await followLink(linkIn(mail))).status).toBeLessThan(400);

      const login = await signIn(EMAIL);
      expect(login.status).toBe(200);

      const response = await me(sessionCookie(login));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.user.email).toBe(EMAIL);
      expect(body.settings.warnThresholdPct).toBe(80);
    });

    it("refuses the login before the e-mail is confirmed", async () => {
      await register(EMAIL);
      const login = await signIn(EMAIL);
      expect(login.status).toBe(403);
      const body = await login.json();
      expect(body.error.code).toBe("EMAIL_NOT_VERIFIED");
      expect(body.error.message).toBe("Bitte bestätige zuerst deine E-Mail-Adresse.");
    });

    it.each([
      ["too short", "Kurz-1234"],
      ["no capital letter", "sicheres-passwort-1"],
      ["no small letter", "SICHERES-PASSWORT-1"],
      ["no digit", "Sicheres-Passwort-x"],
    ])("rejects a password with %s, in German", async (_case, password) => {
      const response = await register(EMAIL, password);
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe("WEAK_PASSWORD");
      expect(body.error.message).toContain("mindestens 12 Zeichen");
      expect(await prisma.user.count()).toBe(0);
    });

    it("creates settings and the starter categories", async () => {
      await register(EMAIL);
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: EMAIL },
        include: { settings: true, categories: { include: { budgets: true } } },
      });
      expect(user.settings).not.toBeNull();
      const names = (kind: string) =>
        user.categories
          .filter((c) => c.kind === kind)
          .map((c) => c.name)
          .sort();
      expect(names("EXPENSE")).toEqual([
        "Freizeit",
        "Lebensmittel",
        "Mobilität",
        "Sonstiges",
        "Wohnen",
      ]);
      expect(names("INCOME")).toEqual(["Gehalt", "Sonstige Einnahme"]);
      expect(user.categories.every((c) => c.budgets.length === 0)).toBe(true);
    });

    it("does not reveal an existing address", async () => {
      await register(EMAIL);
      const first = await register("neu@example.com");
      const second = await register(EMAIL);
      expect(second.status).toBe(first.status);
      expect(Object.keys(await second.json()).sort()).toEqual(
        Object.keys(await first.json()).sort(),
      );
    });
  });

  describe("session", () => {
    it("sets a protected cookie that lasts 30 days", async () => {
      await register(EMAIL);
      await followLink(linkIn(await nextMailTo(EMAIL)));
      const login = await signIn(EMAIL);

      const cookie = login.headers.getSetCookie().find((c) => c.includes("session_token"));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);

      const session = await prisma.session.findFirstOrThrow();
      const days = (session.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.9);
      expect(days).toBeLessThanOrEqual(30);
    });

    it("ends with sign-out, after which /api/me answers 401", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await me(cookie)).status).toBe(200);

      expect((await authPostRequest("/sign-out", {}, { cookie })).status).toBe(200);

      const response = await me(cookie);
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("requireUser", () => {
    it("answers 401 without a session", async () => {
      expect((await me()).status).toBe(401);
    });

    it("answers 403 EMAIL_NOT_VERIFIED when the address is no longer confirmed", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      await prisma.user.update({ where: { email: EMAIL }, data: { emailVerified: false } });

      const response = await me(cookie);
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe("EMAIL_NOT_VERIFIED");
    });
  });

  describe("/api/me", () => {
    it("only ever shows the data of the signed-in user", async () => {
      const cookieA = await createVerifiedSession("a@example.com");
      const cookieB = await createVerifiedSession("b@example.com");
      await prisma.user.update({
        where: { email: "a@example.com" },
        data: { accountNotes: "nur für A" },
      });

      const bodyB = await (await me(cookieB)).json();
      expect(bodyB.user.email).toBe("b@example.com");
      expect(JSON.stringify(bodyB)).not.toContain("nur für A");

      const bodyA = await (await me(cookieA)).json();
      expect(bodyA.user.accountNotes).toBe("nur für A");
    });

    it("does not expose password data", async () => {
      const body = await (await me(await createVerifiedSession(EMAIL))).text();
      expect(body).not.toContain("password");
    });
  });

  describe("password reset", () => {
    const NEW_PASSWORD = "Neues-Passwort-2027";

    async function requestReset(email: string, ip?: string) {
      return authPostRequest(
        "/request-password-reset",
        { email, redirectTo: "/passwort-neu" },
        { ip },
      );
    }

    async function resetTokenFor(email: string) {
      const mail = await nextResetMail(email);
      return /reset-password\/([^?\s]+)/.exec(linkIn(mail))![1]!;
    }

    async function nextResetMail(email: string) {
      const mail = await nextMailTo(email);
      expect(mail.subject).toBe("Passwort zurücksetzen");
      return mail;
    }

    it("changes the password by mail, voids the old one and ends other sessions", async () => {
      const oldSession = await createVerifiedSession(EMAIL);

      expect((await requestReset(EMAIL)).status).toBe(200);
      const mail = await nextResetMail(EMAIL);
      expect(mail.text).toContain("1 Stunde");
      expect(mail.text).toContain("ignorieren");
      const token = /reset-password\/([^?\s]+)/.exec(linkIn(mail))![1]!;

      const reset = await authPostRequest("/reset-password", {
        newPassword: NEW_PASSWORD,
        token,
      });
      expect(reset.status).toBe(200);

      expect((await me(oldSession)).status).toBe(401);
      expect((await signIn(EMAIL, STRONG_PASSWORD)).status).toBe(401);
      expect((await signIn(EMAIL, NEW_PASSWORD)).status).toBe(200);
    });

    it("refuses an expired token, in German", async () => {
      await createVerifiedSession(EMAIL);
      await requestReset(EMAIL);
      const token = await resetTokenFor(EMAIL);
      await prisma.verification.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

      const reset = await authPostRequest("/reset-password", {
        newPassword: NEW_PASSWORD,
        token,
      });
      expect(reset.status).toBe(400);
      expect((await reset.json()).error.message).toContain("abgelaufen");
      expect((await signIn(EMAIL, STRONG_PASSWORD)).status).toBe(200);
    });

    it("refuses a weak new password", async () => {
      await createVerifiedSession(EMAIL);
      await requestReset(EMAIL);
      const reset = await authPostRequest("/reset-password", {
        newPassword: "schwach",
        token: await resetTokenFor(EMAIL),
      });
      expect(reset.status).toBe(400);
      expect((await reset.json()).error.code).toBe("WEAK_PASSWORD");
    });

    it("answers the same for known and unknown addresses and only mails known ones", async () => {
      await createVerifiedSession(EMAIL);
      mails.length = 0;

      const known = await requestReset(EMAIL);
      const unknown = await requestReset("niemand@example.com");

      expect(unknown.status).toBe(known.status);
      expect(await unknown.text()).toBe(await known.text());
      await nextMailTo(EMAIL);
      expect(mails.some((mail) => mail.to === "niemand@example.com")).toBe(false);
    });
  });

  describe("rate limit", () => {
    it("answers 429 after 5 wrong passwords, in German", async () => {
      await createVerifiedSession(EMAIL);
      for (let attempt = 1; attempt <= 5; attempt++) {
        expect((await signIn(EMAIL, "Falsches-Passwort-1")).status).toBe(401);
      }
      const blocked = await signIn(EMAIL, "Falsches-Passwort-1");
      expect(blocked.status).toBe(429);
      const body = await blocked.json();
      expect(body.error.code).toBe("TOO_MANY_REQUESTS");
      expect(body.error.message).toContain("15 Minuten");

      // Even the right password has to wait now.
      expect((await signIn(EMAIL)).status).toBe(429);
    });

    it("counts per address and per IP", async () => {
      await createVerifiedSession(EMAIL);
      for (let attempt = 1; attempt <= 6; attempt++) {
        await signIn(EMAIL, "Falsches-Passwort-1");
      }
      expect((await signIn(EMAIL, "Falsches-Passwort-1")).status).toBe(429);
      expect((await signIn("anderer@example.com", "Falsches-Passwort-1")).status).toBe(401);
      expect((await signIn(EMAIL, STRONG_PASSWORD, { ip: "203.0.113.99" })).status).toBe(200);
    });

    it("is not fooled by addresses a client adds to the forwarded header", async () => {
      await createVerifiedSession(EMAIL);
      for (let attempt = 1; attempt <= 5; attempt++) {
        await signIn(EMAIL, "Falsches-Passwort-1", { ip: `198.51.100.${attempt}, 203.0.113.10` });
      }
      const blocked = await signIn(EMAIL, "Falsches-Passwort-1", {
        ip: "198.51.100.77, 203.0.113.10",
      });
      expect(blocked.status).toBe(429);
    });

    it("does not count successful logins", async () => {
      await createVerifiedSession(EMAIL);
      for (let attempt = 1; attempt <= 7; attempt++) {
        expect((await signIn(EMAIL)).status).toBe(200);
      }
    });

    it("limits registration and reset requests too", async () => {
      for (let attempt = 1; attempt <= 5; attempt++) {
        await register(EMAIL);
        await authPostRequest("/request-password-reset", { email: EMAIL, redirectTo: "/" });
      }
      expect((await register(EMAIL)).status).toBe(429);
      const reset = await authPostRequest("/request-password-reset", {
        email: EMAIL,
        redirectTo: "/",
      });
      expect(reset.status).toBe(429);
    });

    it("stores no e-mail addresses in the counter table", async () => {
      await signIn(EMAIL, "Falsches-Passwort-1");
      const rows = await prisma.rateLimit.findMany();
      // One counter for the account and one for the address, both as hashes.
      expect(rows).toHaveLength(2);
      for (const { key } of rows) expect(key).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe("demo user", () => {
    it("can sign in, has seed data and no leftover session or mail", async () => {
      await seedDemoData();
      expect(await prisma.session.count()).toBe(0);
      expect(mails).toHaveLength(0);

      const login = await signIn(DEMO_EMAIL, DEMO_PASSWORD);
      expect(login.status).toBe(200);
      const body = await (await me(sessionCookie(login))).json();
      expect(body.user.email).toBe(DEMO_EMAIL);
      expect(body.user.firstName).toBe("Jaro");
    }, 60_000);
  });
});
