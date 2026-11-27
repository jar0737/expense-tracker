/**
 * pnpm fonts: fetches Satoshi from Fontshare into src/app/fonts/, unless it is there already.
 *
 * The ITF Free Font License (FFL 2.0) allows self-hosting for our own app but forbids
 * redistribution, also through repositories, and any change to the files. So the font is not
 * committed: every checkout fetches its own copy here, and the file is copied byte for byte.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

const SOURCE = "https://api.fontshare.com/v2/fonts/download/satoshi";
const ENTRY = "Satoshi_Complete/Fonts/WEB/fonts/Satoshi-Variable.woff2";
const TARGET = path.resolve(import.meta.dirname, "../src/app/fonts/Satoshi-Variable.woff2");

/** Reads one file out of a zip archive, using its central directory. */
function readZipEntry(zip: Buffer, name: string): Buffer {
  const endOfDirectory = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endOfDirectory < 0) throw new Error("Keine ZIP-Datei.");
  const count = zip.readUInt16LE(endOfDirectory + 10);
  let offset = zip.readUInt32LE(endOfDirectory + 16);
  for (let index = 0; index < count; index++) {
    const method = zip.readUInt16LE(offset + 10);
    const compressedSize = zip.readUInt32LE(offset + 20);
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    const localHeader = zip.readUInt32LE(offset + 42);
    const entryName = zip.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (entryName === name) {
      const dataStart =
        localHeader + 30 + zip.readUInt16LE(localHeader + 26) + zip.readUInt16LE(localHeader + 28);
      const data = zip.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      throw new Error(`Unbekanntes Packverfahren ${method}.`);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`${name} fehlt im Paket.`);
}

async function main() {
  if (existsSync(TARGET)) return;
  console.log("Lade Satoshi von Fontshare …");
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`Fontshare antwortet ${response.status}.`);
  const font = readZipEntry(Buffer.from(await response.arrayBuffer()), ENTRY);
  if (font.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("Keine WOFF2-Datei.");
  mkdirSync(path.dirname(TARGET), { recursive: true });
  writeFileSync(TARGET, font);
  console.log(`Geschrieben: ${path.relative(process.cwd(), TARGET)}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.error(
    "Ohne Netz: Satoshi-Variable.woff2 von https://www.fontshare.com/fonts/satoshi nach src/app/fonts/ legen.",
  );
  process.exitCode = 1;
});
