"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HelpCircle,
  Loader2,
  MessageSquare,
  Newspaper,
  Play,
  Search,
  Send,
  ShieldCheck,
  X,
  Youtube,
  Zap,
} from "lucide-react";
import type {
  AnswerResult,
  FaqPayload,
  LatestUpdatesPayload,
  VehicleModel,
  VideoGuide,
} from "@/lib/types";
import MmasLogo from "./MmasLogo";

const APP_VERSION = "v1.3.4";
const LAST_UPDATED_FALLBACK = "2026-12-24T00:00:00.000Z";

type ResourceTab = "faq" | "videos" | "updates" | null;

const EXAMPLE_QUESTIONS: Array<{ label: string; text: string; model: VehicleModel }> = [
  {
    label: "Slow charging time",
    text: "How long does slow charging take?",
    model: "mifa7",
  },
  {
    label: "MIFA 7 NCM vs LFP battery",
    text: "Is the Mifa 7 battery NCM or LFP?",
    model: "mifa7",
  },
  {
    label: "MIFA 9 height & SG specs",
    text: "What are the MIFA 9 specs and height for Singapore carparks?",
    model: "mifa9",
  },
  {
    label: "SG servicing costs",
    text: "What are the servicing intervals and published costs for MIFA 7 and MIFA 9 in Singapore?",
    model: "both",
  },
];

interface ManualPageDetail {
  page: number;
  pdfPage: number;
  chapter: string;
  section: string;
  text: string;
}

interface TelegramSectionDetail {
  id: string;
  chapter: string;
  section: string;
  text: string;
  source: string;
  compiled: string;
}

