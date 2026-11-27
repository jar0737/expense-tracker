import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/shell/PagePlaceholder";

export const metadata: Metadata = { title: "Sparziele" };

export default function Page() {
  return (
    <PagePlaceholder title="Sparziele" intro="Deine Ziele und was jeder Monat dafür übrig lässt." />
  );
}
