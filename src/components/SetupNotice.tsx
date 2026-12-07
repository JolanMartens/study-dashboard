export function SetupNotice() {
  return (
    <main className="mx-auto max-w-lg p-10">
      <h1 className="mb-3 text-2xl font-bold">Almost there</h1>
      <p className="text-muted">
        Supabase isn&apos;t connected yet. Copy <code>.env.example</code> to <code>.env.local</code>, fill in your
        Supabase URL and publishable key, and restart the server. The README has the full steps.
      </p>
    </main>
  );
}
