const fetch = require('node-fetch');
const { parseInsights } = require('./insightValidator');

const GROQ_TIMEOUT_MS = 10_000; // fail fast so a slow/hanging Groq call never blocks the core analysis response

async function getLlmInsights(text, { fetchImpl = fetch, apiKey = process.env.GROQ_API_KEY } = {}) {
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
  const timeout = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  try {
    const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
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

module.exports = { getLlmInsights };