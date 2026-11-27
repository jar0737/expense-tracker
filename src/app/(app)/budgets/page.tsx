import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Budgets" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Budgets"
      intro="Budget je Kategorie und wie viel davon schon ausgegeben ist."
    />
  );
}
