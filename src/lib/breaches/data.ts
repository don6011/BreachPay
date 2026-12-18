import { useQuery } from "@tanstack/react-query";
import { cleanBreaches, PUBLIC_BREACH_COLUMNS, type PublicBreach } from "./types";
import { breachesForCompany, sortBreaches } from "./format";

const STALE_MS = 5 * 60_000;

export const breachKeys = {
  list: ["public-breaches"] as const,
};

async function db() {
  const { supabase } = await import("@/integrations/supabase/client");
  return supabase;
}

/**
 * Published Breach Watch entries. Never throws: if breach data can't load, the
 * settlement pages around it still work, so callers get an empty list.
 */
export async function fetchPublicBreaches(): Promise<PublicBreach[]> {
  try {
    const supabase = await db();
    // The generated database types predate the Breach Watch columns, so this
    // query is untyped; cleanBreaches() checks every row's shape instead.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = supabase.from("breach_catalog") as any;
    const { data, error } = await table
      .select(PUBLIC_BREACH_COLUMNS)
      .eq("published", true)
      .eq("active", true)
      .order("disclosed_on", { ascending: false })
      .limit(1000);
    if (error) {
      console.warn("Breach list unavailable:", error.message);
      return [];
    }
    return sortBreaches(cleanBreaches(data));
  } catch (e) {
    console.warn("Breach list unavailable:", e);
    return [];
  }
}

export function usePublicBreaches() {
  return useQuery({ queryKey: breachKeys.list, queryFn: fetchPublicBreaches, staleTime: STALE_MS });
}

export function useCompanyBreaches(slug: string) {
  const query = usePublicBreaches();
  return { ...query, data: query.data ? breachesForCompany(query.data, slug) : undefined };
}

/** Breach entries that point at this settlement. */
export function useBreachesForSettlement(settlementId: string | undefined) {
  const query = usePublicBreaches();
  return (query.data ?? []).filter((b) => !!settlementId && b.settlement_id === settlementId);
}