interface MifaAssistantProps {
  initialFaqPayload: FaqPayload;
  initialUpdates: LatestUpdatesPayload;
  videoGuides: VideoGuide[];
  manualPages: number;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-SG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "23 Dec 2026";
  }
}

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function MifaAssistant({
  initialFaqPayload,
  initialUpdates,
  videoGuides,
  manualPages,
}: MifaAssistantProps) {
  const [selectedModel, setSelectedModel] = useState<VehicleModel>("both");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);

  // Single unified collapsible resource drawer (all hidden by default)
  const [activeTab, setActiveTab] = useState<ResourceTab>(null);

  // FAQ filter state
  const [faqPayload] = useState<FaqPayload>(initialFaqPayload);
  const [faqQuery, setFaqQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [openRank, setOpenRank] = useState<number | null>(null);

  // Video filter state
  const [videoModelFilter, setVideoModelFilter] =
    useState<VehicleModel>("both");

  // Manual reference modal state
  const [activeRef, setActiveRef] = useState<{
    page: number;
    section: string;
  } | null>(null);
  const [refLoading, setRefLoading] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);
  const [refCache, setRefCache] = useState<Record<number, ManualPageDetail>>(
    {}
  );

  // Telegram reference modal state
  const [activeTgRef, setActiveTgRef] = useState<{
    id: string;
    section: string;
  } | null>(null);
  const [tgRefLoading, setTgRefLoading] = useState(false);
  const [tgRefError, setTgRefError] = useState<string | null>(null);
  const [tgRefCache, setTgRefCache] = useState<
    Record<string, TelegramSectionDetail>
  >({});

  useEffect(() => {
    if (!activeRef && !activeTgRef) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveRef(null);
        setActiveTgRef(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeRef, activeTgRef]);

  async function openManualReference(page: number, section: string) {
    setActiveTgRef(null);
    setActiveRef({ page, section });
    setRefError(null);

    if (refCache[page]) {
      setRefLoading(false);
      return;
    }

    setRefLoading(true);
    try {
      const res = await fetch(`/api/manual-page?page=${page}`);
      const data = await res.json();
      if (!res.ok) {
        setRefError(data?.error || "Could not load this manual page.");
        return;
      }
      setRefCache((prev) => ({ ...prev, [page]: data as ManualPageDetail }));
    } catch {
      setRefError("Network error while loading manual page content.");
    } finally {
      setRefLoading(false);
    }
  }

  async function openTelegramReference(id: string, section: string) {
    setActiveRef(null);
    setActiveTgRef({ id, section });
    setTgRefError(null);

    if (tgRefCache[id]) {
      setTgRefLoading(false);
      return;
    }

    setTgRefLoading(true);
    try {
      const res = await fetch(
        `/api/telegram-section?id=${encodeURIComponent(id)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setTgRefError(
          data?.error || "Could not load this Telegram discussion excerpt."
        );
        return;
      }
      setTgRefCache((prev) => ({
        ...prev,
        [id]: data as TelegramSectionDetail,
      }));
    } catch {
      setTgRefError(
        "Network error while loading Telegram discussion content."
      );
    } finally {
      setTgRefLoading(false);
    }
  }

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(faqPayload.faqs.map((item) => item.category))
    );
    return ["All", ...unique];
  }, [faqPayload.faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return faqPayload.faqs.filter((item) => {
      const catMatch =
        selectedCategory === "All" || item.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [faqPayload.faqs, faqQuery, selectedCategory]);

  const filteredVideos = useMemo(() => {
    if (videoModelFilter === "both") return videoGuides;
    return videoGuides.filter((v) => v.model === videoModelFilter);
  }, [videoGuides, videoModelFilter]);

  const lastUpdatedIso = useMemo(() => {
    const candidates = [
      initialUpdates.lastUpdatedAt,
      faqPayload.lastUpdatedAt,
      LAST_UPDATED_FALLBACK,
    ].filter(Boolean);
    const validDates = candidates
      .map((d) => new Date(d).getTime())
      .filter((t) => !Number.isNaN(t));
    if (validDates.length === 0) return LAST_UPDATED_FALLBACK;
    return new Date(Math.max(...validDates)).toISOString();
  }, [initialUpdates.lastUpdatedAt, faqPayload.lastUpdatedAt]);

  async function submitQuestion(textToAsk: string, modelOverride?: VehicleModel) {
    const trimmed = textToAsk.trim();
    if (trimmed.length < 3 || loading) return;

    const modelToUse = modelOverride ?? selectedModel;
    if (modelOverride) setSelectedModel(modelOverride);
    setQuestion(trimmed);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, model: modelToUse }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Something went wrong. Please try again.");
        setResult(null);
        return;
      }

      setResult(data as AnswerResult);
    } catch {
      setError("Network error while contacting the assistant. Please retry.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  function toggleTab(tab: Exclude<ResourceTab, null>) {
    setActiveTab((prev) => (prev === tab ? null : tab));
  }

  const activePageDetail = activeRef ? refCache[activeRef.page] : null;
  const activeTgDetail = activeTgRef ? tgRefCache[activeTgRef.id] : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/70">
      {/* Minimal Top Utility Bar with MMAS Logo in Top-Right Corner */}
      <nav
        aria-label="Official documents and branding"
        className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xs"
      >
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5 text-xs text-slate-600 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href="/mifa-7-owner-manual.pdf"
              download="Maxus-Mifa-7-Owner-Manual.pdf"
              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 hover:underline underline-offset-2"
            >
              <Download className="h-3.5 w-3.5" />
              <span>MIFA 7 Manual ({manualPages}p)</span>
            </a>
            <a
              href="https://cms-assets.cyclecarriage.com/media/260315/fnantb/mifa-9-facelift-brochure-and-spec-sheet-low-res.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 hover:underline underline-offset-2"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>MIFA 9 Brochure</span>
            </a>
            <a
              href="/chargers"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 hover:underline underline-offset-2"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>EV Chargers &amp; Carparks</span>
            </a>
          </div>
          <MmasLogo />
        </div>
      </nav>

      {/* Focused Hero & Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        {/* Clean Centered Header */}
        <header className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Maxus MIFA Assistant SG (MMAS)
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Independent personal guide for Singapore owners. Answers come from
            official manuals &amp; published specs first, then the SG Owners
            Telegram Knowledge Base and verified Singapore sources.
          </p>
          <p className="mt-2.5 text-xs text-slate-500">
            Please read the{" "}
            <a
              href="#full-disclaimer"
              className="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900"
            >
              full disclaimer at the bottom of this page
            </a>{" "}
            before use.
          </p>
        </header>

        {/* Primary Search / Ask Card */}
        <section aria-label="Ask a question" className="mt-7">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
          >
            {/* Model Toggle */}
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="mifa-question"
                className="text-xs font-medium text-slate-500"
              >
                Vehicle model
              </label>
              <div
                role="group"
                aria-label="Select Maxus model"
                className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs"
              >
                {(
                  [
                    { id: "both", label: "All" },
                    { id: "mifa7", label: "MIFA 7" },
                    { id: "mifa9", label: "MIFA 9" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedModel(opt.id)}
                    className={`rounded-md px-3 py-1 font-medium transition ${
                      selectedModel === opt.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Input + Submit */}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                id="mifa-question"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  selectedModel === "mifa9"
                    ? "Ask anything about Maxus MIFA 9..."
                    : "Ask anything about Maxus MIFA 7 or MIFA 9..."
                }
                maxLength={500}
                disabled={loading}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={loading || question.trim().length < 3}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Ask</span>
                  </>
                )}
              </button>
            </div>

            {/* Compact Quick Suggestions */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {EXAMPLE_QUESTIONS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  disabled={loading}
                  onClick={() => submitQuestion(sample.text, sample.model)}
                  className="rounded-full bg-slate-100/80 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </form>

          {/* Loading State */}
          {loading && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-xs">
              <Loader2 className="h-4 w-4 animate-spin text-slate-900 shrink-0" />
              <span>
                Checking official manuals, Telegram Knowledge Base &amp;
                verified Singapore sources...
              </span>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p>{error}</p>
            </div>
          )}

          {/* Clean Readable Answer Card */}
          {result && !loading && (
            <article className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {/* Source Strip */}
              {result.sourceType === "manual" ? (
                <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50/70 px-5 py-2.5 text-xs font-medium text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Official Source · Owner&apos;s Manual / Published SG Specs
                  </span>
                </div>
              ) : result.sourceType === "telegram" ? (
                <div className="border-b border-sky-100 bg-sky-50/70 px-5 py-3 text-xs text-sky-950">
                  <div className="flex items-center gap-2 font-semibold text-sky-900">
                    <MessageSquare className="h-4 w-4 shrink-0 text-sky-600" />
                    <span>
                      Not in Official Manual · SG Telegram Owner Discussion
                    </span>
                  </div>
                  <p className="mt-1 text-sky-800">
                    Community owner reports — please verify with an authorised
                    service centre.
                  </p>
                </div>
              ) : (
                <div className="border-b border-amber-100 bg-amber-50/70 px-5 py-3 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-semibold text-amber-900">
                    <Globe className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Not in Official Manual or Telegram KB · Verified Web
                      Sources
                    </span>
                  </div>
                  <p className="mt-1 text-amber-800">
                    Retrieved from verified Singapore &amp; public automotive
                    sources — confirm with an authorised service centre.
                  </p>
                </div>
              )}

              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {result.question}
                  </h2>
                  {result.model && result.model !== "both" && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                      {result.model === "mifa9" ? "MIFA 9" : "MIFA 7"}
                    </span>
                  )}
                </div>

                <div className="mt-3.5 whitespace-pre-line text-[15px] leading-7 text-slate-700">
                  {renderFormattedText(result.answer)}
                </div>

                {/* References Section */}
                {(result.citations.length > 0 ||
                  (result.officialCitations &&
                    result.officialCitations.length > 0) ||
                  (result.telegramCitations &&
                    result.telegramCitations.length > 0) ||
                  result.sources.length > 0) && (
                  <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Sources &amp; References
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {result.citations.map((c) => (
                        <button
                          key={`${c.page}-${c.section}`}
                          type="button"
                          onClick={() => openManualReference(c.page, c.section)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/50 px-2.5 py-1.5 text-xs text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span className="font-semibold">Page {c.page}</span>
                          <span className="max-w-[200px] truncate text-slate-500">
                            · {c.section}
                          </span>
                        </button>
                      ))}

                      {result.officialCitations?.map((c) => (
                        <a
                          key={c.id}
                          href={c.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/50 px-2.5 py-1.5 text-xs font-medium text-emerald-900 transition hover:border-emerald-400 hover:bg-emerald-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span>{c.sourceName}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}

                      {result.telegramCitations?.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => openTelegramReference(c.id, c.section)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/60 px-2.5 py-1.5 text-xs text-slate-800 transition hover:border-sky-400 hover:bg-sky-50"
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                          <span className="max-w-[260px] truncate">
                            {c.section}
                          </span>
                        </button>
                      ))}
                    </div>

                    {result.sources.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {result.sources.map((src) => (
                          <li key={src.url}>
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span>{src.title}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Inline Related YouTube Video Guides */}
                {result.videos && result.videos.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <Youtube className="h-3.5 w-3.5 text-red-600" />
                      <span>Related Video Guides</span>
                    </p>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      {result.videos.map((v) => (
                        <a
                          key={v.id}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 transition hover:border-slate-300 hover:bg-white"
                        >
                          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                            <img
                              src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
                              alt={v.title}
                              className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100"
                              loading="lazy"
                            />
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600/90 text-white">
                                <Play className="h-3 w-3 fill-current ml-0.5" />
                              </span>
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-semibold uppercase text-slate-500">
                              {v.model === "mifa9" ? "MIFA 9" : "MIFA 7"} ·{" "}
                              {v.channel}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-900 group-hover:text-blue-700">
                              {v.title}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          )}
        </section>

        {/* Single Clean Resource Bar (All Collapsed by Default) */}
        <section aria-label="Browse resources" className="mt-8">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "faq",
                  label: "Top 20 FAQs",
                  icon: HelpCircle,
                  accent: "text-slate-700",
                },
                {
                  id: "videos",
                  label: `Video Guides (${videoGuides.length})`,
                  icon: Youtube,
                  accent: "text-red-600",
                },
                {
                  id: "updates",
                  label: "SG Updates",
                  icon: Newspaper,
                  accent: "text-emerald-700",
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isOpen = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleTab(item.id)}
                  aria-expanded={isOpen}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition sm:text-sm ${
                    isOpen
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isOpen ? "text-white" : item.accent
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-white/80" : "text-slate-400"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Active Resource Drawer */}
          {activeTab === "faq" && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    Updated weekly from top owner questions ·{" "}
                    {formatDate(faqPayload.lastUpdatedAt)}
                  </p>
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={faqQuery}
                      onChange={(e) => setFaqQuery(e.target.value)}
                      placeholder="Filter FAQs..."
                      aria-label="Filter Top 20 FAQs"
                      className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        selectedCategory === cat
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {filteredFaqs.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No matching FAQs. Ask your question above.
                  </p>
                ) : (
                  filteredFaqs.map((item) => {
                    const isOpen = openRank === item.rank;
                    return (
                      <div key={item.rank}>
                        <button
                          type="button"
                          onClick={() => setOpenRank(isOpen ? null : item.rank)}
                          aria-expanded={isOpen}
                          className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50/80 sm:px-5"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-[11px] font-semibold text-slate-500">
                              {item.rank}
                            </span>
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                {item.question}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {item.category} ·{" "}
                                {item.sourceType === "manual"
                                  ? `Manual${
                                      item.citations[0]
                                        ? ` p. ${item.citations[0].page}`
                                        : ""
                                    }`
                                  : item.sourceType === "telegram"
                                  ? "Telegram Discussion"
                                  : "Verified Web Source"}
                              </p>
                            </div>
                          </div>
                          <ChevronDown
                            className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 pl-12 text-sm leading-relaxed text-slate-700">
                            <p className="whitespace-pre-line">{item.answer}</p>
                            {item.citations.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {item.citations.map((c) => (
                                  <button
                                    key={`${item.rank}-${c.page}`}
                                    type="button"
                                    onClick={() =>
                                      openManualReference(c.page, c.section)
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50"
                                  >
                                    <FileText className="h-3 w-3 text-emerald-700" />
                                    <span className="font-medium">
                                      Page {c.page}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === "videos" && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Verified Singapore reviews, walkthroughs &amp; charging guides
                </p>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "both", label: `All (${videoGuides.length})` },
                      {
                        id: "mifa7",
                        label: `MIFA 7 (${
                          videoGuides.filter((v) => v.model === "mifa7").length
                        })`,
                      },
                      {
                        id: "mifa9",
                        label: `MIFA 9 (${
                          videoGuides.filter((v) => v.model === "mifa9").length
                        })`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setVideoModelFilter(tab.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        videoModelFilter === tab.id
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {filteredVideos.map((v) => (
                  <a
                    key={v.id}
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-xs"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                      <img
                        src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
                        alt={v.title}
                        className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100"
                        loading="lazy"
                      />
                      <span className="absolute left-2 top-2 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                        {v.model === "mifa9" ? "MIFA 9" : "MIFA 7"}
                      </span>
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600/90 text-white shadow">
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        </span>
                      </span>
                    </div>
                    <div className="p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">
                          {v.channel}
                        </span>
                        <span>{v.published}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                        {v.title}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {activeTab === "updates" && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500">
                Auto-refreshed daily from verified Singapore automotive &amp;
                public sources · Last synced{" "}
                {formatDate(initialUpdates.lastUpdatedAt)}
              </div>
              <div className="divide-y divide-slate-200">
                {initialUpdates.items.map((u) => (
                  <div key={u.id} className="px-5 py-4">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold uppercase text-slate-700">
                        {u.model === "mifa9"
                          ? "MIFA 9"
                          : u.model === "mifa7"
                          ? "MIFA 7"
                          : "MIFA 7 & 9"}
                      </span>
                      <span>{u.date}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                      {u.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {u.summary}
                    </p>
                    <a
                      href={u.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <span>{u.sourceName}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Clean Footer with Full Disclaimer, Version & Last Updated Date */}
      <footer
        id="full-disclaimer"
        className="mt-12 border-t border-slate-200 bg-white py-7 text-xs text-slate-500"
      >
        <div className="mx-auto max-w-2xl space-y-4 px-4 sm:px-6">
          <div
            role="note"
            className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3.5 leading-relaxed text-slate-600"
          >
            <strong className="font-semibold text-slate-800">
              Disclaimer:
            </strong>{" "}
            This website is an <strong>independent personal project</strong> and
            is <strong>not affiliated with, endorsed by, or connected to</strong>{" "}
            SAIC Maxus or any authorised distributor or dealer. It is provided
            for general informational purposes only for Singapore Maxus MIFA 7
            and MIFA 9 owners. Responses are AI-assisted and may be incomplete
            or inaccurate. Always verify critical procedures against the
            official Owner&apos;s Manual or consult an authorised service
            centre. The developer assumes no responsibility or liability for any
            vehicle damage, personal injury, or loss arising from the use of
            information on this site.
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Maxus MIFA Assistant SG (MMAS) · Independent Personal Project
            </span>
            <span className="font-medium text-slate-600">
              {APP_VERSION} · Last updated {formatDate(lastUpdatedIso)}
            </span>
          </div>
        </div>
      </footer>

      {/* Manual Reference Excerpt Modal */}
      {activeRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ref-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveRef(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>MIFA 7 Owner&apos;s Manual · Page {activeRef.page}</span>
                </div>
                <h3
                  id="ref-modal-title"
                  className="mt-1 text-sm font-semibold text-slate-900"
                >
                  {activePageDetail?.section || activeRef.section}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveRef(null)}
                aria-label="Close reference window"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-slate-700">
              {refLoading ? (
                <div className="flex items-center gap-2 py-6 text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading manual page {activeRef.page}...</span>
                </div>
              ) : refError ? (
                <p className="text-rose-700">{refError}</p>
              ) : activePageDetail ? (
                <p className="whitespace-pre-line">{activePageDetail.text}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/mifa-7-owner-manual.pdf#page=${
                    activePageDetail?.pdfPage ?? activeRef.page + 8
                  }`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open PDF (p. {activeRef.page})
                </a>
                <a
                  href="/mifa-7-owner-manual.pdf"
                  download="Maxus-Mifa-7-Owner-Manual.pdf"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>
              </div>
              <button
                type="button"
                onClick={() => setActiveRef(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Telegram Discussion Reference Excerpt Modal */}
      {activeTgRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tg-ref-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveTgRef(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-sky-100 bg-sky-50/70 px-5 py-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>SG Maxus Owners Telegram Knowledge Base</span>
                </div>
                <h3
                  id="tg-ref-modal-title"
                  className="mt-1 text-sm font-semibold text-slate-900"
                >
                  {activeTgDetail?.section || activeTgRef.section}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTgRef(null)}
                aria-label="Close Telegram reference window"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-sky-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-700">
              {tgRefLoading ? (
                <div className="flex items-center gap-2 py-6 text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading Telegram discussion notes...</span>
                </div>
              ) : tgRefError ? (
                <p className="text-rose-700">{tgRefError}</p>
              ) : activeTgDetail ? (
                <p className="whitespace-pre-line">{activeTgDetail.text}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <span className="text-[11px] text-slate-500">
                Community reports (Jun 2024 – Dec 2026) · Verify with an
                authorised service centre
              </span>
              <button
                type="button"
                onClick={() => setActiveTgRef(null)}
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
