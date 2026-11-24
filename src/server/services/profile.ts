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

export type ProfileUpdate = {
  firstName?: string | null;
  lastName?: string | null;
  accountNotes?: string | null;
};

export async function updateProfile(userId: string, input: ProfileUpdate) {
  await prisma.user.update({
    where: { id: userId },
    // Mails greet with the account name, so it follows the first name.
    data: { ...input, name: input.firstName ?? undefined },
  });
  return getProfile(userId);
}
