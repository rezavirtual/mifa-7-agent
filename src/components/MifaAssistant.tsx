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
  Info,
  Loader2,
  MessageSquare,
  Newspaper,
  Play,
  Search,
  Send,
  ShieldCheck,
  X,
  Youtube,
} from "lucide-react";
import type {
  AnswerResult,
  FaqPayload,
  LatestUpdatesPayload,
  VehicleModel,
  VideoGuide,
} from "@/lib/types";

const EXAMPLE_QUESTIONS: Array<{ text: string; model: VehicleModel }> = [
  { text: "How long does slow charging take?", model: "mifa7" },
  { text: "Is the Mifa 7 battery NCM or LFP?", model: "mifa7" },
  {
    text: "What are the MIFA 9 specs and height for Singapore carparks?",
    model: "mifa9",
  },
  {
    text: "How much is Cycle & Carriage servicing for MIFA 7 and MIFA 9?",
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
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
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

  // Collapsible sections (hidden by default for clean single-page UX)
  const [faqPayload] = useState<FaqPayload>(initialFaqPayload);
  const [faqSectionOpen, setFaqSectionOpen] = useState(false);
  const [faqQuery, setFaqQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [openRank, setOpenRank] = useState<number | null>(null);

  const [videosOpen, setVideosOpen] = useState(false);
  const [videoModelFilter, setVideoModelFilter] =
    useState<VehicleModel>("both");

  const [updatesOpen, setUpdatesOpen] = useState(false);

  // Manual reference preview modal state
  const [activeRef, setActiveRef] = useState<{
    page: number;
    section: string;
  } | null>(null);
  const [refLoading, setRefLoading] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);
  const [refCache, setRefCache] = useState<Record<number, ManualPageDetail>>(
    {}
  );

  // Telegram reference preview modal state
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
      setError("Network error while contacting the Mifa Agent. Please retry.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  const activePageDetail = activeRef ? refCache[activeRef.page] : null;
  const activeTgDetail = activeTgRef ? tgRefCache[activeTgRef.id] : null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/mifa-7-owner-manual.pdf"
                download="Maxus-Mifa-7-Owner-Manual.pdf"
                title="Download the official SAIC Maxus MIFA 7 Owner's Manual (PDF)"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition hover:bg-emerald-100 hover:text-emerald-800"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>MIFA 7 Manual ({manualPages}p)</span>
                <Download className="h-3 w-3 ml-0.5" />
              </a>
              <a
                href="https://cms-assets.cyclecarriage.com/media/260315/fnantb/mifa-9-facelift-brochure-and-spec-sheet-low-res.pdf"
                target="_blank"
                rel="noopener noreferrer"
                title="Open Official Cycle & Carriage Singapore MIFA 9 Facelift Brochure & Spec Sheet (PDF)"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition hover:bg-emerald-100 hover:text-emerald-800"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>MIFA 9 SG Brochure (PDF)</span>
                <ExternalLink className="h-3 w-3 ml-0.5" />
              </a>
            </div>
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-600/20">
              Beta · Singapore
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Maxus MIFA 7 &amp; MIFA 9 Technical Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Built for Singapore owners (Cycle &amp; Carriage RHD). Answers come
            strictly from official manuals &amp; SG spec sheets first, followed
            by the SG Maxus Owners Telegram Knowledge Base and verified reliable
            Singapore sources — plus relevant YouTube video guides.
          </p>

          {/* Short Beta Notice */}
          <div
            role="note"
            className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950"
          >
            <Info className="h-4 w-4 shrink-0 text-amber-600" />
            <p>
              <strong className="font-semibold">Disclaimer:</strong> This is a
              beta site. Please read the{" "}
              <a
                href="#full-disclaimer"
                className="font-medium underline underline-offset-2 hover:text-amber-800"
              >
                full disclaimer at the bottom of this page
              </a>{" "}
              before starting to use.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        {/* Ask Box */}
        <section aria-label="Ask a question">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            {/* Model Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="mifa-question"
                className="text-sm font-medium text-slate-800"
              >
                Ask a technical or Singapore ownership question
              </label>
              <div
                role="group"
                aria-label="Select Maxus model"
                className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
              >
                {(
                  [
                    { id: "both", label: "All Models" },
                    { id: "mifa7", label: "MIFA 7" },
                    { id: "mifa9", label: "MIFA 9" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedModel(opt.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      selectedModel === opt.id
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <input
                id="mifa-question"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  selectedModel === "mifa9"
                    ? "e.g., What is the MIFA 9 height for Singapore carparks or DC charging time?"
                    : "e.g., How long does slow charging take, or how much is C&C servicing?"
                }
                maxLength={500}
                disabled={loading}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || question.trim().length < 3}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Ask
                  </>
                )}
              </button>
            </div>

            {/* Quick Examples */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Try:</span>
              {EXAMPLE_QUESTIONS.map((sample) => (
                <button
                  key={sample.text}
                  type="button"
                  disabled={loading}
                  onClick={() => submitQuestion(sample.text, sample.model)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                >
                  {sample.text}
                </button>
              ))}
            </div>
          </form>

          {/* Loading State */}
          {loading && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-slate-900 shrink-0" />
              <span>
                Checking official manuals, Cycle &amp; Carriage Singapore specs,
                and verified sources...
              </span>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <p className="font-medium">Could not complete request</p>
                <p className="mt-0.5 text-rose-700">{error}</p>
              </div>
            </div>
          )}

          {/* Answer Card */}
          {result && !loading && (
            <article className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {/* Source Banner */}
              {result.sourceType === "manual" ? (
                <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50/80 px-5 py-3 text-xs font-medium text-emerald-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    Answered from Official Sources (Owner&apos;s Manual / Cycle
                    &amp; Carriage Singapore)
                  </span>
                </div>
              ) : result.sourceType === "telegram" ? (
                <div className="flex items-start gap-2.5 border-b border-sky-200 bg-sky-50 px-5 py-3.5 text-xs text-sky-950">
                  <MessageSquare className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sky-900">
                      Not found in Official Manuals — Answered from SG Telegram
                      Owner Discussion
                    </p>
                    <p className="mt-0.5 text-sky-800">
                      {result.disclaimer ||
                        "Sourced from the SG Maxus Owners Telegram Group Knowledge Base. Please verify with Cycle & Carriage Singapore."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-900">
                      Not found in Official Manuals or Telegram KB — Answered
                      from Verified Reliable Sources
                    </p>
                    <p className="mt-0.5 text-amber-800">
                      {result.disclaimer ||
                        "Retrieved strictly from verified Singapore and official automotive sources. Please confirm with Cycle & Carriage Singapore."}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {result.question}
                  </h2>
                  {result.model && result.model !== "both" && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {result.model === "mifa9" ? "MIFA 9" : "MIFA 7"}
                    </span>
                  )}
                </div>

                <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {renderFormattedText(result.answer)}
                </div>

                {/* Clickable Manual Page Citations */}
                {result.citations.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Owner&apos;s Manual References{" "}
                      <span className="normal-case font-normal text-slate-400">
                        (click to view excerpt)
                      </span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {result.citations.map((c) => (
                        <button
                          key={`${c.page}-${c.section}`}
                          type="button"
                          onClick={() => openManualReference(c.page, c.section)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-xs text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-100/70"
                        >
                          <FileText className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <span className="font-semibold">Page {c.page}</span>
                          <span className="text-slate-600">· {c.section}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Official Cycle & Carriage Singapore References */}
                {result.officialCitations &&
                  result.officialCitations.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                        Official Singapore References
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {result.officialCitations.map((c) => (
                          <a
                            key={c.id}
                            href={c.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-xs font-medium text-emerald-900 transition hover:border-emerald-400 hover:bg-emerald-100/70"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                            <span>{c.sourceName}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Clickable Telegram Discussion Citations */}
                {result.telegramCitations &&
                  result.telegramCitations.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                        Telegram Discussion References{" "}
                        <span className="normal-case font-normal text-slate-400">
                          (click to view community notes)
                        </span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {result.telegramCitations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              openTelegramReference(c.id, c.section)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-xs text-slate-800 transition hover:border-sky-400 hover:bg-sky-100/70"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-sky-700 shrink-0" />
                            <span>{c.section}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Verified Reliable Internet Sources */}
                {result.sources.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Verified Reliable Sources
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {result.sources.map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
                          >
                            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{src.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Related YouTube Video Guides */}
                {result.videos && result.videos.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
                      <Youtube className="h-4 w-4 text-red-600" />
                      Related Video Guides (YouTube)
                    </p>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      {result.videos.map((v) => (
                        <a
                          key={v.id}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 transition hover:border-slate-300 hover:bg-white"
                        >
                          <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                            <img
                              src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
                              alt={v.title}
                              className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100"
                              loading="lazy"
                            />
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600/90 text-white shadow">
                                <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                              </span>
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="inline-block rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                              {v.model === "mifa9" ? "MIFA 9" : "MIFA 7"} ·{" "}
                              {v.channel}
                            </span>
                            <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-900 group-hover:text-blue-700">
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

        {/* Collapsible YouTube Video Guides Library */}
        <section aria-labelledby="videos-heading">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setVideosOpen((prev) => !prev)}
              aria-expanded={videosOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
            >
              <div className="flex items-start gap-3">
                <Youtube className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2
                    id="videos-heading"
                    className="text-base font-semibold tracking-tight text-slate-900"
                  >
                    YouTube Video Guides ({videoGuides.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Curated Singapore reviews, interior walkthroughs, and DC/AC
                    charging guides for MIFA 7 &amp; MIFA 9
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                <span>{videosOpen ? "Hide Videos" : "Browse Videos"}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    videosOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            {videosOpen && (
              <div className="border-t border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap gap-1.5">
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
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        videoModelFilter === tab.id
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredVideos.map((v) => (
                    <a
                      key={v.id}
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-sm"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                        <img
                          src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
                          alt={v.title}
                          className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100"
                          loading="lazy"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                          {v.model === "mifa9" ? "MIFA 9" : "MIFA 7"}
                        </span>
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600/90 text-white shadow-md transition group-hover:scale-110">
                            <Play className="h-4 w-4 fill-current ml-0.5" />
                          </span>
                        </span>
                      </div>
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">
                            {v.channel}
                          </span>
                          <span>{v.published}</span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                          {v.title}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                          {v.summary}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Collapsible Latest Singapore Updates (Auto-updated daily) */}
        <section aria-labelledby="updates-heading">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setUpdatesOpen((prev) => !prev)}
              aria-expanded={updatesOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
            >
              <div className="flex items-start gap-3">
                <Newspaper className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div>
                  <h2
                    id="updates-heading"
                    className="text-base font-semibold tracking-tight text-slate-900"
                  >
                    Latest Singapore Updates (MIFA 7 &amp; MIFA 9)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Auto-refreshed daily from Cycle &amp; Carriage SG,
                    Sgcarmart &amp; OneShift
                    {initialUpdates.lastUpdatedAt
                      ? ` · Last synced ${formatDate(
                          initialUpdates.lastUpdatedAt
                        )}`
                      : ""}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                <span>{updatesOpen ? "Hide Updates" : "View Updates"}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    updatesOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            {updatesOpen && (
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {initialUpdates.items.map((u) => (
                  <div key={u.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold uppercase text-slate-700">
                        {u.model === "mifa9"
                          ? "MIFA 9"
                          : u.model === "mifa7"
                          ? "MIFA 7"
                          : "MIFA 7 & 9"}
                      </span>
                      <span className="text-slate-500">{u.date}</span>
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
                      <span>Source: {u.sourceName}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Collapsible Top 20 FAQ Section (Hidden by default) */}
        <section aria-labelledby="faq-heading">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setFaqSectionOpen((prev) => !prev)}
              aria-expanded={faqSectionOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
            >
              <div>
                <h2
                  id="faq-heading"
                  className="text-base font-semibold tracking-tight text-slate-900"
                >
                  Top 20 Frequently Asked Questions
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Updated weekly from top owner questions
                  {faqPayload.lastUpdatedAt
                    ? ` · Last updated ${formatDate(faqPayload.lastUpdatedAt)}`
                    : ""}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                <span>{faqSectionOpen ? "Hide FAQs" : "Show Top 20 FAQs"}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    faqSectionOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            {faqSectionOpen && (
              <div className="border-t border-slate-200">
                <div className="space-y-3 bg-slate-50/60 px-5 py-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={faqQuery}
                      onChange={(e) => setFaqQuery(e.target.value)}
                      placeholder="Filter Top 20 FAQs..."
                      aria-label="Filter Top 20 FAQs"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((cat) => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "bg-slate-900 text-white"
                              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="divide-y divide-slate-200 border-t border-slate-200">
                  {filteredFaqs.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      No FAQs match &ldquo;{faqQuery}&rdquo;. Try asking your
                      question above.
                    </div>
                  ) : (
                    filteredFaqs.map((item) => {
                      const isOpen = openRank === item.rank;
                      return (
                        <div key={item.rank}>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenRank(isOpen ? null : item.rank)
                            }
                            aria-expanded={isOpen}
                            className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
                          >
                            <div className="flex items-start gap-3">
                              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
                                {item.rank}
                              </span>
                              <div>
                                <p className="text-sm font-medium text-slate-900">
                                  {item.question}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] text-slate-500">
                                    {item.category}
                                  </span>
                                  {item.sourceType === "manual" ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                      <BookOpen className="h-3 w-3" />
                                      Manual
                                      {item.citations[0]
                                        ? ` p. ${item.citations[0].page}`
                                        : ""}
                                    </span>
                                  ) : item.sourceType === "telegram" ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                                      <MessageSquare className="h-3 w-3" />
                                      Telegram Discussion
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                      <Globe className="h-3 w-3" />
                                      Verified Web Source
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <ChevronDown
                              className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {isOpen && (
                            <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 pl-14 text-sm leading-relaxed text-slate-700">
                              {item.sourceType === "telegram" && (
                                <div className="mb-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                                  <strong>Note:</strong> Sourced from the SG
                                  Maxus Owners Telegram Discussion Knowledge
                                  Base (not the official Owner&apos;s Manual).
                                </div>
                              )}
                              {item.sourceType === "internet" && (
                                <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                  <strong>Note:</strong> Sourced from verified
                                  reliable Singapore web sources (not the
                                  official Owner&apos;s Manual).
                                </div>
                              )}
                              <p className="whitespace-pre-line">
                                {item.answer}
                              </p>

                              {item.citations.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {item.citations.map((c) => (
                                    <button
                                      key={`${item.rank}-${c.page}`}
                                      type="button"
                                      onClick={() =>
                                        openManualReference(c.page, c.section)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50"
                                    >
                                      <FileText className="h-3 w-3 text-emerald-700 shrink-0" />
                                      <span className="font-medium">
                                        Page {c.page}
                                      </span>
                                      <span className="text-slate-500">
                                        · {c.section}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}

                              {item.sources.length > 0 && (
                                <div className="mt-3 space-y-1">
                                  <p className="text-xs font-medium text-slate-500">
                                    Sources:
                                  </p>
                                  {item.sources.map((src) => (
                                    <a
                                      key={src.url}
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1 text-xs text-blue-700 hover:underline"
                                    >
                                      <ExternalLink className="h-3 w-3 shrink-0" />
                                      {src.title}
                                    </a>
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
          </div>
        </section>
      </main>

      <footer
        id="full-disclaimer"
        className="border-t border-slate-200 bg-white py-6 text-xs text-slate-500"
      >
        <div className="mx-auto max-w-3xl space-y-4 px-4 sm:px-6">
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left text-xs leading-relaxed text-slate-600"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <p>
              <strong className="font-semibold text-slate-800">
                Full Disclaimer (Beta Site):
              </strong>{" "}
              This website is currently in <strong>Beta</strong> and is provided
              for general informational purposes only for Singapore Maxus MIFA 7
              and MIFA 9 owners. Responses are AI-assisted and may be incomplete
              or inaccurate. Always verify critical procedures against the
              official SAIC Maxus Owner&apos;s Manual or consult Cycle &amp;
              Carriage Singapore (Authorised Distributor). The developer assumes
              no responsibility or liability for any vehicle damage, personal
              injury, or loss arising from the use of information on this site.
            </p>
          </div>
          <p className="text-center">
            SAIC Maxus MIFA 7 &amp; MIFA 9 Technical Assistant (Singapore ·
            Beta) · Authorised Distributor: Cycle &amp; Carriage Singapore (239
            Alexandra Road)
          </p>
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
                Community reports (Jun 2024 – Dec 2026) · Verify with C&amp;C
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
