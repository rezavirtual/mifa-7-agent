"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  Smartphone,
  Zap,
} from "lucide-react";
import MmasLogo from "./MmasLogo";

export interface PublicCharger {
  id: string;
  name: string;
  address: string;
  region: "Central" | "East" | "West" | "North" | "Northeast";
  operator: string;
  speedType: "DC Fast" | "AC Standard";
  powerKw: string;
  connectors: string[];
  appName: string;
  typicalRate: string;
  mifaNote: string;
}

const REGIONS = ["All", "Central", "East", "West", "North", "Northeast"] as const;
const SPEEDS = ["All", "DC Fast", "AC Standard"] as const;

const LIVE_MAP_LINKS = [
  {
    name: "BlockIndex SG (LTA 925+ Public Chargers Map)",
    description: "Interactive islandwide map built from LTA DataMall open data.",
    url: "https://www.blockindex.sg/ev-chargers",
  },
  {
    name: "SP Mobility Charger Locations",
    description: "4,600+ points across HDB carparks, malls & commercial hubs.",
    url: "https://www.spgroup.com.sg/sustainable-energy-solutions/electric-vehicle-solutions/charger-locations",
  },
  {
    name: "Charge+ Singapore Directory",
    description: "4,000+ HDB estate, condo & heartland mall chargers.",
    url: "https://www.chargeplus.com/services-3",
  },
  {
    name: "Shell Recharge Singapore",
    description: "Shell petrol stations, Suntec City & major mall hubs.",
    url: "https://www.shell.com.sg/shell-recharge-for-ev.html",
  },
  {
    name: "LTA OneMotoring — EV Charging Info",
    description: "Official Singapore EV charging standards & MyTransport.SG guide.",
    url: "https://onemotoring.lta.gov.sg/content/onemotoring/home/owning/electric-vehicle-charging.html",
  },
];

interface ChargersDirectoryProps {
  chargers: PublicCharger[];
}

export default function ChargersDirectory({
  chargers,
}: ChargersDirectoryProps) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<(typeof REGIONS)[number]>("All");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>("All");
  const [operator, setOperator] = useState<string>("All");

  const operators = useMemo(() => {
    const unique = Array.from(new Set(chargers.map((c) => c.operator)));
    return ["All", ...unique];
  }, [chargers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chargers.filter((c) => {
      if (region !== "All" && c.region !== region) return false;
      if (speed !== "All" && c.speedType !== speed) return false;
      if (operator !== "All" && c.operator !== operator) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.operator.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.mifaNote.toLowerCase().includes(q)
      );
    });
  }, [chargers, query, region, speed, operator]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/70">
      {/* Clean Top Bar */}
      <nav
        aria-label="Chargers navigation"
        className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xs"
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to MMAS Assistant</span>
          </Link>
          <MmasLogo />
        </div>
      </nav>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-6">
        {/* Friendly Header */}
        <header className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <Zap className="h-3.5 w-3.5" />
            <span>Type 2 AC (up to 11 kW) · CCS2 DC (up to 120 kW)</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Singapore Public EV Chargers
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Simple guide to popular public charging hubs across Singapore for
            Maxus MIFA 7 &amp; MIFA 9 drivers.
          </p>
        </header>

        {/* Quick MIFA Tip Strip */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">MIFA 7 tip:</span>{" "}
            Front charging port · 1.76 m tall (fits standard 1.8 m SG carparks
            comfortably).
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">MIFA 9 tip:</span>{" "}
            Rear-side charging port · 1.84 m tall (check ≥1.9 m height signs in
            older carparks).
          </div>
        </div>

        {/* Simple Search & Filter Card */}
        <section
          aria-label="Filter EV chargers"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5 sm:p-5"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search mall, estate, road, or operator (e.g., Tampines, Suntec, Charge+)..."
              aria-label="Search public EV chargers"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Region:
            </span>
            {REGIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  region === r
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">
                Speed:
              </span>
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    speed === s
                      ? "bg-emerald-700 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="operator-select"
                className="text-[11px] font-medium text-slate-500"
              >
                Operator:
              </label>
              <select
                id="operator-select"
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
              >
                {operators.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Results Count */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            Showing <strong className="text-slate-800">{filtered.length}</strong>{" "}
            of {chargers.length} featured public hubs
          </span>
          {(query || region !== "All" || speed !== "All" || operator !== "All") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setRegion("All");
                setSpeed("All");
                setOperator("All");
              }}
              className="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Charger Cards Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No charging hubs match your filters. Try clearing a filter or check
            the full islandwide maps below.
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {filtered.map((c) => {
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${c.name} ${c.address} EV charger`
              )}`;
              return (
                <article
                  key={c.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          c.speedType === "DC Fast"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        <Zap className="h-3 w-3" />
                        {c.speedType}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {c.region}
                      </span>
                    </div>

                    <h2 className="mt-2.5 text-base font-semibold text-slate-900">
                      {c.name}
                    </h2>
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{c.address}</span>
                    </p>

                    <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Operator</dt>
                        <dd className="font-medium text-slate-900">
                          {c.operator}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Power</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {c.powerKw}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Connectors</dt>
                        <dd className="text-slate-700 text-right">
                          {c.connectors.join(" · ")}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">App &amp; Rate</dt>
                        <dd className="text-slate-700 text-right">
                          <span className="inline-flex items-center gap-1">
                            <Smartphone className="h-3 w-3 text-slate-400" />
                            {c.appName}
                          </span>{" "}
                          ({c.typicalRate})
                        </dd>
                      </div>
                    </dl>

                    <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                      {c.mifaNote}
                    </p>
                  </div>

                  <div className="mt-3.5 pt-2">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Open in Google Maps</span>
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Live Islandwide Availability Maps */}
        <section
          aria-labelledby="live-maps-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2
            id="live-maps-heading"
            className="text-base font-semibold text-slate-900"
          >
            Check Live Availability Across All 900+ Singapore Locations
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            For real-time charger availability, live tariffs, and HDB estate
            stalls, use these official Singapore networks and LTA-backed maps:
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {LIVE_MAP_LINKS.map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3 transition hover:border-slate-300 hover:bg-white"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {item.description}
                  </p>
                </div>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-700" />
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white py-5 text-center text-[11px] text-slate-500">
        <div className="mx-auto max-w-3xl px-4">
          Maxus MIFA Assistant SG (MMAS) · Charging rates, stall availability,
          and carpark heights may change — always verify in the operator&apos;s
          app before heading over.
        </div>
      </footer>
    </div>
  );
}
