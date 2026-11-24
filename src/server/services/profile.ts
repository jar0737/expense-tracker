import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      firstName: true,
      lastName: true,
      accountNotes: true,
      settings: { omit: { userId: true } },
    },
  });
  if (!user) throw new AppError("NOT_FOUND", 404, "Konto nicht gefunden.");

  const { settings, ...profile } = user;
  return { user: profile, settings };
}

export async function updateSettings(
  userId: string,
  input: Omit<Prisma.UserSettingsUncheckedUpdateInput, "userId">,
) {
  await prisma.userSettings.update({ where: { userId }, data: input });
  return getProfile(userId);
}
