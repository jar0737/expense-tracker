import { vi } from "vitest";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { setMailTransport, type MailMessage } from "@/server/mail/send";

export const BASE_URL = "http://localhost:3000";
export const STRONG_PASSWORD = "Sicheres-Passwort-1";

export const mails: MailMessage[] = [];

export function captureMails(): void {
  mails.length = 0;
  setMailTransport({
    sendMail: async (message) => {
      mails.push(message);
    },
  });
}

/** Waits for the next mail to the address, because mails go out in the background. */
export async function nextMailTo(to: string): Promise<MailMessage> {
  return vi.waitFor(
    () => {
      const mail = mails.findLast((candidate) => candidate.to === to);
      if (!mail) throw new Error(`No mail to ${to}`);
      return mail;
    },
    { timeout: 3000, interval: 20 },
  );
}

export function linkIn(mail: MailMessage): string {
  const link = /https?:\/\/\S+/.exec(mail.text)?.[0];
  if (!link) throw new Error("No link in mail");
  return link;
}

export function authPostRequest(
  path: string,
  body: unknown,
  options: { cookie?: string; ip?: string; origin?: string } = {},
): Promise<Response> {
  return authPost(
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: options.origin ?? BASE_URL,
        "x-forwarded-for": options.ip ?? "203.0.113.10",
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

export function followLink(link: string): Promise<Response> {
  return authGet(new Request(link, { headers: { origin: BASE_URL } }));
}

export function sessionCookie(response: Response): string {
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]!);
  const cookie = cookies.find((value) => value.includes("session_token"));
  if (!cookie) throw new Error("No session cookie");
  return cookie;
}

export function register(email: string, password = STRONG_PASSWORD): Promise<Response> {
  return authPostRequest("/sign-up/email", { name: "Testperson", email, password });
}

export function signIn(
  email: string,
  password = STRONG_PASSWORD,
  options: { ip?: string } = {},
): Promise<Response> {
  return authPostRequest("/sign-in/email", { email, password }, options);
}

/** Runs the whole path from registration to a session and returns the session cookie. */
export async function createVerifiedSession(email: string): Promise<string> {
  await register(email);
  await followLink(linkIn(await nextMailTo(email)));
  return sessionCookie(await signIn(email));
}
