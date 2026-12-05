const fetch = require('node-fetch');
const { parseInsights } = require('./insightValidator');

const GROQ_TIMEOUT_MS = 10_000; // fail fast so a slow/hanging Groq call never blocks the core analysis response

// Bounded retry: one retry (two attempts in total), only for transient failures.
const MAX_ATTEMPTS = 2;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const DEFAULT_RETRY_DELAY_MS = 500; // short fixed delay when Groq gives no Retry-After
const MAX_RETRY_DELAY_MS = 3_000; // a longer Retry-After is not worth waiting for
const MIN_RETRY_ATTEMPT_MS = 1_000; // don't retry if less than this would be left after the delay

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns how many ms to wait before the retry, or null if we should not retry.
// elapsedMs = time already spent on this request, so the retry stays inside the overall deadline.
function getRetryDelayMs(res, elapsedMs) {
  if (!RETRYABLE_STATUSES.has(res.status)) return null;

  let delay = DEFAULT_RETRY_DELAY_MS;
  const header = res.headers.get('retry-after');
  const seconds = header === null ? NaN : Number(header); // only the "seconds" form is supported
  if (Number.isFinite(seconds) && seconds >= 0) {
    delay = seconds * 1000;
  }

  if (delay > MAX_RETRY_DELAY_MS) return null;
  if (delay + MIN_RETRY_ATTEMPT_MS > GROQ_TIMEOUT_MS - elapsedMs) return null;
  return delay;
}

async function getLlmInsights(text, { fetchImpl = fetch, apiKey = process.env.GROQ_API_KEY, sleep = defaultSleep } = {}) {
  if (!apiKey) {
    console.log('Groq key not set — skipping LLM insights (core analysis continues).');
    return null;
  }

  const prompt = `You are a social media strategist. Analyze this post and return ONLY valid JSON
(no markdown, no preamble) with this exact shape:
{"tone": "string", "platformFit": "which platform(s) suit this best and why", "rewrittenOpener": "a stronger rewritten first line", "topSuggestion": "the single highest-impact improvement"}

Post:
"""${text.slice(0, 3000)}"""`;

  const controller = new AbortController();
  const startedAt = Date.now();
  const timeout = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  try {
    let res;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.4,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });
      if (res.ok) break;

      await res.text().catch(() => {}); // drain the body (never logged) so the connection is freed
      const delay = attempt < MAX_ATTEMPTS ? getRetryDelayMs(res, Date.now() - startedAt) : null;
      if (delay === null) break;
      console.warn(`Groq returned ${res.status}; retrying once in ${delay}ms.`);
      await sleep(delay);
    }

    if (!res.ok) {
      console.error(`Groq API error (status ${res.status}).`);
      return null;
    }

    const data = await res.json();
    const result = parseInsights(data?.choices?.[0]?.message?.content);
    if (!result.valid) {
      console.error('Groq insights rejected:', result.errors.join('; '));
      return null;
    }
    return result.value;
  } catch (err) {
    if (err.name === 'AbortError') {
      console.error(`LLM insights timed out after ${GROQ_TIMEOUT_MS}ms.`);
    } else {
      console.error('LLM insights failed:', err.message);
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { getLlmInsights, getRetryDelayMs };