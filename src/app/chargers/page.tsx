import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import ChargersDirectory from "@/components/ChargersDirectory";
import type { PublicCarpark } from "@/lib/types";

export const metadata: Metadata = {
  title:
    "Singapore EV Chargers & Public Carparks — Maxus MIFA Assistant SG (MMAS)",
  description:
    "External Singapore live EV charger maps and a verified searchable, sortable, and filterable table of Singapore public carparks with parking rates, height limits, and EV availability.",
};

function loadPublicCarparks(): PublicCarpark[] {
  const filePath = path.join(process.cwd(), "data", "sg-carparks.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as PublicCarpark[];
}

export default function ChargersPage() {
  const carparks = loadPublicCarparks();
  return <ChargersDirectory carparks={carparks} />;
}
