import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cleanupRoute } from "@/app/api/cron/cleanup/route";
import { POST as exportRoute } from "@/app/api/me/export/route";
import { DELETE as deleteRoute, GET as meRoute, PATCH as patchRoute } from "@/app/api/me/route";
import { PATCH as settingsRoute } from "@/app/api/me/settings/route";
import { berlinDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import * as s3 from "@/server/storage/s3";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoData } from "../../../prisma/seed";
import {
  authPostRequest,
  captureMails,
  createVerifiedSession,
  followLink,
  linkIn,
  mails,
  nextMailTo,
  sessionCookie,
  signIn,
  STRONG_PASSWORD,
} from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { apiRequest, routeParams } from "../../helpers/fixtures";
import { captureLogs } from "../../helpers/logs";

const NO_PARAMS = routeParams({});
const EMAIL = "anna@example.com";
const NEW_PASSWORD = "Neues-Passwort-22";

const me = (cookie: string) => meRoute(apiRequest("/api/me", { cookie }));
const patchMe = (body: unknown, cookie: string) =>
  patchRoute(apiRequest("/api/me", { method: "PATCH", cookie, body }), NO_PARAMS);
const settings = (body: unknown, cookie: string) =>
  settingsRoute(apiRequest("/api/me/settings", { method: "PATCH", cookie, body }), NO_PARAMS);
const dataExport = (cookie: string) =>
  exportRoute(apiRequest("/api/me/export", { method: "POST", cookie }), NO_PARAMS);
const deleteMe = (body: unknown, cookie: string) =>
  deleteRoute(apiRequest("/api/me", { method: "DELETE", cookie, body }), NO_PARAMS);
const cleanup = (token = env.CRON_SECRET) =>
  cleanupRoute(
    new Request("http://localhost:3000/api/cron/cleanup", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    }),
  );

/** Every table and text column that contains the given value anywhere. */
async function occurrencesOf(value: string): Promise<string[]> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  const found: string[] = [];
  for (const { tablename } of tables) {
    const rows = await prisma.$queryRawUnsafe<unknown[]>(
      `SELECT 1 FROM "${tablename}" t WHERE t::text LIKE $1 LIMIT 1`,
      `%${value}%`,
    );
    if (rows.length > 0) found.push(tablename);
  }
  return found.sort();
}

function keysOf(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, entry]) => [key, ...keysOf(entry)]);
}

