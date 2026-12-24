"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  X,
  Zap,
} from "lucide-react";
import type { PublicCharger } from "@/lib/types";
import MmasLogo from "./MmasLogo";

type SortKey =
  | "name"
  | "region"
  | "operator"
  | "speedType"
  | "powerKw"
  | "connectors"
  | "appName";

type SortDir = "asc" | "desc";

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
    description:
      "Official Singapore EV charging standards & MyTransport.SG guide.",
    url: "https://onemotoring.lta.gov.sg/content/onemotoring/home/owning/electric-vehicle-charging.html",
  },
];

function parseMaxKw(powerKw: string): number {
  const nums = powerKw.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return 0;
  return Math.max(...nums.map(Number));
}

function formatSgtDateTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-SG", {
        timeZone: "Asia/Singapore",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso)) + " SGT"
    );
  } catch {
    return "24 Dec 2026 SGT";
  }
}

interface ChargersDirectoryProps {
  chargers: PublicCharger[];
  lastRefreshedAt: string;
}

export default function ChargersDirectory({
  chargers,
  lastRefreshedAt,
}: ChargersDirectoryProps) {
  // Global quick search
  const [globalQuery, setGlobalQuery] = useState("");

  // Per-column filters
  const [nameFilter, setNameFilter] = useState("");
  const [regionFilter, setRegionFilter] = useState("All");
  const [operatorFilter, setOperatorFilter] = useState("All");
  const [speedFilter, setSpeedFilter] = useState("All");
  const [powerFilter, setPowerFilter] = useState("");
  const [connectorFilter, setConnectorFilter] = useState("All");
  const [appFilter, setAppFilter] = useState("");

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Click-only detail modal state (opens only when the Info icon is clicked)
  const [selectedCharger, setSelectedCharger] = useState<PublicCharger | null>(
    null
  );

  useEffect(() => {
    if (!selectedCharger) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedCharger(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCharger]);

  const regions = useMemo(
    () => ["All", ...Array.from(new Set(chargers.map((c) => c.region))).sort()],
    [chargers]
  );

  const operators = useMemo(
    () => [
      "All",
      ...Array.from(new Set(chargers.map((c) => c.operator))).sort(),
    ],
    [chargers]
  );

  const connectorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of chargers) {
      for (const conn of c.connectors) set.add(conn);
    }
    return ["All", ...Array.from(set).sort()];
  }, [chargers]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "powerKw" ? "desc" : "asc");
    }
  }

  function resetAllFilters() {
    setGlobalQuery("");
    setNameFilter("");
    setRegionFilter("All");
    setOperatorFilter("All");
    setSpeedFilter("All");
    setPowerFilter("");
    setConnectorFilter("All");
    setAppFilter("");
  }

  const hasActiveFilters = Boolean(
    globalQuery.trim() ||
      nameFilter.trim() ||
      regionFilter !== "All" ||
      operatorFilter !== "All" ||
      speedFilter !== "All" ||
      powerFilter.trim() ||
      connectorFilter !== "All" ||
      appFilter.trim()
  );

  const filteredAndSorted = useMemo(() => {
    const gq = globalQuery.trim().toLowerCase();
    const nf = nameFilter.trim().toLowerCase();
    const pf = powerFilter.trim().toLowerCase();
    const af = appFilter.trim().toLowerCase();

    const list = chargers.filter((c) => {
      if (regionFilter !== "All" && c.region !== regionFilter) return false;
      if (operatorFilter !== "All" && c.operator !== operatorFilter)
        return false;
      if (speedFilter !== "All" && c.speedType !== speedFilter) return false;
      if (
        connectorFilter !== "All" &&
        !c.connectors.includes(connectorFilter)
      ) {
        return false;
      }
      if (
        nf &&
        !`${c.name} ${c.address} ${c.mifaNote}`.toLowerCase().includes(nf)
      ) {
        return false;
      }
      if (pf && !c.powerKw.toLowerCase().includes(pf)) return false;
      if (af && !`${c.appName} ${c.typicalRate}`.toLowerCase().includes(af)) {
        return false;
      }
      if (gq) {
        const hay =
          `${c.name} ${c.address} ${c.region} ${c.operator} ${c.speedType} ${c.powerKw} ${c.connectors.join(" ")} ${c.appName} ${c.typicalRate} ${c.mifaNote}`.toLowerCase();
        if (!hay.includes(gq)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "powerKw") {
        cmp = parseMaxKw(a.powerKw) - parseMaxKw(b.powerKw);
      } else if (sortKey === "connectors") {
        cmp = a.connectors
          .join(", ")
          .localeCompare(b.connectors.join(", "), "en");
      } else if (sortKey === "appName") {
        cmp = `${a.appName} ${a.typicalRate}`.localeCompare(
          `${b.appName} ${b.typicalRate}`,
          "en"
        );
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey], "en");
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [
    chargers,
    globalQuery,
    nameFilter,
    regionFilter,
    operatorFilter,
    speedFilter,
    powerFilter,
    connectorFilter,
    appFilter,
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
        aria-label="Chargers navigation"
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
            <Zap className="h-3.5 w-3.5" />
            <span>Type 2 AC (up to 11 kW) · CCS2 DC (up to 120 kW)</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Singapore Public EV Chargers
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Click any column header to sort, filter inside any column, or click
            the <span className="font-medium text-slate-800">info icon</span>{" "}
            for address &amp; MIFA tips.
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Checked &amp; refreshed daily (10:00 AM SGT) · Last refreshed:{" "}
              <strong className="font-medium text-slate-700">
                {formatSgtDateTime(lastRefreshedAt)}
              </strong>
            </span>
          </p>
        </header>

        {/* Quick MIFA Tip Strip */}
        <div className="mx-auto grid max-w-3xl gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">MIFA 7:</span> Front
            charging port · 1.76 m tall (fits 1.8 m SG carparks).
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">MIFA 9:</span>{" "}
            Rear-side port · 1.84 m tall (check ≥1.9 m clearance).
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
              placeholder="Quick search all columns..."
              aria-label="Quick search all charger columns"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>
              Showing{" "}
              <strong className="text-slate-900">
                {filteredAndSorted.length}
              </strong>{" "}
              of {chargers.length} hubs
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

        {/* Sortable & Filterable Table */}
        <section
          aria-label="Singapore Public EV Chargers table"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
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
                      sortKey === "operator"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort("operator")}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900"
                    >
                      <span>Operator</span>
                      <SortIcon col="operator" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      sortKey === "speedType"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort("speedType")}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900"
                    >
                      <span>Speed</span>
                      <SortIcon col="speedType" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      sortKey === "powerKw"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort("powerKw")}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900"
                    >
                      <span>Power</span>
                      <SortIcon col="powerKw" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      sortKey === "connectors"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort("connectors")}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900"
                    >
                      <span>Connectors</span>
                      <SortIcon col="connectors" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      sortKey === "appName"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-3 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort("appName")}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900"
                    >
                      <span>App &amp; Rate</span>
                      <SortIcon col="appName" />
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
                    <select
                      value={operatorFilter}
                      onChange={(e) => setOperatorFilter(e.target.value)}
                      aria-label="Filter by operator"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                    >
                      {operators.map((op) => (
                        <option key={op} value={op}>
                          {op === "All" ? "All operators" : op}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <select
                      value={speedFilter}
                      onChange={(e) => setSpeedFilter(e.target.value)}
                      aria-label="Filter by speed"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                    >
                      <option value="All">All speeds</option>
                      <option value="DC Fast">DC Fast</option>
                      <option value="AC Standard">AC Standard</option>
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="search"
                      value={powerFilter}
                      onChange={(e) => setPowerFilter(e.target.value)}
                      placeholder="e.g. 120 kW"
                      aria-label="Filter by power"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <select
                      value={connectorFilter}
                      onChange={(e) => setConnectorFilter(e.target.value)}
                      aria-label="Filter by connector"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
                    >
                      {connectorOptions.map((conn) => (
                        <option key={conn} value={conn}>
                          {conn === "All" ? "All plugs" : conn}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="search"
                      value={appFilter}
                      onChange={(e) => setAppFilter(e.target.value)}
                      placeholder="Filter app/rate..."
                      aria-label="Filter by app or rate"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-2" />
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredAndSorted.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No EV chargers match your column filters.{" "}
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
                      `${c.name} ${c.address} EV charger`
                    )}`;
                    return (
                      <tr
                        key={c.id}
                        className="align-middle transition-colors hover:bg-emerald-50/75"
                      >
                        <td className="px-4 py-3 max-w-[260px]">
                          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <span>{c.name}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedCharger(c)}
                              aria-label={`View details for ${c.name}`}
                              title="Click for address and MIFA tips"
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
                        <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-800">
                          {c.operator}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              c.speedType === "DC Fast"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <Zap className="h-3 w-3" />
                            {c.speedType}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                          {c.powerKw}
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          <div className="flex flex-wrap gap-1">
                            {c.connectors.map((conn) => (
                              <span
                                key={conn}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
                              >
                                {conn}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          <p className="font-medium text-slate-900">
                            {c.appName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {c.typicalRate}
                          </p>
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
        </section>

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
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
        <div className="mx-auto max-w-6xl px-4">
          Maxus MIFA Assistant SG (MMAS) · Auto-refreshed daily · Last
          refreshed: {formatSgtDateTime(lastRefreshedAt)} · Always verify live
          stall availability in the operator&apos;s app.
        </div>
      </footer>

      {/* Click-Only Location Details Modal */}
      {selectedCharger && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="charger-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedCharger(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      selectedCharger.speedType === "DC Fast"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-200/70 text-slate-700"
                    }`}
                  >
                    <Zap className="h-3 w-3" />
                    {selectedCharger.speedType}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {selectedCharger.region} · {selectedCharger.operator}
                  </span>
                </div>
                <h3
                  id="charger-detail-title"
                  className="mt-1.5 text-base font-semibold text-slate-900"
                >
                  {selectedCharger.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCharger(null)}
                aria-label="Close location details"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs">
              <div className="flex items-start gap-2 text-slate-700">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{selectedCharger.address}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Power
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {selectedCharger.powerKw}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    App &amp; Rate
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {selectedCharger.appName} ({selectedCharger.typicalRate})
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-3 leading-relaxed text-slate-700">
                <span className="font-semibold text-emerald-900">
                  MIFA Owner Tip:{" "}
                </span>
                {selectedCharger.mifaNote}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${selectedCharger.name} ${selectedCharger.address} EV charger`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Open in Google Maps</span>
              </a>
              <button
                type="button"
                onClick={() => setSelectedCharger(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
