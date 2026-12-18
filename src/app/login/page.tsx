"use client";

import { StackedLogo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";
import { useT } from "@/lib/useT";

export default function LoginPage() {
  const t = useT();
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <h1 className="mb-2 flex justify-center">
            <StackedLogo width={190} />
          </h1>
          <p className="text-sm text-muted">{t("Tasks, courses and progress in one place.")}</p>
        </div>
        <LoginForm />
        <p className="mt-6 text-center text-xs text-muted">{t("Your data is private to your account.")}</p>
      </div>
    </main>
  );
}