describe("account", () => {
  beforeEach(async () => {
    await resetDb();
    captureMails();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  it.each([
    ["PATCH /me", () => patchMe({}, "")],
    ["DELETE /me", () => deleteMe({}, "")],
    ["PATCH /me/settings", () => settings({}, "")],
    ["POST /me/export", () => dataExport("")],
  ])("%s answers 401 without a session", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });

  describe("profile", () => {
    it("saves names and notes, and clears them again", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const profile = { firstName: " Anna ", lastName: "Beispiel", accountNotes: "Vertrag 4711" };

      const response = await patchMe(profile, cookie);

      expect(response.status).toBe(200);
      expect((await response.json()).user).toMatchObject({ ...profile, firstName: "Anna" });
      expect((await (await me(cookie)).json()).user).toMatchObject({ lastName: "Beispiel" });

      await patchMe({ lastName: "", accountNotes: null }, cookie);
      expect((await (await me(cookie)).json()).user).toMatchObject({
        firstName: "Anna",
        lastName: null,
        accountNotes: null,
      });
    });

    it("uses the first name in mails from then on", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      await patchMe({ firstName: "Anna" }, cookie);
      mails.length = 0;
      await authPostRequest("/request-password-reset", { email: EMAIL, redirectTo: "/neu" });
      expect((await nextMailTo(EMAIL)).text).toContain("Hallo Anna,");
    });

    it.each([
      ["a first name that is too long", { firstName: "x".repeat(61) }],
      ["a last name that is too long", { lastName: "x".repeat(61) }],
      ["notes that are too long", { accountNotes: "x".repeat(2001) }],
      ["an e-mail address", { email: "neu@example.com" }],
      ["a verified flag", { emailVerified: true }],
      ["nothing", {}],
    ])("rejects %s", async (_name, body) => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await patchMe(body, cookie)).status).toBe(400);
    });
  });

  describe("settings", () => {
    it.each([
      [{ theme: "LIGHT" }],
      [{ theme: "SYSTEM" }],
      [{ showHelp: false }],
      [{ warnThresholdPct: 50 }],
      [{ warnThresholdPct: 100 }],
      [{ monthlyTotalCents: 210000 }],
      [{ monthlyTotalCents: null }],
    ])("saves %j and returns it from /api/me", async (body) => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await settings(body, cookie)).status).toBe(200);
      expect((await (await me(cookie)).json()).settings).toMatchObject(body);
    });

    it.each([
      [{ theme: "PINK" }],
      [{ showHelp: "yes" }],
      [{ warnThresholdPct: 45 }],
      [{ warnThresholdPct: 82 }],
      [{ warnThresholdPct: 105 }],
      [{ monthlyTotalCents: -1 }],
    ])("rejects %j", async (body) => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await settings(body, cookie)).status).toBe(400);
    });
  });

  describe("e-mail address", () => {
    const changeEmail = (newEmail: string, cookie: string) =>
      authPostRequest("/change-email", { newEmail }, { cookie });

    it("changes only after the new address was confirmed", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await changeEmail("neu@example.com", cookie)).status).toBe(200);
      expect((await (await me(cookie)).json()).user.email).toBe(EMAIL);

      await followLink(linkIn(await nextMailTo("neu@example.com")));

      expect((await (await me(cookie)).json()).user.email).toBe("neu@example.com");
      expect((await signIn("neu@example.com")).status).toBe(200);
      expect((await signIn(EMAIL)).status).toBe(401);
    });

    it("does not tell whether an address is taken, and sends nothing to it", async () => {
      await createVerifiedSession("besetzt@example.com");
      const cookie = await createVerifiedSession(EMAIL);
      mails.length = 0;
      expect((await changeEmail("besetzt@example.com", cookie)).status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(mails).toEqual([]);
    });

    it("is limited, because every request sends a mail", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      for (let i = 0; i < 5; i++) await changeEmail(`neu${i}@example.com`, cookie);
      expect((await changeEmail("neu6@example.com", cookie)).status).toBe(429);
    });
  });

  describe("password", () => {
    const changePassword = (body: unknown, cookie: string) =>
      authPostRequest("/change-password", body, { cookie });

    it("ends all other sessions, even if the client does not ask for it", async () => {
      const first = await createVerifiedSession(EMAIL);
      const second = sessionCookie(await signIn(EMAIL));

      const response = await changePassword(
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: NEW_PASSWORD,
          revokeOtherSessions: false,
        },
        second,
      );

      expect(response.status).toBe(200);
      expect((await me(first)).status).toBe(401);
      expect((await me(sessionCookie(response))).status).toBe(200);
      expect((await signIn(EMAIL)).status).toBe(401);
      expect((await signIn(EMAIL, NEW_PASSWORD)).status).toBe(200);
    });

    it("needs the current password", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const response = await changePassword(
        { currentPassword: "Falsches-Passwort-1", newPassword: NEW_PASSWORD },
        cookie,
      );
      expect(response.status).toBe(400);
      expect((await response.json()).error).toEqual({
        code: "INVALID_PASSWORD",
        message: "Das aktuelle Passwort stimmt nicht.",
      });
    });

    it("cannot be guessed through this endpoint", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const guess = (currentPassword: string) =>
        changePassword({ currentPassword, newPassword: NEW_PASSWORD }, cookie);
      for (let i = 0; i < 5; i++) await guess("Falsches-Passwort-1");
      expect((await guess(STRONG_PASSWORD)).status).toBe(429);
    });
  });

  describe("data export", () => {
    it("contains everything of the demo user and no secrets", async () => {
      const userId = await seedDemoData();
      const cookie = sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));

      const response = await dataExport(cookie);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(response.headers.get("content-disposition")).toBe(
        `attachment; filename="meine-daten-${berlinDay(new Date())}.json"`,
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
      const data = await response.json();
      expect(Object.keys(data)).toEqual([
        "exportedAt",
        "profile",
        "settings",
        "categories",
        "budgets",
        "transactions",
        "recurringRules",
        "templates",
        "goals",
        "savingsTransfers",
        "monthCloses",
        "alerts",
        "recommendationDismissals",
        "receipts",
      ]);
      expect(
        data.transactions.filter((row: { month: string }) => row.month === "2026-10"),
      ).toHaveLength(22);
      expect(data.profile).toMatchObject({ email: DEMO_EMAIL, firstName: "Jaro" });
      expect(data.categories).toHaveLength(10);
      expect(data.budgets).toHaveLength(7);
      expect(data.recurringRules).toHaveLength(9);
      expect(data.templates).toHaveLength(4);
      expect(data.goals).toHaveLength(2);
      expect(data.savingsTransfers).toHaveLength(
        await prisma.savingsTransfer.count({ where: { goal: { userId } } }),
      );
      expect(data.monthCloses).toHaveLength(11);
      expect(data.alerts).toHaveLength(3);
      expect(data.receipts).toHaveLength(5);

      const keys = keysOf(data).map((key) => key.toLowerCase());
      for (const secret of ["password", "token", "secret", "storagekey", "accountid"]) {
        expect(keys.filter((key) => key.includes(secret))).toEqual([]);
      }
    }, 60_000);

    it("links every receipt for 24 hours", async () => {
      await seedDemoData();
      const cookie = sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));
      const { receipts } = await (await dataExport(cookie)).json();
      const [receipt] = receipts;
      expect(receipt.fileName).toMatch(/^beleg_/);
      expect(new URL(receipt.url).searchParams.get("X-Amz-Expires")).toBe("86400");
      const file = await fetch(receipt.url);
      expect(file.status).toBe(200);
      expect(file.headers.get("content-type")).toBe("image/jpeg");
    }, 60_000);

    it("contains nothing of another user", async () => {
      await seedDemoData();
      const cookie = await createVerifiedSession(EMAIL);
      const text = await (await dataExport(cookie)).text();
      expect(text).not.toContain("REWE");
      expect(text).not.toContain(DEMO_EMAIL);
    }, 60_000);

    it("is recorded without naming the user, and limited", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      for (let i = 0; i < 5; i++) expect((await dataExport(cookie)).status).toBe(200);
      expect((await dataExport(cookie)).status).toBe(429);

      const log = await prisma.auditLog.findMany();
      expect(log).toHaveLength(5);
      expect(log[0]).toMatchObject({ action: "DATA_EXPORTED" });
      expect(log[0]!.userHash).toMatch(/^[0-9a-f]{64}$/);
      expect(await occurrencesOf(user.id)).not.toContain("AuditLog");
    });
  });

  describe("deletion", () => {
    const body = { confirm: "LÖSCHEN", password: DEMO_PASSWORD };

    it("removes every trace of the demo user and keeps others", async () => {
      const userId = await seedDemoData();
      const cookie = sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));
      await createVerifiedSession(EMAIL);
      // An open reset link refers to the user as well.
      await authPostRequest("/request-password-reset", { email: DEMO_EMAIL, redirectTo: "/neu" });
      await prisma.verification.create({
        data: {
          id: randomUUID(),
          identifier: "reset-password:probe",
          value: userId,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      expect((await s3.listKeys(`users/${userId}/`)).length).toBe(5);

      const response = await deleteMe(body, cookie);

      expect(response.status).toBe(204);
      expect(await occurrencesOf(userId)).toEqual([]);
      expect(await occurrencesOf(DEMO_EMAIL)).toEqual([]);
      expect(await s3.listKeys(`users/${userId}/`)).toEqual([]);
      expect(await prisma.user.count()).toBe(1);
      expect(await prisma.category.count()).toBeGreaterThan(0);
    }, 60_000);

    it("ends the session and clears the cookie", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const response = await deleteMe({ confirm: "LÖSCHEN", password: STRONG_PASSWORD }, cookie);
      const cleared = response.headers.getSetCookie().find((c) => c.includes("session_token"));
      expect(cleared).toMatch(/Max-Age=0/i);
      expect((await me(cookie)).status).toBe(401);
      expect((await signIn(EMAIL)).status).toBe(401);
    });

    it.each([
      ["without the word", { password: STRONG_PASSWORD }, 400],
      ["with another word", { confirm: "löschen", password: STRONG_PASSWORD }, 400],
      ["without a password", { confirm: "LÖSCHEN" }, 400],
      ["with a wrong password", { confirm: "LÖSCHEN", password: "Falsches-Passwort-1" }, 401],
    ])("is refused %s", async (_name, wrong, status) => {
      const cookie = await createVerifiedSession(EMAIL);
      expect((await deleteMe(wrong, cookie)).status).toBe(status);
      expect(await prisma.user.count()).toBe(1);
      expect((await me(cookie)).status).toBe(200);
    });

    it("cannot be used to guess the password", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const guess = (password: string) => deleteMe({ confirm: "LÖSCHEN", password }, cookie);
      for (let i = 0; i < 5; i++) await guess("Falsches-Passwort-1");
      expect((await guess(STRONG_PASSWORD)).status).toBe(429);
    });

    it("is recorded without naming the user", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      await deleteMe({ confirm: "LÖSCHEN", password: STRONG_PASSWORD }, cookie);
      expect(await prisma.auditLog.findMany()).toMatchObject([{ action: "ACCOUNT_DELETED" }]);
    });

    it("deletes the account even if the storage fails, and cleans up later", async () => {
      const userId = await seedDemoData();
      const cookie = sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));
      const logs = captureLogs();
      const failing = vi
        .spyOn(s3, "deletePrefix")
        .mockRejectedValue(new Error(`storage down for users/${userId}`));

      expect((await deleteMe(body, cookie)).status).toBe(204);
      logs.restore();

      expect(await prisma.user.count()).toBe(0);
      expect(await occurrencesOf(userId)).toEqual(["PendingStorageDeletion"]);
      expect(logs.lines).toContainEqual(
        expect.objectContaining({
          msg: "deleting stored files failed",
          err: expect.objectContaining({ name: "Error" }),
        }),
      );
      expect(logs.text()).not.toContain("storage down");
      expect(await (await cleanup()).json()).toMatchObject({
        storageDeleted: 0,
        storagePending: 1,
      });

      failing.mockRestore();
      expect(await (await cleanup()).json()).toMatchObject({
        storageDeleted: 1,
        storagePending: 0,
      });
      expect(await s3.listKeys(`users/${userId}/`)).toEqual([]);
      expect(await occurrencesOf(userId)).toEqual([]);
    }, 60_000);
  });

  describe("cleanup", () => {
    it("needs the secret", async () => {
      expect((await cleanup("wrong-secret-wrong-secret")).status).toBe(401);
    });

    it("removes audit entries after 90 days", async () => {
      const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
      for (const days of [1, 89, 91, 400]) {
        await prisma.auditLog.create({
          data: { action: "DATA_EXPORTED", userHash: `${days}`, at: daysAgo(days) },
        });
      }
      expect(await (await cleanup()).json()).toMatchObject({ auditDeleted: 2 });
      const rest = await prisma.auditLog.findMany({ orderBy: { at: "desc" } });
      expect(rest.map((entry) => entry.userHash)).toEqual(["1", "89"]);
    });

    it("removes expired sessions and verification links", async () => {
      const cookie = await createVerifiedSession(EMAIL);
      const past = new Date(Date.now() - 60_000);
      const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      await prisma.session.create({
        data: { id: "old", token: "old", userId, expiresAt: past },
      });
      await prisma.verification.create({
        data: { id: "old", identifier: "x", value: userId, expiresAt: past },
      });
      await cleanup();
      expect(await prisma.session.count({ where: { id: "old" } })).toBe(0);
      expect(await prisma.verification.count({ where: { id: "old" } })).toBe(0);
      expect((await me(cookie)).status).toBe(200);
    });
  });

  it("refuses to delete anything but the files of one user", async () => {
    for (const prefix of ["", "/", "users/", "users//", "users/a", "other/a/", "users/../"]) {
      await expect(s3.deletePrefix(prefix)).rejects.toThrow("Invalid prefix");
    }
  });
});
