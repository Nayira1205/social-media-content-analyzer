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
named issues (e.g. no question in the opening line, no CTA keyword found, 0 or 10+
hashtags, no emoji, long sentences). The same flags that reduce a score also generate the
suggestion text, so the score is never a "black box" — every point lost has a matching
explanation shown to the user.

## Local Setup

```bash
git clone <repo-url>
cd social-media-content-analyzer
npm install
cp .env.example .env   # then fill in your GROQ_API_KEY
node server.js
```

Visit `http://localhost:3000`.

## Environment Variables

| Variable       | Description                                      |
|----------------|---------------------------------------------------|
| `GROQ_API_KEY` | API key for Groq, used server-side for AI insights. Never sent to the frontend. |
| `PORT`         | Port the server listens on (defaults to 3000).   |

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
    "llmInsights": { "tone": "...", "platformFit": "...", "rewrittenOpener": "...", "topSuggestion": "..." }
  }
  ```
  `llmInsights` is `null` if the Groq call failed or is unavailable.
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

## Future Improvements

- Platform-specific scoring adjustments (LinkedIn vs. Instagram vs. X)
- Side-by-side original vs. AI-rewritten post view
- Support for multi-page PDF section-by-section analysis