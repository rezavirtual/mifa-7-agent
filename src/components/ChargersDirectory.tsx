"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Car,
  ExternalLink,
  Info,
  MapPin,
  Navigation,
  RotateCcw,
  Ruler,
  Search,
  X,
  Zap,
} from "lucide-react";
import type { PublicCarpark } from "@/lib/types";
import MmasLogo from "./MmasLogo";

type SortKey =
  | "name"
  | "region"
  | "parkingRate"
  | "heightLimit"
  | "evAvailability";

type SortDir = "asc" | "desc";

const EV_CHARGER_EXTERNAL_LINKS = [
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
    description:
      "Official Singapore EV charging standards & MyTransport.SG guide.",
    url: "https://onemotoring.lta.gov.sg/content/onemotoring/home/owning/electric-vehicle-charging.html",
  },
];

const CARPARK_EXTERNAL_LINKS = [
  {
    name: "LTA OneMotoring — Parking Rates",
    description: "Official Singapore mall & commercial carpark rate schedules.",
    url: "https://onemotoring.lta.gov.sg/content/onemotoring/home/owning/ongoing-car-costs/parking/parking_rates.1.html",
  },
  {
    name: "data.gov.sg — HDB Carpark Gantry Heights",
    description: "Official dataset of 2,000+ HDB carpark gantry height limits.",
    url: "https://data.gov.sg/datasets/d_23f946fa557947f93a8043bbef41dd09/view",
  },
  {
    name: "EVolt SG — 600+ Carparks & EV Comparison",
    description: "Compares SG mall/hospital parking rates and EV availability.",
    url: "https://evolt.sg/parking/",
  },
  {
    name: "Sgcarmart Carpark Rates Guide",
    description: "Searchable directory of Singapore mall, office & HDB rates.",
    url: "https://www.sgcarmart.com/carpark",
  },
  {
    name: "Motorist SG — Parking Rates",
    description: "Hourly, daily & evening parking rates across Singapore.",
    url: "https://www.motorist.sg/parking-rates",
  },
];

function parseRateValue(rate: string): number | null {
  if (rate === "Not Available") return null;
  if (/^free\b/i.test(rate)) return 0;
  const match = rate.match(/S\$(\d+(?:\.\d+)?)/i);
  return match ? Number(match[1]) : null;
}

function parseHeightValue(height: string): number | null {
  if (height === "Not Available") return null;
  if (/open-air/i.test(height)) return 99;
  const match = height.match(/(\d+(?:\.\d+)?)\s*m/i);
  return match ? Number(match[1]) : null;
}

interface ChargersDirectoryProps {
  carparks: PublicCarpark[];
}

