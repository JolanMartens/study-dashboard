import { StackedLogo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <h1 className="mb-2 flex justify-center">
            <StackedLogo width={190} />
          </h1>
          <p className="text-sm text-muted">Tasks, courses and progress in one place.</p>
        </div>
        <LoginForm />
        <p className="mt-6 text-center text-xs text-muted">Your data is private to your account.</p>
      </div>
    </main>
  );
}
