import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailNotice } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "E-Mail bestätigen" };

export default function Page() {
  return (
    <Suspense>
      <VerifyEmailNotice />
    </Suspense>
  );
}
