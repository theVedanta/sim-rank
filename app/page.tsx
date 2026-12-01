import { cacheLife } from "next/cache";
import { Board } from "@/components/board";
import { SEED_SIMS } from "@/lib/seed";
import { getPublicClient } from "@/lib/supabase/server";
import { SIM_COLUMNS, type Sim } from "@/lib/types";

// Prerendered list, refreshed every ~30s; Realtime keeps it live after load.
async function loadSims(): Promise<Sim[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 3600 });
  const supabase = getPublicClient();
  if (!supabase) return SEED_SIMS;
  const { data, error } = await supabase
    .from("sims")
    .select(SIM_COLUMNS)
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) {
    console.error("loadSims failed", error);
    return [];
  }
  return data as Sim[];
}

export default async function Home() {
  return <Board initial={await loadSims()} />;
}
