import nodemailer from "nodemailer";
import { env } from "@/lib/env";
import { logger } from "@/server/log";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type MailTransport = {
  sendMail(message: MailMessage & { from: string }): Promise<unknown>;
};

function createSmtpTransport(): MailTransport {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
}

let transport: MailTransport | undefined;

/** Lets tests read mails from memory instead of sending them. */
export function setMailTransport(replacement: MailTransport | undefined): void {
  transport = replacement;
}

export async function sendMail(message: MailMessage): Promise<void> {
  transport ??= createSmtpTransport();
  await transport.sendMail({ ...message, from: env.MAIL_FROM });
}

/**
 * Sends without waiting, so the response time does not reveal whether an account exists.
 * Logs only the error name: messages can contain the recipient's address.
 */
export function sendMailInBackground(message: MailMessage): void {
  sendMail(message).catch((error: unknown) => {
    logger.error({ err: error }, "mail failed");
  });
}
