import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE as deleteRoute, PATCH as patchRoute } from "@/app/api/receipts/[id]/route";
import { POST as uploadRoute } from "@/app/api/receipts/route";
import { GET as urlRoute } from "@/app/api/receipts/[id]/url/route";
import { GET as listTransactions } from "@/app/api/transactions/route";
import { DELETE as deleteTransactionRoute } from "@/app/api/transactions/[id]/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { uploadReceipt } from "@/server/services/receipts";
import { BASE_URL, captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { addExpense, apiRequest, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});

function fixture(name: string): Buffer {
  return readFileSync(path.join(__dirname, "../../fixtures", name));
}

function uploadRequest(
  cookie: string | undefined,
  bytes: Uint8Array,
  fileName: string,
  transactionId?: string,
): Request {
  const form = new FormData();
  form.set("file", new File([Buffer.from(bytes)], fileName));
  if (transactionId) form.set("transactionId", transactionId);
  return new Request(`${BASE_URL}/api/receipts`, {
    method: "POST",
    headers: { origin: BASE_URL, ...(cookie ? { cookie } : {}) },
    body: form,
  });
}

describe("receipt endpoints", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let categoryA: string;
  let bookingA: string;

  const upload = async (name = "with-gps.jpg", transactionId?: string, cookie = cookieA) =>
    uploadRoute(uploadRequest(cookie, fixture(name), name, transactionId), NO_PARAMS);

  const uploadOk = async (name = "with-gps.jpg", transactionId?: string) => {
    const response = await upload(name, transactionId);
    expect(response.status).toBe(201);
    return response.json();
  };

  const signedUrl = async (id: string, cookie = cookieA) =>
    urlRoute(apiRequest(`/api/receipts/${id}/url`, { cookie }), routeParams({ id }));

  const storedBytes = async (id: string) => {
    const { url } = await (await signedUrl(id)).json();
    const response = await fetch(url);
    expect(response.status).toBe(200);
    return Buffer.from(await response.arrayBuffer());
  };

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
    userB = (await prisma.user.findUniqueOrThrow({ where: { email: "b@example.com" } })).id;
    categoryA = await categoryIdOf(userA, "Freizeit");
  }, 30_000);

  beforeEach(async () => {
    await prisma.receipt.deleteMany();
    await prisma.transaction.deleteMany();
    bookingA = (await addExpense(userA, categoryA, 1000)).id;
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("upload", () => {
    it("stores a JPG that can be fetched through the signed URL as an image", async () => {
      const receipt = await uploadOk();
      expect(receipt).toMatchObject({ fileName: "with-gps.jpg", mimeType: "image/jpeg" });

      const { url, expiresInSeconds } = await (await signedUrl(receipt.id)).json();
      expect(expiresInSeconds).toBe(300);
      expect(url).toContain("X-Amz-Expires=300");

      const response = await fetch(url);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
      expect(image.width).toBe(32);
    });

    it.each([
      ["with-gps.jpg", "image/jpeg"],
      ["with-gps.png", "image/png"],
      ["with-gps.webp", "image/webp"],
      ["sample.heic", "image/heic"],
      ["sample.pdf", "application/pdf"],
    ])("accepts %s as %s", async (name, mimeType) => {
      expect((await uploadOk(name)).mimeType).toBe(mimeType);
    });

    it("takes the type from the content, not from the file name", async () => {
      const response = await uploadRoute(
        uploadRequest(cookieA, fixture("with-gps.png"), "falsche-endung.jpg"),
        NO_PARAMS,
      );
      expect((await response.json()).mimeType).toBe("image/png");
    });

    it.each(["renamed-program.jpg", "notes.txt"])("refuses %s with 400", async (name) => {
      const response = await upload(name);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("UNSUPPORTED_FILE_TYPE");
      expect(await prisma.receipt.count()).toBe(0);
    });

    it("refuses a broken image with a valid signature", async () => {
      const start = fixture("with-gps.jpg").subarray(0, 12);
      const response = await uploadRoute(uploadRequest(cookieA, start, "kaputt.jpg"), NO_PARAMS);
      expect(response.status).toBe(400);
      expect(await prisma.receipt.count()).toBe(0);
    });

    it("answers 413 in German above 10 MB", async () => {
      const tooBig = new Uint8Array(10 * 1024 * 1024 + 1);
      const response = await uploadRoute(uploadRequest(cookieA, tooBig, "gross.pdf"), NO_PARAMS);
      expect(response.status).toBe(413);
      expect((await response.json()).error.message).toBe("Die Datei ist größer als 10 MB.");
    });

    it("answers 413 from the header alone, before reading the body", async () => {
      const request = new Request(`${BASE_URL}/api/receipts`, {
        method: "POST",
        headers: {
          origin: BASE_URL,
          cookie: cookieA,
          "content-length": String(50 * 1024 * 1024),
          "content-type": "multipart/form-data; boundary=x",
        },
        body: "--x--",
      });
      expect((await uploadRoute(request, NO_PARAMS)).status).toBe(413);
    });

    it("accepts a file of exactly 10 MB", async () => {
      const pdf = Buffer.concat([fixture("sample.pdf")]);
      const exact = new Uint8Array(10 * 1024 * 1024);
      exact.set(pdf);
      const response = await uploadRoute(uploadRequest(cookieA, exact, "genau.pdf"), NO_PARAMS);
      expect(response.status).toBe(201);
    });

    it("answers 400 without a file", async () => {
      const request = new Request(`${BASE_URL}/api/receipts`, {
        method: "POST",
        headers: { origin: BASE_URL, cookie: cookieA },
        body: new FormData(),
      });
      expect((await uploadRoute(request, NO_PARAMS)).status).toBe(400);
    });

    it("keeps the cleaned name in the record and no name in the key", async () => {
      const response = await uploadRoute(
        uploadRequest(cookieA, fixture("with-gps.jpg"), "../../böse name.jpg"),
        NO_PARAMS,
      );
      const { id, fileName } = await response.json();
      expect(fileName).toBe("böse name.jpg");
      const stored = await prisma.receipt.findUniqueOrThrow({ where: { id } });
      expect(stored.storageKey).toBe(`users/${userA}/receipts/${id}`);
    });
  });

  describe("metadata", () => {
    it.each(["with-gps.jpg", "with-gps.png", "with-gps.webp"])(
      "removes EXIF and GPS from %s",
      async (name) => {
        expect((await sharp(fixture(name)).metadata()).exif).toBeDefined();
        const { id } = await uploadOk(name);
        const stored = await storedBytes(id);
        expect((await sharp(stored).metadata()).exif).toBeUndefined();
        expect(stored.includes("Geheim-Marker")).toBe(false);
      },
    );

    it("stores a PDF unchanged", async () => {
      const { id } = await uploadOk("sample.pdf");
      expect((await storedBytes(id)).equals(fixture("sample.pdf"))).toBe(true);
    });
  });

  describe("linking", () => {
    const patch = (id: string, transactionId: string | null, cookie = cookieA) =>
      patchRoute(
        apiRequest(`/api/receipts/${id}`, { method: "PATCH", cookie, body: { transactionId } }),
        routeParams({ id }),
      );

    const hasReceipt = async () => {
      const response = await listTransactions(
        apiRequest("/api/transactions", { cookie: cookieA }),
        NO_PARAMS,
      );
      const { items } = await response.json();
      return items.find((item: { id: string }) => item.id === bookingA).hasReceipt;
    };

    it("links directly on upload and shows hasReceipt in the list", async () => {
      expect(await hasReceipt()).toBe(false);
      const receipt = await uploadOk("with-gps.jpg", bookingA);
      expect(receipt.transactionId).toBe(bookingA);
      expect(await hasReceipt()).toBe(true);
    });

    it("links and unlinks later", async () => {
      const { id } = await uploadOk();
      expect((await patch(id, bookingA)).status).toBe(200);
      expect(await hasReceipt()).toBe(true);

      const unlinked = await patch(id, null);
      expect((await unlinked.json()).transactionId).toBeNull();
      expect(await hasReceipt()).toBe(false);
    });

    it("allows only one receipt per booking", async () => {
      await uploadOk("with-gps.jpg", bookingA);
      const second = await uploadOk("sample.pdf");
      expect((await patch(second.id, bookingA)).status).toBe(409);
      expect((await upload("with-gps.png", bookingA)).status).toBe(409);
    });

    it("keeps the receipt when its booking is deleted", async () => {
      const { id } = await uploadOk("with-gps.jpg", bookingA);
      await deleteTransactionRoute(
        apiRequest(`/api/transactions/${bookingA}`, { method: "DELETE", cookie: cookieA }),
        routeParams({ id: bookingA }),
      );
      const receipt = await prisma.receipt.findUniqueOrThrow({ where: { id } });
      expect(receipt.transactionId).toBeNull();
      expect((await signedUrl(id)).status).toBe(200);
    });

    it("answers 400 for a missing transactionId field", async () => {
      const { id } = await uploadOk();
      const response = await patchRoute(
        apiRequest(`/api/receipts/${id}`, { method: "PATCH", cookie: cookieA, body: {} }),
        routeParams({ id }),
      );
      expect(response.status).toBe(400);
    });
  });

  describe("deleting", () => {
    it("removes record and file", async () => {
      const { id } = await uploadOk();
      const { url } = await (await signedUrl(id)).json();
      expect((await fetch(url)).status).toBe(200);

      const response = await deleteRoute(
        apiRequest(`/api/receipts/${id}`, { method: "DELETE", cookie: cookieA }),
        routeParams({ id }),
      );
      expect(response.status).toBe(204);
      expect(await prisma.receipt.count({ where: { id } })).toBe(0);
      expect((await fetch(url)).status).toBe(404);
    });
  });

  describe("privacy of the bucket", () => {
    it("does not serve a file without a signature", async () => {
      const { id } = await uploadOk();
      const { url } = await (await signedUrl(id)).json();
      expect((await fetch(url.split("?")[0])).status).toBe(403);
    });
  });

  describe("extractor", () => {
    it("stores what an extractor finds", async () => {
      const receipt = await uploadReceipt(
        userA,
        { bytes: fixture("sample.pdf"), fileName: "a.pdf" },
        { extract: async () => ({ merchant: "REWE", amountCents: 6430 }) },
      );
      const stored = await prisma.receipt.findUniqueOrThrow({ where: { id: receipt.id } });
      expect(stored.extracted).toEqual({ merchant: "REWE", amountCents: 6430 });
    });

    it("stores nothing with the default extractor", async () => {
      const { id } = await uploadOk("sample.pdf");
      const stored = await prisma.receipt.findUniqueOrThrow({ where: { id } });
      expect(stored.extracted).toBeNull();
    });
  });

  describe("without a session", () => {
    const id = routeParams({ id: "x" });
    it.each([
      ["POST", () => uploadRoute(uploadRequest(undefined, fixture("sample.pdf"), "a"), NO_PARAMS)],
      ["GET url", () => urlRoute(apiRequest("/api/receipts/x/url"), id)],
      [
        "PATCH",
        () =>
          patchRoute(
            apiRequest("/api/receipts/x", { method: "PATCH", body: { transactionId: null } }),
            id,
          ),
      ],
      ["DELETE", () => deleteRoute(apiRequest("/api/receipts/x", { method: "DELETE" }), id)],
    ])("%s answers 401", async (_name, call) => {
      expect((await call()).status).toBe(401);
    });
  });

  describe("tenant separation", () => {
    it("POST ignores nothing: a foreign booking cannot take a receipt", async () => {
      const response = await upload("with-gps.jpg", bookingA, cookieB);
      expect(response.status).toBe(404);
      expect(await prisma.receipt.count({ where: { userId: userB } })).toBe(0);
    });

    it("GET url answers 404 for a foreign receipt", async () => {
      const { id } = await uploadOk();
      expect((await signedUrl(id, cookieB)).status).toBe(404);
    });

    it("PATCH answers 404 for a foreign receipt and changes nothing", async () => {
      const { id } = await uploadOk("with-gps.jpg", bookingA);
      const response = await patchRoute(
        apiRequest(`/api/receipts/${id}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { transactionId: null },
        }),
        routeParams({ id }),
      );
      expect(response.status).toBe(404);
      const receipt = await prisma.receipt.findUniqueOrThrow({ where: { id } });
      expect(receipt.transactionId).toBe(bookingA);
    });

    it("PATCH refuses a foreign booking as link target", async () => {
      const own = await uploadRoute(
        uploadRequest(cookieB, fixture("sample.pdf"), "a.pdf"),
        NO_PARAMS,
      );
      const { id } = await own.json();
      const response = await patchRoute(
        apiRequest(`/api/receipts/${id}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { transactionId: bookingA },
        }),
        routeParams({ id }),
      );
      expect(response.status).toBe(404);
    });

    it("DELETE answers 404 for a foreign receipt and keeps it", async () => {
      const { id } = await uploadOk();
      const response = await deleteRoute(
        apiRequest(`/api/receipts/${id}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.receipt.count({ where: { id } })).toBe(1);
      expect((await storedBytes(id)).length).toBeGreaterThan(0);
    });
  });
});
