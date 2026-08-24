const fetch = require('node-fetch');

async function getLlmInsights(text) {
  const apiKey = process.env.GROQ_API_KEY;
  console.log('Groq key loaded?', apiKey ? `yes (${apiKey.slice(0, 6)}...)` : 'NO — undefined');
  if (!apiKey) return null;

  const prompt = `You are a social media strategist. Analyze this post and return ONLY valid JSON
(no markdown, no preamble) with this exact shape:
{"tone": "string", "platformFit": "which platform(s) suit this best and why", "rewrittenOpener": "a stronger rewritten first line", "topSuggestion": "the single highest-impact improvement"}

Post:
"""${text.slice(0, 3000)}"""`;

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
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
    });

    if (!res.ok) {
      const errorBody = await res.text();
      console.error(`Groq API error (status ${res.status}):`, errorBody);
      return null;
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content?.trim();
    if (!raw) {
      console.error('Groq response had no content:', JSON.stringify(data));
      return null;
    }

    return JSON.parse(raw.replace(/```json|```/g, '').trim());
  } catch (err) {
    console.error('LLM insights failed:', err.message);
    return null;
  }
}

module.exports = { getLlmInsights };