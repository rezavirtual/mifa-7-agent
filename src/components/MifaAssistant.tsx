"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { AnswerResult, FaqPayload } from "@/lib/types";

const EXAMPLE_QUESTIONS = [
  "How long does slow charging take?",
  "What if the yellow TPMS light stays on?",
  "How do I engage and release the EPB?",
  "Where is the VIN and OBD port located?",
];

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
  const [faqQuery, setFaqQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [openRank, setOpenRank] = useState<number | null>(1);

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

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <BookOpen className="h-3.5 w-3.5" />
                Official Owner&apos;s Manual ({manualPages} pages)
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                Maxus Mifa 7 Technical Assistant
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Ask any technical or ownership question about the SAIC Maxus
                Mifa 7. Answers come strictly from the official manual first —
                with clearly labeled internet fallback and sources if not
                covered.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-10">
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
              ) : (
                <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-900">
                      Not found in the Maxus Mifa 7 Owner&apos;s Manual —
                      Answered from the Internet
                    </p>
                    <p className="mt-0.5 text-amber-800">
                      {result.disclaimer ||
                        "This answer was not found in the official manual and was retrieved from online sources. Please verify with an authorized SAIC Maxus Service Dealer."}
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

                {/* Manual Page Citations */}
                {result.citations.length > 0 && (
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Manual References
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {result.citations.map((c) => (
                        <span
                          key={`${c.page}-${c.section}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="font-semibold">Page {c.page}</span>
                          <span className="text-slate-500">· {c.section}</span>
                        </span>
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

        {/* Top 20 FAQ Section */}
        <section aria-labelledby="faq-heading" className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="faq-heading"
                className="text-xl font-semibold tracking-tight text-slate-900"
              >
                Top 20 Frequently Asked Questions
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Updated weekly based on the most asked Mifa 7 questions
                {faqPayload.lastUpdatedAt
                  ? ` · Last updated ${formatDate(faqPayload.lastUpdatedAt)}`
                  : ""}
              </p>
            </div>

            {/* Filter Input */}
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Filter FAQs..."
                aria-label="Filter Top 20 FAQs"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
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

          {/* Accordion List */}
          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {filteredFaqs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No FAQs match &ldquo;{faqQuery}&rdquo;. Try asking your question
                above.
              </div>
            ) : (
              filteredFaqs.map((item) => {
                const isOpen = openRank === item.rank;
                return (
                  <div key={item.rank}>
                    <button
                      type="button"
                      onClick={() => setOpenRank(isOpen ? null : item.rank)}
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
                        {item.sourceType === "internet" && (
                          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                            <strong>Note:</strong> Not found in the official
                            Maxus Mifa 7 Owner&apos;s Manual. Sourced from the
                            internet.
                          </div>
                        )}
                        <p className="whitespace-pre-line">{item.answer}</p>

                        {item.citations.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {item.citations.map((c) => (
                              <span
                                key={`${item.rank}-${c.page}`}
                                className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200"
                              >
                                Page {c.page} · {c.section}
                              </span>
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
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-3xl px-4">
          SAIC Maxus Mifa 7 Technical Assistant · Always consult an authorized
          SAIC Maxus Service Dealer for safety-critical repairs and warranty
          service.
        </div>
      </footer>
    </div>
  );
}
