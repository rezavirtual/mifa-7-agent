import type { Metadata } from "next";
import ChargersDirectory from "@/components/ChargersDirectory";
import { getPublicChargers } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Singapore Public EV Chargers — Maxus MIFA Assistant SG (MMAS)",
  description:
    "Simple, friendly sortable and filterable table of public EV charging hubs across Singapore compatible with Maxus MIFA 7 and MIFA 9 (Type 2 AC & CCS2 DC), refreshed daily.",
};

export default async function ChargersPage() {
  const payload = await getPublicChargers();
  return (
    <ChargersDirectory
      chargers={payload.chargers}
      lastRefreshedAt={payload.lastRefreshedAt}
    />
  );
}
