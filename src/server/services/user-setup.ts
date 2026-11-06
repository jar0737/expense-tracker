import { CATEGORY_COLORS, INCOME_COLOR } from "@/lib/palette";
import { prisma } from "@/server/db";

const STARTER_EXPENSE_CATEGORIES = ["Wohnen", "Lebensmittel", "Mobilität", "Freizeit", "Sonstiges"];
const STARTER_INCOME_CATEGORIES = ["Gehalt", "Sonstige Einnahme"];

/** Everything a new account starts with: default settings and starter categories without budget. */
export async function createStarterData(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.userSettings.create({ data: { userId } }),
    prisma.category.createMany({
      data: [
        ...STARTER_EXPENSE_CATEGORIES.map((name, index) => ({
          userId,
          name,
          kind: "EXPENSE" as const,
          color: CATEGORY_COLORS[index % CATEGORY_COLORS.length]!,
          sortOrder: index,
        })),
        ...STARTER_INCOME_CATEGORIES.map((name, index) => ({
          userId,
          name,
          kind: "INCOME" as const,
          color: INCOME_COLOR,
          sortOrder: index,
        })),
      ],
    }),
  ]);
}
