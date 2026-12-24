import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import ChargersDirectory, {
  type PublicCharger,
} from "@/components/ChargersDirectory";

export const metadata: Metadata = {
  title: "Singapore Public EV Chargers — Maxus MIFA Assistant SG (MMAS)",
  description:
    "Simple, friendly directory of public EV charging hubs across Singapore compatible with Maxus MIFA 7 and MIFA 9 (Type 2 AC & CCS2 DC), with Google Maps links and live operator maps.",
};

function loadChargers(): PublicCharger[] {
  const filePath = path.join(process.cwd(), "data", "sg-ev-chargers.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as PublicCharger[];
}

export default function ChargersPage() {
  const chargers = loadChargers();
  return <ChargersDirectory chargers={chargers} />;
}
