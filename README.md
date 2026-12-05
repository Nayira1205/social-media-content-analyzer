# SocialPostLens

A web app that analyzes social media post drafts (as PDFs or scanned images) and gives
transparent, explainable engagement suggestions — plus optional AI-generated insights.

**Live app:** [https://social-media-content-analyzer-7oxj.onrender.com]
**Repo:** [https://github.com/Nayira1205/social-media-content-analyzer]

## Problem

Before publishing a post, it's hard to objectively judge whether it has a strong hook,
a clear call-to-action, or the right length. SocialPostLens takes a draft (even a scanned
photo of handwritten/printed notes) and extracts the text, scores it against a small set
of explainable engagement criteria, and suggests concrete improvements.

## APPROACH

SocialPostLens lets users upload a social post draft as a PDF or image and get engagement suggestions on it. For PDFs, I extract text directly with pdf-parse since the text layer already exists. For images, I run OCR using tesseract.js in the Node backend.
 
Once text is extracted, I score it out of 100 across five explainable categories — Hook, Length, CTA, Hashtags, and Tone — using simple rule-based checks like question openers, CTA keywords, hashtag count, sentence length, and emoji presence. Every point lost maps to a suggestion shown to the user, so the score isn't a black box.
 
As an optional layer, I call the Groq API from the backend for AI insights: tone, best-fit platform, a rewritten opener, and a top suggestion. The key stays server-side only. If the call fails or is rate-limited, it returns null and the frontend shows a fallback message — the core analyzer keeps working regardless.
 
I validate file type and size (10MB limit) on both client and server, and handle edge cases like empty files or images with no readable text, returning clear messages instead of stack traces.
 
The stack is Node/Express with plain HTML/CSS/JS on the frontend, kept small and dependency-light on purpose.
 
## Why I built it this way
 
The brief asked for PDF + OCR upload, some kind of analysis, and optional AI. I didn't
want to just print "analysis complete" with no real reasoning, so I built the scoring
around a handful of checks I could actually explain — things like whether the post opens
with a question, whether it has a call-to-action word, hashtag count, sentence length,
etc. Every point the score loses maps to one of the suggestions shown below it, so
there's no "black box" number.
 
The AI part (Groq) is layered on top of that, not instead of it. If the Groq call fails,
times out, or hits a rate limit, the rest of the app still works fine — you just don't
get the AI section.


## Features

- Upload a PDF or image (PNG/JPG/WEBP) via drag-and-drop or file picker
- Text extraction from PDFs (`pdf-parse`) and OCR for images (`tesseract.js`)
- Engagement score out of 100, broken down into 5 explainable categories (Hook, Length,
  CTA, Hashtags, Tone)
- Actionable, content-specific suggestions tied directly to the score breakdown
- Optional AI insights (tone, best-fit platform, rewritten opener, top suggestion) via
  the Groq API — the app works fully without it if the LLM call fails or times out
- Client- and server-side validation (file type, 10MB size limit, empty-file/empty-text
  handling)
- Per-stage loading states and clear error messages (no raw stack traces shown to users)

## Tech Stack

- **Backend:** Node.js, Express, Multer (in-memory file uploads)
- **Text extraction:** `pdf-parse` (PDFs), `tesseract.js` (OCR for images)
- **AI insights:** Groq API (`node-fetch`), called server-side only
- **Frontend:** Plain HTML/CSS/JavaScript (no framework/build step)

## Architecture

```
Upload (drag-and-drop / file picker)
        │
        ▼
POST /api/analyze  (Multer validates type + size)
        │
        ├─ PDF   → pdf-parse        ─┐
        ├─ Image → tesseract.js OCR ─┴─► extracted text
        │
        ▼
engagementAnalyzer.js
  → category scores (Hook/Length/CTA/Hashtags/Tone) + overall /100
  → suggestions derived from the same checks
        │
        ▼
llmSuggestions.js (Groq) — optional layer
  → tone, platform fit, rewritten opener, top suggestion
  → returns null on any failure; frontend shows a fallback message
        │
        ▼
JSON response → rendered in the browser
```

## How It Works

**PDFs:** the uploaded buffer is parsed with `pdf-parse`, which returns the plain text
content directly — no OCR needed since the text layer already exists in the file.

**Images:** the buffer is passed to `tesseract.js`, which runs OCR entirely in the Node
process and returns recognized text. This is slower than PDF parsing and is the reason
the UI shows a distinct "Running OCR..." loading state.

Once text is extracted (from either path), the same `engagementAnalyzer.js` logic scores
it — the app doesn't know or care whether the text came from a PDF or an image.

**Scoring:** each of the 5 categories starts at 20 points and loses points for specific,
named issues (e.g. no question in the opening line, no CTA keyword found,0 or more
than 10 hashtags, no emoji, long sentences). The same flags that reduce a score also generate the
suggestion text, so the score is never a "black box" — every point lost has a matching
explanation shown to the user.

## Local Setup

Requires Node.js 22 (tested with v22.23.1). `pdf-parse` needs Node `>=20.16 <21` or `>=22.3`.

```bash
git clone <repo-url>
cd social-media-content-analyzer
npm ci
cp .env.example .env   # optional: set GROQ_API_KEY to enable AI insights
node server.js
```

Visit `http://localhost:3000`. Without a `GROQ_API_KEY` the app still works; the AI insights section shows its fallback message.

## Environment Variables

| Variable       | Description |
|----------------|-------------|
| `GROQ_API_KEY` | Optional. API key for Groq, used server-side for AI insights and never sent to the frontend. Without it, AI insights are skipped. |
| `PORT`         | Port the server listens on (defaults to 3000). |

`.env` is git-ignored and excluded from the Docker image. Use placeholders in documentation and never commit a real key.

## Reliability and input handling

These behaviours are covered by unit tests that use a stubbed `fetch` (no real Groq calls):

- **LLM output validation:** the Groq reply must be a JSON object with non-empty string fields `tone`, `platformFit`, `rewrittenOpener` and `topSuggestion`, each within a length limit. Anything else (missing field, wrong type, blank, too long, malformed JSON, empty content) is rejected and `llmInsights` is `null`, so the frontend shows its fallback message.
- **Bounded retry:** a Groq call is retried at most once (two attempts in total), only for HTTP 429, 500, 502, 503 or 504, after a short delay (500 ms, or `Retry-After` when it is 3 seconds or less). Other errors such as 400, 401 and 403 are not retried. The retry shares the existing 10-second deadline. This is tested with fake responses; I have not seen it triggered by the real API.
- **Text cleanup:** extracted text has line endings normalised, control characters removed, and repeated spaces and blank lines reduced. Hashtags, mentions, URLs, punctuation, emojis, non-Latin text and single line breaks are preserved.
- **OCR quality warning (advisory):** for image uploads only, the API adds a `warnings` message when the OCR text looks unreliable (Tesseract confidence below 50, or mostly short fragments and stray symbols). It never blocks analysis, and very short posts are not judged. The thresholds were chosen from two sample images (confidence 95 for a clean image, 31 for a noisy one), so treat them as a starting point. The web UI does not display this warning yet.

## Testing

```bash
npm test
```

Runs Node's built-in test runner (`node --test`) on the files in `tests/`. The tests make no network calls and use no Groq quota. They cover the rule-based scoring, LLM output parsing and validation, the retry rules, text cleanup and the OCR quality check.

## Evaluation

`eval/samples.json` contains 8 synthetic posts (short, long, emoji/hashtag, mentions, OCR-like noise, heavy punctuation, no call to action, multi-paragraph). No real user content is used.

```bash
npm run eval                                              # mock mode: scripted fake Groq replies, no network
node eval/run-eval.js --live --out eval/report-live.md    # real Groq calls, may use quota
```

- **Mock mode (default)** checks that the evaluation harness itself classifies outcomes correctly. Its numbers describe the stubs, not the model.
- **`--live`** prints a quota warning, waits 5 seconds (Ctrl+C cancels), then makes one real call per sample (up to two with a retry). `--out` writes a Markdown report and refuses to overwrite an existing file. `GROQ_API_KEY` is read from the environment or `.env`.
- The report separates machine-checkable results (schema validity, outcome per sample, latency) from a human relevance review, which is filled in by hand and is not computed.

One live run on 2026-12-05 (8 synthetic posts, one call each): 8 of 8 outputs were schema-valid, no retry was needed, and call latency ranged from 490 ms to 1152 ms (median 910 ms). This is a small smoke test of output format and call latency. It says nothing about the model's accuracy or the quality of its advice, and a single run from one network cannot show a failure rate.

## Docker

```bash
docker build -t socialpostlens:local .

# Pass the key from your shell instead of typing it into the command
export GROQ_API_KEY=your_groq_api_key_here    # placeholder: use your own key
docker run --rm --init -p 3000:3000 -e GROQ_API_KEY socialpostlens:local
```

Then open `http://localhost:3000`. Run without `-e GROQ_API_KEY` to test the no-key fallback.

- The image uses `node:22-slim`, installs with `npm ci --omit=dev`, runs as the non-root `node` user, and has a health check on port 3000.
- `.dockerignore` keeps `.env`, `.git`, `node_modules`, `tests/` and `eval/` out of the image. The API key is supplied only at run time and is not stored in the image.
- `--init` lets `docker stop` shut the container down quickly.
- The first image upload downloads Tesseract's English language data, which needs internet access from the container. It is cached inside the container and lost when the container is removed.

Checked locally on macOS with Docker 27.3.1 (Docker Desktop): the image builds, runs as non-root, contains no `.env` or `.git`, reports healthy, handles a PDF upload and an image (OCR) upload, falls back cleanly with no key, returns AI insights when a key is passed, and the image history contains no `GROQ` text. Not verified: other CPU architectures, cloud deployment, and an image vulnerability scan. The live Render deployment is configured separately (`npm install` / `node server.js`) and does not use this Dockerfile.

## API

### `POST /api/analyze`
- **Body:** `multipart/form-data` with a single field `file` (PDF or image, ≤10MB)
- **Success (200):**
  ```json
  {
    "filename": "post-draft.pdf",
    "extractedText": "...",
    "pageCount": 1,
    "engagement": {
      "metrics": { "wordCount": 31, "hashtagCount": 2, "emojiCount": 0, "avgSentenceLength": 10 },
      "suggestions": [{ "category": "Tone", "suggestion": "..." }],
      "scores": { "overall": 95, "categories": { "hook": 20, "length": 20, "cta": 20, "hashtags": 20, "tone": 15 } }
    },
        "llmInsights": { "tone": "...", "platformFit": "...", "rewrittenOpener": "..", "topSuggestion": "..." 
        },
        "warnings": []
  }
  ```
  `llmInsights` is `null` if no API key is configured, the Groq call failed, was rate-limited or timed out, or the reply failed validation. `warnings` is an array of advisory messages: for image uploads it contains one message when the OCR text looks unreliable, otherwise it is empty.
- **Errors:** `400` no file, `415` unsupported type, `413` file too large, `422` no
  readable text found, `500` unexpected server error.

## Deployment

Deployed on Render as a single Node/Express service (serves both the API and the static
frontend from `public/`). `GROQ_API_KEY` and `PORT` are set as environment variables in
the Render dashboard — they are not committed to the repo. Pushing to `main` triggers
a redeploy.

## Limitations

- OCR accuracy depends on scan/photo quality; low-contrast or handwritten text may
  extract poorly.
- The engagement score is a simple, transparent heuristic — not a validated or
  scientifically-derived engagement predictor.
- AI insights depend on Groq's free-tier availability and may occasionally be
  unavailable; the core analyzer works regardless.
- No persistence — nothing is stored; each upload is processed in memory per request.
- PDF text comes from `pdf-parse`, which appends a page marker such as `-- 1 of 1 --`; it appears in the extracted text and is counted as words.
- Hashtag detection uses an ASCII-only pattern (`#\w+`), so hashtags in non-Latin scripts are not counted.
- File-type validation on the server uses the MIME type declared by the client; file contents are not inspected.
- The OCR warning thresholds come from two sample images and are a heuristic, not a validated detector.
- Test and evaluation coverage is small: unit tests for the pieces above and an 8-post synthetic evaluation.

## Future Improvements

- Platform-specific scoring adjustments (LinkedIn vs. Instagram vs. X)
- Side-by-side original vs. AI-rewritten post view
- Support for multi-page PDF section-by-section analysis