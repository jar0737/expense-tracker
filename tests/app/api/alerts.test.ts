import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as listRoute } from "@/app/api/alerts/route";
import { POST as ackRoute } from "@/app/api/alerts/[id]/ack/route";
import { GET as meRoute } from "@/app/api/me/route";
import { PATCH as settingsRoute } from "@/app/api/me/settings/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { apiRequest, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});

describe("alert endpoints and alert settings", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let ids: string[];

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
  }, 30_000);

  beforeEach(async () => {
    await prisma.alert.deleteMany();
    ids = [];
    for (let day = 1; day <= 3; day++) {
      const { id } = await prisma.alert.create({
        data: {
          userId: userA,
          kind: "ANOMALY",
          month: "2026-10",
          createdAt: new Date(Date.UTC(2026, 9, day)),
          payload: { count: 4, totalCents: 28960, minCents: 5000, spanHours: 72 },
        },
      });
      ids.push(id);
    }
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const list = async (query = "", cookie = cookieA) =>
    listRoute(apiRequest(`/api/alerts${query}`, { cookie }), NO_PARAMS);
  const ack = (id: string, cookie = cookieA) =>
    ackRoute(apiRequest(`/api/alerts/${id}/ack`, { method: "POST", cookie }), routeParams({ id }));
  const settings = (body: unknown, cookie = cookieA) =>
    settingsRoute(apiRequest("/api/me/settings", { method: "PATCH", cookie, body }), NO_PARAMS);
  const listedIds = async (query = "", cookie = cookieA) =>
    (await (await list(query, cookie)).json()).items.map((item: { id: string }) => item.id);

  it.each([
    ["GET /alerts", () => list("", "")],
    ["POST /alerts/:id/ack", () => ack("x", "")],
    ["PATCH /me/settings", () => settings({}, "")],
  ])("%s answers 401 without a session", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });

  it("lists the newest first, with a finished German message", async () => {
    const body = await (await list()).json();
    expect(body.items[0]).toMatchObject({
      id: ids[2],
      kind: "ANOMALY",
      acknowledged: false,
      message: "4 Ausgaben über 50 € innerhalb von 72 Stunden, zusammen 289,60 €.",
    });
    expect(await listedIds()).toEqual(ids.toReversed());
  });

  it("acknowledges an alert and then leaves it out of the open ones", async () => {
    const response = await ack(ids[1]!);
    expect(await response.json()).toMatchObject({ id: ids[1], acknowledged: true });
    expect(await listedIds("?open=true")).toEqual([ids[2], ids[0]]);
    expect(await listedIds()).toHaveLength(3);
  });

  it("keeps the first time when an alert is acknowledged twice", async () => {
    await ack(ids[0]!);
    const first = await prisma.alert.findUnique({ where: { id: ids[0] } });
    expect((await ack(ids[0]!)).status).toBe(200);
    const second = await prisma.alert.findUnique({ where: { id: ids[0] } });
    expect(second!.acknowledgedAt).toEqual(first!.acknowledgedAt);
  });

  it("pages through the list", async () => {
    const first = await (await list("?limit=2")).json();
    expect(first.items).toHaveLength(2);
    expect(await listedIds(`?limit=2&cursor=${first.nextCursor}`)).toEqual([ids[0]]);
  });

  it.each(["?limit=0", "?limit=101", "?open=maybe", "?cursor=x"])("rejects %s", async (query) => {
    expect((await list(query)).status).toBe(400);
  });

  it("hides alerts of another user", async () => {
    expect(await listedIds("", cookieB)).toEqual([]);
    expect((await ack(ids[0]!, cookieB)).status).toBe(404);
    expect((await prisma.alert.findUnique({ where: { id: ids[0] } }))!.acknowledgedAt).toBeNull();
  });

  it("answers 404 for an alert that does not exist", async () => {
    expect((await ack("missing")).status).toBe(404);
  });

  describe("settings", () => {
    it.each([
      [{ anomalyEnabled: false }],
      [{ anomalyCount: 2 }],
      [{ anomalyCount: 20 }],
      [{ anomalyMinCents: 1000 }],
      [{ anomalyMinCents: 100000 }],
      [{ anomalyWindowHours: 24 }],
      [{ anomalyWindowHours: 168 }],
    ])("saves %j", async (body) => {
      const response = await settings(body);
      expect(response.status).toBe(200);
      expect((await response.json()).settings).toMatchObject(body);
      const me = await (await meRoute(apiRequest("/api/me", { cookie: cookieA }))).json();
      expect(me.settings).toMatchObject(body);
    });

    it.each([
      [{ anomalyCount: 1 }],
      [{ anomalyCount: 21 }],
      [{ anomalyCount: 4.5 }],
      [{ anomalyMinCents: 999 }],
      [{ anomalyMinCents: 100001 }],
      [{ anomalyWindowHours: 48 }],
      [{ anomalyEnabled: "yes" }],
      [{ userId: "someone-else" }],
      [{}],
    ])("rejects %j", async (body) => {
      expect((await settings(body)).status).toBe(400);
    });

    it("changes only the own settings", async () => {
      await settings({ anomalyCount: 7 });
      await settings({ anomalyCount: 3 }, cookieB);
      expect(await prisma.userSettings.findUnique({ where: { userId: userA } })).toMatchObject({
        anomalyCount: 7,
      });
    });
  });
});
