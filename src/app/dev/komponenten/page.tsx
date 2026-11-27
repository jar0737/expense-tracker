import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComponentGallery } from "@/components/dev/ComponentGallery";

export const metadata: Metadata = { title: "Bausteine", robots: { index: false } };

/** All building blocks with sample data; only in development. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ComponentGallery />;
}
