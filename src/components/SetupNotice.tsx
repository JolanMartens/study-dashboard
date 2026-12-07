export function SetupNotice() {
  return (
    <main className="mx-auto max-w-lg p-10">
      <h1 className="mb-3 text-2xl font-bold">Almost there</h1>
      <p className="text-muted">
        Firebase isn&apos;t connected yet. Copy <code>.env.example</code> to <code>.env.local</code>, fill in your
        Firebase web app config and restart the server. Or set <code>NEXT_PUBLIC_DEMO_MODE=1</code> to try it with
        sample data. The README has the full steps.
      </p>
    </main>
  );
}
