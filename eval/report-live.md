# SocialPostLens LLM evaluation: LIVE run
Model at time of run: openai/gpt-oss-20b
- Date: 2026-12-05
- Node: v22.23.1
- Samples: 8 synthetic posts from eval/samples.json, one run each
- Model: as configured in services/llmSuggestions.js (real Groq API)

| id | category | rule-based score | LLM outcome | attempts | latency (ms) |
|---|---|---|---|---|---|
| short-post | short post | 62 | valid | 1 | 790.9 |
| linkedin-long | longer LinkedIn-style post | 87 | valid | 1 | 673.6 |
| emoji-hashtags | emojis and hashtags | 92 | valid | 1 | 490.3 |
| mentions | @mentions | 80 | valid | 1 | 1151.9 |
| noisy-ocr | noisy OCR-like text | 75 | valid | 1 | 1094.1 |
| punctuation | heavy punctuation | 67 | valid | 1 | 1029.5 |
| missing-cta | missing call to action | 67 | valid | 1 | 737.9 |
| multi-paragraph | multiple paragraphs | 87 | valid | 1 | 1048.6 |

## Machine-checkable results
- Schema-valid LLM outputs: 8/8 (100.0%). This measures format validity, not answer quality or "AI accuracy".
- Outcomes: valid=8
- Latency (includes the retry wait when attempts = 2): min 490.3 ms, median 910.2 ms, max 1151.9 ms

## Limitations
- Only 8 synthetic posts and a single run each, so this is a smoke test, not a benchmark.
- Latency depends on network conditions and Groq load at the time of the run.
- Schema validity says nothing about whether the advice is good.

## Human relevance review
This part is subjective and filled in by hand. Nothing below is computed.

### short-post (short post)
- Tone: casual and upbeat
- Best-fit platform: Best suited for Instagram (visual coffee vibe) and Twitter (short, relatable) where quick, engaging content thrives; LinkedIn could work but is slightly more formal
- Suggested opener: Start your Monday right—coffee first, emails later! ☕
- Top suggestion: Add a question to prompt engagement, e.g., "What's your Monday ritual?"

### linkedin-long (longer LinkedIn-style post)
- Tone: inspiring and reflective
- Best-fit platform: LinkedIn – professional, B2B focus; Twitter – concise, hashtag-friendly; Medium – long-form storytelling
- Suggested opener: We shipped a feature nobody asked for, and it became the product’s biggest hit.
- Top suggestion: Add a clear, engaging call‑to‑action that invites readers to share their own stories in the comments.

### emoji-hashtags (emojis and hashtags)
- Tone: casual and relaxed
- Best-fit platform: Instagram (and Facebook) – the emoji‑rich, short caption with hashtags works best on visual platforms that prioritize lifestyle and travel content, and the casual tone fits Instagram’s informal vibe
- Suggested opener: Sun, sand, and silence—your weekend escape starts now.
- Top suggestion: Add a location tag to boost discoverability and engagement

### mentions (@mentions)
- Tone: enthusiastic and appreciative
- Best-fit platform: Twitter—short, hashtag‑driven, emoji‑friendly format fits the platform’s fast‑paced, community‑oriented style. LinkedIn could also work for a professional audience, but Twitter maximizes reach and engagement for a quick announcement.
- Suggested opener: Just launched v1.0—huge thanks to @riya_codes and @dev.sam! 🚀
- Top suggestion: Include a link to the release or repository so followers can instantly see and try the new version.

### noisy-ocr (noisy OCR-like text)
- Tone: Informal and slightly playful but confusing due to typos
- Best-fit platform: Instagram and Twitter are ideal because the post uses concise language, hashtags, and a visual-friendly format that works well on image posts and quick updates. The focus on productivity and habits aligns with audiences on both platforms.
- Suggested opener: Tired of sabotaging your mornings with the same mistakes?
- Top suggestion: Correct the spelling and grammar errors to enhance clarity and credibility.

### punctuation (heavy punctuation)
- Tone: sarcastic, exasperated, slightly humorous
- Best-fit platform: Twitter and LinkedIn – the concise, punchy style works well on Twitter, while LinkedIn’s professional audience appreciates the candid, behind‑the‑scenes tone and the call for documentation.
- Suggested opener: Hold on—you're telling me this isn’t a bug, it’s a feature?
- Top suggestion: Add a brief explanation of the feature to clarify the change and maintain transparency.

### missing-cta (missing call to action)
- Tone: Informative and proud
- Best-fit platform: LinkedIn – professional audience appreciates detailed performance metrics; Twitter – concise stats fit the platform’s character limit and can quickly spread the achievement
- Suggested opener: We just completed a game‑changing migration of our billing service to a new queue, slashing processing times by 80%
- Top suggestion: Add a concise visual chart or infographic to instantly showcase the 4.2→1.1‑second drop and 63% retry reduction

### multi-paragraph (multiple paragraphs)
- Tone: supportive and practical
- Best-fit platform: LinkedIn—ideal for career-focused content and networking; Instagram—great for visual carousel format targeting younger audiences
- Suggested opener: Ready to ace your first internship? Start with these three game‑changing hacks!
- Top suggestion: Add a brief personal anecdote to each tip to illustrate real‑life relevance and boost relatability

Scores: 1 = poor, 5 = very good. Fill in after reading the outputs above.

| id | tone fits the post | platform advice sensible | opener improves the original | suggestion actionable | notes |
|---|---|---|---|---|---|
| short-post | | | | | |
| linkedin-long | | | | | |
| emoji-hashtags | | | | | |
| mentions | | | | | |
| noisy-ocr | | | | | |
| punctuation | | | | | |
| missing-cta | | | | | |
| multi-paragraph | | | | | |
