import type { Metadata } from "next";
import ChargersDirectory from "@/components/ChargersDirectory";

export const metadata: Metadata = {
  title:
    "Singapore EV Chargers & Public Carparks — Maxus MIFA Assistant SG (MMAS)",
  description:
    "External Singapore live EV charger maps and a compiled, searchable, sortable, and filterable directory of 2,800+ Singapore public carparks (LTA OneMotoring, data.gov.sg HDB, EVolt SG).",
};

export default function ChargersPage() {
  return <ChargersDirectory />;
}
