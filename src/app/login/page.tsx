import { Suspense } from "react";
import { LoginButton, LoginError } from "./LoginButton";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mb-2 text-4xl">📚</div>
        <h1 className="mb-1 text-2xl font-bold">Study Dashboard</h1>
        <p className="mb-6 text-sm text-muted">Tasks, courses and progress in one place.</p>
        <Suspense>
          <LoginError />
        </Suspense>
        <LoginButton />
        <p className="mt-6 text-xs text-muted">Invite only. Your data is private to your account.</p>
      </div>
    </main>
  );
}
