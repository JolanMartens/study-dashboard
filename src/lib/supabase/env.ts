export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// Supabase's new "publishable" key; the older "anon" key works too.
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
// Demo mode runs the whole app in the browser with sample data, no database.
export const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
export const isConfigured = isDemo || Boolean(SUPABASE_URL && SUPABASE_KEY);
