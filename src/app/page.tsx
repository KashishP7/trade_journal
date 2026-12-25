import { getSupabase } from "@/lib/supabase";

// Read the database on every request instead of once at build time.
export const dynamic = "force-dynamic";

async function checkDatabase() {
  try {
    const { data, error } = await getSupabase().from("trades").select("id");
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: `${data.length} trades logged` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Unknown error" };
  }
}

// Temporary Day 1 page. Day 3 replaces it with the trades list.
export default async function Home() {
  const db = await checkDatabase();
  return (
    <main className="mx-auto w-full max-w-3xl p-8">
      <h1 className="text-xl font-semibold">Gold Journal</h1>
      <p className={`mt-4 font-mono ${db.ok ? "text-green-400" : "text-red-400"}`}>
        {db.ok ? "Connected" : "Not connected"}: {db.message}
      </p>
    </main>
  );
}