export default function ChargersDirectory({
  carparks,
}: ChargersDirectoryProps) {
  // Global quick search
  const [globalQuery, setGlobalQuery] = useState("");

  // Per-column filters
  const [nameFilter, setNameFilter] = useState("");
  const [regionFilter, setRegionFilter] = useState("All");
  const [rateFilter, setRateFilter] = useState("");
  const [heightFilter, setHeightFilter] = useState("All");
  const [evFilter, setEvFilter] = useState("All");

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Click-only detail modal state (opens only when the Info icon is clicked)
  const [selectedCarpark, setSelectedCarpark] = useState<PublicCarpark | null>(
    null
  );

  useEffect(() => {
    if (!selectedCarpark) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedCarpark(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCarpark]);

  const regions = useMemo(
    () => ["All", ...Array.from(new Set(carparks.map((c) => c.region))).sort()],
    [carparks]
  );

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "heightLimit" ? "desc" : "asc");
    }
  }

  function resetAllFilters() {
    setGlobalQuery("");
    setNameFilter("");
    setRegionFilter("All");
    setRateFilter("");
    setHeightFilter("All");
    setEvFilter("All");
  }

  const hasActiveFilters = Boolean(
    globalQuery.trim() ||
      nameFilter.trim() ||
      regionFilter !== "All" ||
      rateFilter.trim() ||
      heightFilter !== "All" ||
      evFilter !== "All"
  );

  const filteredAndSorted = useMemo(() => {
    const gq = globalQuery.trim().toLowerCase();
    const nf = nameFilter.trim().toLowerCase();
    const rf = rateFilter.trim().toLowerCase();

    const list = carparks.filter((c) => {
      if (regionFilter !== "All" && c.region !== regionFilter) return false;

      if (heightFilter === "Published" && c.heightLimit === "Not Available") {
        return false;
      }
      if (heightFilter === "Not Available" && c.heightLimit !== "Not Available") {
        return false;
      }
      if (heightFilter === "2.0m+") {
        const hv = parseHeightValue(c.heightLimit);
        if (hv === null || hv < 2.0) return false;
      }

      if (evFilter === "Available" && !c.evAvailability.startsWith("Available")) {
        return false;
      }
      if (evFilter === "Not Available" && c.evAvailability !== "Not Available") {
        return false;
      }

      if (
        nf &&
        !`${c.name} ${c.address} ${c.notes}`.toLowerCase().includes(nf)
      ) {
        return false;
      }
      if (rf && !c.parkingRate.toLowerCase().includes(rf)) {
        return false;
      }
      if (gq) {
        const hay =
          `${c.name} ${c.address} ${c.region} ${c.parkingRate} ${c.heightLimit} ${c.evAvailability} ${c.notes}`.toLowerCase();
        if (!hay.includes(gq)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      if (sortKey === "parkingRate") {
        const va = parseRateValue(a.parkingRate);
        const vb = parseRateValue(b.parkingRate);
        if (va === null && vb === null) return a.name.localeCompare(b.name, "en");
        if (va === null) return 1;
        if (vb === null) return -1;
        return sortDir === "asc" ? va - vb : vb - va;
      }

      if (sortKey === "heightLimit") {
        const va = parseHeightValue(a.heightLimit);
        const vb = parseHeightValue(b.heightLimit);
        if (va === null && vb === null) return a.name.localeCompare(b.name, "en");
        if (va === null) return 1;
        if (vb === null) return -1;
        return sortDir === "asc" ? va - vb : vb - va;
      }

      const cmp = a[sortKey].localeCompare(b[sortKey], "en");
      return sortDir === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [
    carparks,
    globalQuery,
    nameFilter,
    regionFilter,
    rateFilter,
    heightFilter,
    evFilter,
    sortKey,
    sortDir,
  ]);

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-slate-900" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-slate-900" />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/70">
      {/* Clean Top Bar */}
      <nav
        aria-label="Carparks and chargers navigation"
        className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xs"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        {/* Friendly Header */}
        <header className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <Car className="h-3.5 w-3.5" />
            <span>MIFA 7: 1.76 m tall · MIFA 9: 1.84 m tall</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Singapore EV Chargers &amp; Public Carparks
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Use the official live EV charger maps below, or search, sort, and
            filter verified Singapore public carpark rates, height limits, and
            EV availability.
          </p>
        </header>

        {/* Live Public EV Chargers External Links */}
        <section
          aria-labelledby="live-maps-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-600" />
            <h2
              id="live-maps-heading"
              className="text-base font-semibold text-slate-900"
            >
              Public EV Chargers — Live Maps &amp; Networks
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            MIFA 7 &amp; MIFA 9 use Type 2 AC (up to 11 kW) and CCS2 DC (up to
            120 kW). Check real-time stall availability and tariffs on these
            official Singapore maps:
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {EV_CHARGER_EXTERNAL_LINKS.map((item) => (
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

        {/* Singapore Public Carparks Section */}
        <section aria-labelledby="carparks-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="carparks-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Singapore Public Carparks Directory
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Verified from LTA OneMotoring, official mall pages, and SG EV
                directories. Any unpublished detail is marked{" "}
                <span className="font-medium text-slate-700">Not Available</span>
                . Click the <span className="font-medium text-slate-700">info icon</span>{" "}
                for address &amp; source.
              </p>
            </div>
          </div>

          {/* HDB & URA Standard Reference Strip */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                HDB / URA Standard Rates:
              </span>{" "}
              S$0.60/30 min outside Central (cap S$12/day) · S$1.20/30 min in
              Central Mon–Sat 7am–5pm (cap S$20/day) · Night 10.30pm–7am cap S$5.
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                MIFA Height Reference:
              </span>{" "}
              MIFA 7 is 1.76 m tall (fits 1.8 m+ carparks) · MIFA 9 is 1.84 m
              tall (look for ≥ 1.9 m or 2.0 m clearance).
            </div>
          </div>

          {/* Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search carparks, rates, height, EV..."
                aria-label="Search all carpark columns"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>
                Showing{" "}
                <strong className="text-slate-900">
                  {filteredAndSorted.length}
                </strong>{" "}
                of {carparks.length} carparks
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset filters</span>
                </button>
              )}
            </div>
          </div>

          {/* Sortable & Filterable Carparks Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  {/* Sortable Header Row */}
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "name"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-4 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("name")}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900"
                      >
                        <span>Location</span>
                        <SortIcon col="name" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "region"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("region")}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900"
                      >
                        <span>Region</span>
                        <SortIcon col="region" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "parkingRate"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("parkingRate")}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900"
                      >
                        <span>Parking Rate</span>
                        <SortIcon col="parkingRate" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "heightLimit"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("heightLimit")}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900"
                      >
                        <span>Height Limit</span>
                        <SortIcon col="heightLimit" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortKey === "evAvailability"
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="px-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("evAvailability")}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900"
                      >
                        <span>EV Availability</span>
                        <SortIcon col="evAvailability" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-3 text-right">
                      Map
                    </th>
                  </tr>

                  {/* Per-Column Filter Row */}
                  <tr className="border-b border-slate-200 bg-white">
                    <td className="px-3 py-2">
                      <input
                        type="search"
                        value={nameFilter}
                        onChange={(e) => setNameFilter(e.target.value)}
                        placeholder="Filter location..."
                        aria-label="Filter by location"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={regionFilter}
                        onChange={(e) => setRegionFilter(e.target.value)}
                        aria-label="Filter by region"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                      >
                        {regions.map((r) => (
                          <option key={r} value={r}>
                            {r === "All" ? "All regions" : r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="search"
                        value={rateFilter}
                        onChange={(e) => setRateFilter(e.target.value)}
                        placeholder="Filter rate (e.g. Free, $1.40)..."
                        aria-label="Filter by parking rate"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={heightFilter}
                        onChange={(e) => setHeightFilter(e.target.value)}
                        aria-label="Filter by height limit"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                      >
                        <option value="All">All heights</option>
                        <option value="Published">Published only</option>
                        <option value="2.0m+">2.0 m+ / Open-air</option>
                        <option value="Not Available">Not Available</option>
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={evFilter}
                        onChange={(e) => setEvFilter(e.target.value)}
                        aria-label="Filter by EV availability"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                      >
                        <option value="All">All EV status</option>
                        <option value="Available">EV Available</option>
                        <option value="Not Available">Not Available</option>
                      </select>
                    </td>
                    <td className="px-2 py-2" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredAndSorted.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        No carparks match your filters.{" "}
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="font-medium text-slate-900 underline underline-offset-2"
                        >
                          Reset all filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredAndSorted.map((c) => {
                      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        `${c.name} ${c.address} carpark`
                      )}`;
                      const hasEv = c.evAvailability.startsWith("Available");
                      const hasHeight = c.heightLimit !== "Not Available";
                      const hasRate = c.parkingRate !== "Not Available";
                      return (
                        <tr
                          key={c.id}
                          className="align-middle transition-colors hover:bg-emerald-50/75"
                        >
                          <td className="px-4 py-3 max-w-[230px]">
                            <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                              <span>{c.name}</span>
                              <button
                                type="button"
                                onClick={() => setSelectedCarpark(c)}
                                aria-label={`View details for ${c.name}`}
                                title="Click for address, notes, and source"
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-emerald-100 hover:text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                              >
                                <Info className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {c.region}
                            </span>
                          </td>
                          <td className="px-3 py-3 max-w-[280px]">
                            {hasRate ? (
                              <span className="text-slate-700">
                                {c.parkingRate}
                              </span>
                            ) : (
                              <span className="italic text-slate-400">
                                Not Available
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {hasHeight ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                                <Ruler className="h-3 w-3" />
                                {c.heightLimit}
                              </span>
                            ) : (
                              <span className="italic text-slate-400">
                                Not Available
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 max-w-[230px]">
                            {hasEv ? (
                              <span className="inline-flex items-start gap-1 text-emerald-700 font-medium">
                                <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{c.evAvailability}</span>
                              </span>
                            ) : (
                              <span className="italic text-slate-400">
                                Not Available
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                            >
                              <Navigation className="h-3 w-3" />
                              <span>Maps</span>
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* External Singapore Carpark Directories */}
        <section
          aria-labelledby="carpark-links-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2
            id="carpark-links-heading"
            className="text-base font-semibold text-slate-900"
          >
            Official &amp; Islandwide Singapore Carpark Directories
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            No single official site lists all rates, height limits, and EV
            chargers together. Use these sources for HDB gantry heights or full
            islandwide coverage:
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {CARPARK_EXTERNAL_LINKS.map((item) => (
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
        <div className="mx-auto max-w-6xl px-4">
          Maxus MIFA Assistant SG (MMAS) · Carpark rates and gantry heights can
          change without notice — always check on-site entrance signs.
        </div>
      </footer>

      {/* Click-Only Carpark Details Modal */}
      {selectedCarpark && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="carpark-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedCarpark(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <span className="inline-block rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {selectedCarpark.region}
                </span>
                <h3
                  id="carpark-detail-title"
                  className="mt-1.5 text-base font-semibold text-slate-900"
                >
                  {selectedCarpark.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCarpark(null)}
                aria-label="Close carpark details"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs">
              <div className="flex items-start gap-2 text-slate-700">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{selectedCarpark.address}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Height Limit
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {selectedCarpark.heightLimit}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    EV Availability
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {selectedCarpark.evAvailability}
                  </p>
                </div>
                <div className="col-span-2 pt-1 border-t border-slate-200/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Parking Rate
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {selectedCarpark.parkingRate}
                  </p>
                </div>
              </div>

              {selectedCarpark.notes && (
                <div className="rounded-xl bg-emerald-50/80 px-3.5 py-2.5 text-emerald-900">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    Notes
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {selectedCarpark.notes}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <a
                  href={selectedCarpark.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                >
                  <span>Verify source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${selectedCarpark.name} ${selectedCarpark.address} carpark`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Open in Google Maps</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
