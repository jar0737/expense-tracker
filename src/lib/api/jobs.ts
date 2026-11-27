import { z } from "zod";

export const health = z.strictObject({ ok: z.literal(true) });

export const recurringRun = z.strictObject({
  created: z.number().int().meta({ description: "Neu angelegte Buchungen" }),
});

export const monthCloseRun = z.strictObject({
  closed: z.number().int().meta({ description: "Neu abgeschlossene Monate über alle Nutzer" }),
});

export const cleanupRun = z.strictObject({
  storageDeleted: z
    .number()
    .int()
    .meta({ description: "Gelöschte Dateibereiche gelöschter Konten" }),
  storagePending: z
    .number()
    .int()
    .meta({ description: "Noch offen, beim nächsten Lauf neu versucht" }),
  auditDeleted: z.number().int().meta({ description: "Protokolleinträge älter als 90 Tage" }),
});
