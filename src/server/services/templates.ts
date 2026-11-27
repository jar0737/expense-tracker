import type { Prisma, TransactionType } from "@/generated/prisma/client";
import { berlinDay } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import { assertUsableCategory, createTransaction } from "./transactions";
import { currentTime } from "@/lib/clock";

const withCategory = {
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.TemplateInclude;

type TemplateRow = Prisma.TemplateGetPayload<{ include: typeof withCategory }>;

function toDto({ userId: _userId, categoryId: _categoryId, ...template }: TemplateRow) {
  return template;
}

function notFound() {
  return new AppError("NOT_FOUND", 404, "Vorlage nicht gefunden.");
}

export async function listTemplates(userId: string) {
  const templates = await prisma.template.findMany({
    where: { userId },
    orderBy: [{ useCount: "desc" }, { name: "asc" }],
    include: withCategory,
  });
  return templates.map(toDto);
}

export type TemplateInput = {
  name: string;
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  description?: string;
};

export async function createTemplate(userId: string, input: TemplateInput) {
  await assertUsableCategory(prisma, userId, input.categoryId, input.type);
  const template = await prisma.template.create({
    data: { ...input, userId, description: input.description ?? input.name },
    include: withCategory,
  });
  return toDto(template);
}

export async function updateTemplate(
  userId: string,
  templateId: string,
  input: Partial<Omit<TemplateInput, "type">>,
) {
  const existing = await prisma.template.findFirst({ where: { id: templateId, userId } });
  if (!existing) throw notFound();
  if (input.categoryId !== undefined) {
    await assertUsableCategory(prisma, userId, input.categoryId, existing.type);
  }
  const template = await prisma.template.update({
    where: { id: templateId },
    data: input,
    include: withCategory,
  });
  return toDto(template);
}

export async function deleteTemplate(userId: string, templateId: string) {
  const { count } = await prisma.template.deleteMany({ where: { id: templateId, userId } });
  if (count === 0) throw notFound();
}

/** Books the template with today's date, optionally with another amount, and counts the use. */
export async function applyTemplate(
  userId: string,
  templateId: string,
  input: { amountCents?: number },
  now = currentTime(),
) {
  const template = await prisma.template.findFirst({ where: { id: templateId, userId } });
  if (!template) throw notFound();

  const result = await createTransaction(userId, {
    type: template.type,
    amountCents: input.amountCents ?? template.amountCents,
    date: berlinDay(now),
    description: template.description,
    categoryId: template.categoryId,
  });
  await prisma.template.update({
    where: { id: templateId },
    data: { useCount: { increment: 1 } },
  });
  return result;
}
