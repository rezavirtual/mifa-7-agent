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
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AnswerResult, FaqPayload } from "@/lib/types";

const EXAMPLE_QUESTIONS = [
  "How long does slow charging take?",
  "What if the yellow TPMS light stays on?",
  "Is the Mifa 7 battery NCM or LFP?",
  "Where is the VIN and OBD port located?",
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
  manualPages: number;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function MifaAssistant({
  initialFaqPayload,
  manualPages,
}: MifaAssistantProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);

  const [faqPayload] = useState<FaqPayload>(initialFaqPayload);
  const [faqSectionOpen, setFaqSectionOpen] = useState(false);
  const [faqQuery, setFaqQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [openRank, setOpenRank] = useState<number | null>(null);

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

  // Close open reference modal on Escape key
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

  async function submitQuestion(textToAsk: string) {
    const trimmed = textToAsk.trim();
    if (trimmed.length < 3 || loading) return;

    setQuestion(trimmed);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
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
            <a
              href="/mifa-7-owner-manual.pdf"
              download="Maxus-Mifa-7-Owner-Manual.pdf"
              title="Download the official SAIC Maxus Mifa 7 Owner's Manual (PDF)"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition hover:bg-emerald-100 hover:text-emerald-800"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Official Owner&apos;s Manual ({manualPages} pages)</span>
              <Download className="h-3.5 w-3.5 ml-0.5" />
            </a>
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-600/20">
              Beta
            </span>
          </div>

          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Maxus Mifa 7 Technical Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ask any technical or ownership question about the SAIC Maxus Mifa 7.
            Answers come strictly from the official Owner&apos;s Manual first,
            followed by the SG Maxus Owners Telegram Discussion Knowledge Base
            and live internet search — always citing the source.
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

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        {/* Ask Box */}
        <section aria-label="Ask a question">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <label
              htmlFor="mifa-question"
              className="block text-sm font-medium text-slate-800"
            >
              Ask a question about your Maxus Mifa 7
            </label>

            <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
              <input
                id="mifa-question"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., How do I jump-start the 12V battery or reset a warning light?"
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
                  key={sample}
                  type="button"
                  disabled={loading}
                  onClick={() => submitQuestion(sample)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {/* Loading State */}
          {loading && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-slate-900 shrink-0" />
              <span>
                Checking the official Maxus Mifa 7 Owner&apos;s Manual first...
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
                    Answered from the Official Maxus Mifa 7 Owner&apos;s Manual
                  </span>
                </div>
              ) : result.sourceType === "telegram" ? (
                <div className="flex items-start gap-2.5 border-b border-sky-200 bg-sky-50 px-5 py-3.5 text-xs text-sky-950">
                  <MessageSquare className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sky-900">
                      Not found in the Official Owner&apos;s Manual — Answered
                      from Telegram Owner Discussion
                    </p>
                    <p className="mt-0.5 text-sky-800">
                      {result.disclaimer ||
                        "This answer was not found in the official manual and comes from the SG Maxus Owners Telegram Group Knowledge Base. Please verify with an authorized SAIC Maxus Service Dealer."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-900">
                      Not found in the Official Owner&apos;s Manual or Telegram
                      Discussion — Answered from the Internet
                    </p>
                    <p className="mt-0.5 text-amber-800">
                      {result.disclaimer ||
                        "This answer was not found in the official manual or Telegram Discussion knowledge base and was retrieved from online sources. Please verify with an authorized SAIC Maxus Service Dealer."}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-5 sm:p-6">
                <h2 className="text-base font-semibold text-slate-900">
                  {result.question}
                </h2>
                <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {result.answer}
                </div>

                {/* Clickable Manual Page Citations */}
                {result.citations.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Manual References{" "}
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

                {/* Internet Sources */}
                {result.sources.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Internet Sources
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
              </div>
            </article>
          )}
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
                  className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg"
                >
                  Top 20 Frequently Asked Questions
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Updated weekly from top Mifa 7 questions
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
                {/* Filter & Categories */}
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

                {/* Accordion Items */}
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
                                      Internet Source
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
                                  <strong>Note:</strong> Not found in the
                                  official Maxus Mifa 7 Owner&apos;s Manual or
                                  Telegram Discussion. Sourced from the
                                  internet.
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
              for general informational purposes only. Responses are AI-assisted
              and may be incomplete or inaccurate. Always verify critical
              procedures against the official SAIC Maxus Mifa 7 Owner&apos;s
              Manual or consult an authorized SAIC Maxus Service Dealer. The
              developer assumes no responsibility or liability for any vehicle
              damage, personal injury, or loss arising from the use of
              information on this site.
            </p>
          </div>
          <p className="text-center">
            SAIC Maxus Mifa 7 Technical Assistant (Beta) · Always consult an
            authorized SAIC Maxus Service Dealer for safety-critical repairs and
            warranty service.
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
                  <span>Owner&apos;s Manual · Page {activeRef.page}</span>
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
