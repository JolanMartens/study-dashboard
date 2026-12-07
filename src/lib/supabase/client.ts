import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, isDemo } from "./env";
import { createDemoClient } from "./demo";

let client: SupabaseClient | null = null;

export function supabaseBrowser() {
  if (!client) client = isDemo ? createDemoClient() : createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
