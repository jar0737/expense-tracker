import { expect } from "@playwright/test";
import { MAILPIT_URL } from "./env";

/** The first link in the newest mail to an address, waiting until it has arrived. */
export async function linkFromMail(to: string): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const { messages } = (await search.json()) as { messages: { ID: string }[] };
        if (!messages.length) return "";
        const message = await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`);
        const { Text } = (await message.json()) as { Text: string };
        link = /https?:\/\/\S+/.exec(Text)?.[0] ?? "";
        return link;
      },
      { timeout: 15_000, message: `Keine Mail an ${to}` },
    )
    .not.toBe("");
  return link;
}
