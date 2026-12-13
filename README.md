# Maxus Mifa 7 Technical Assistant

A simple, fast technical Q&A web app for the **SAIC Maxus Mifa 7** powered by the official 259-page Owner's Manual and Google Gemini.

## Key Features
- **Manual-First Answers**: Retrieves relevant sections from the indexed 259-page Maxus Mifa 7 Owner's Manual and cites exact **section titles and page numbers**.
- **Transparent Internet Fallback**: If a question is not covered in the manual, falls back to Google Search grounding via Gemini, displays a prominent notice that the answer is **not from the manual**, and provides clickable **source links**.
- **Auto-Updating Top 20 FAQ**: Ships with 20 manual-verified Mifa 7 FAQs and refreshes automatically every **Monday at 03:00 UTC** via Vercel Cron based on the most frequently asked user questions.
- **Public & Protected**: No login required, English-only, with per-IP rate limiting backed by Supabase (and automatic local JSON fallback for development).

---

## Quick Deploy to Vercel + Supabase

### 1. Set up Supabase (1 minute)
1. Open your project in [Supabase](https://supabase.com/dashboard).
2. Go to **SQL Editor** → paste and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy your **Project URL** (`SUPABASE_URL`) and **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) from **Project Settings → API**.

### 2. Deploy to Vercel
1. Import this repository in [Vercel](https://vercel.com/new).
2. Add the following Environment Variables:
   - `GEMINI_API_KEY` — your [Google AI Studio](https://aistudio.google.com/apikey) API key.
   - `SUPABASE_URL` — your Supabase project URL.
   - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase service role key (server-side only).
   - `CRON_SECRET` — any random secret string (Vercel sends it automatically to authorize `/api/cron/update-faq`).
3. Click **Deploy**. Vercel automatically activates the weekly cron job defined in `vercel.json`.

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Add GEMINI_API_KEY to .env.local (Supabase is optional locally; falls back to data/local-store.json)
npm run dev
```

Open `http://localhost:3000`.

### Re-indexing the Owner's Manual (optional)
The pre-built manual index is already committed in `data/manual-index.json`. If you ever update the PDF:

```bash
pip install pymupdf
python3 scripts/build-manual-index.py /path/to/mifa-7-owner-manual.pdf
```

### Testing
```bash
npm test
npm run build
```
