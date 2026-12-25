import "server-only"; // build fails if a browser component imports this file
import { createClient } from "@supabase/supabase-js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Add it to .env.local and restart npm run dev.`);
  return value;
}

// The secret key skips Row Level Security, so this client is server-only.
export function getSupabase() {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
