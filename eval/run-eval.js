// Lightweight evaluation of the LLM step. MOCK mode only for now: no network, no Groq.
// Run with: npm run eval
const samples = require('./samples.json');
const { cleanText } = require('../services/textCleaner');
const { analyzeEngagement } = require('../services/engagementAnalyzer');
const { getLlmInsights } = require('../services/llmSuggestions');

const fs = require('node:fs');

const argv = process.argv.slice(2);
const LIVE = argv.includes('--live'); // real Groq calls; without it everything is mocked
const outIndex = argv.indexOf('--out');
const OUT_PATH = outIndex !== -1 ? argv[outIndex + 1] : null;
if (outIndex !== -1 && (!OUT_PATH || OUT_PATH.startsWith('--'))) {
  console.error('--out needs a file path, e.g. --out eval/report-live.md');
  process.exit(1);
}

// ---------- scripted fake Groq replies (mock mode) ----------
const GOOD = {
  tone: 'mock tone',
  platformFit: 'Mock platform advice.',
  rewrittenOpener: 'Mock opener.',
  topSuggestion: 'Mock suggestion.',
};

const httpReply = (status, content) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => ({ choices: [{ message: { content } }] }),
  text: async () => '',
});

const okReply = (content = JSON.stringify(GOOD)) => httpReply(200, content);

// What the fake Groq "says" for each sample. Chosen so every outcome type appears once or more.
const MOCK_SCENARIOS = {
  'short-post': () => [okReply()],
  'linkedin-long': () => [httpReply(429), okReply()], // transient error, then success
  'emoji-hashtags': () => [okReply()],
  'mentions': () => [okReply(JSON.stringify({ ...GOOD, topSuggestion: undefined }))], // missing field
  'noisy-ocr': () => [okReply()],
  'punctuation': () => [okReply('Sure! Here is my analysis:')], // not JSON
  'missing-cta': () => [httpReply(503), httpReply(503)], // fails even after the retry
  'multi-paragraph': () => [okReply()],
};

function makeStubFetch(responses) {
  return async () => {
    const next = responses.shift();
    if (!next) throw new Error('stub fetch: no more scripted replies');
    return next;
  };
}

// ---------- measuring ----------
// Wraps fetch to count attempts and remember the last HTTP status (never reads the body).
function instrument(fetchImpl) {
  const info = { attempts: 0, lastStatus: null, threw: false };
  const wrapped = async (...args) => {
    info.attempts += 1;
    try {
      const res = await fetchImpl(...args);
      info.lastStatus = res.status;
      return res;
    } catch (err) {
      info.threw = true;
      throw err;
    }
  };
  return { wrapped, info };
}

// Runs getLlmInsights once, capturing its log lines (reasons only, never model text) and timing it.
async function measureLlmCall(text, options) {
  const { wrapped, info } = instrument(options.fetchImpl);
  const captured = [];
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = (...args) => captured.push(args.join(' '));
  console.warn = () => {};

  const started = performance.now();
  let result;
  try {
    result = await getLlmInsights(text, { ...options, fetchImpl: wrapped });
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
  const latencyMs = performance.now() - started;

  const rejected = captured.find((line) => line.startsWith('Groq insights rejected:'));
  const reason = rejected ? rejected.replace('Groq insights rejected:', '').trim() : '';

  let outcome = 'valid';
  let detail = '';
  if (!result) {
    if (info.threw) {
      outcome = 'network_error';
    } else if (info.lastStatus !== null && info.lastStatus !== 200) {
      outcome = 'http_error';
      detail = String(info.lastStatus);
    } else {
      outcome = 'invalid_output';
      detail = reason;
    }
  }
  return { outcome, detail, attempts: info.attempts, latencyMs, insights: result };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// ---------- run ----------
async function main() {
  const rows = [];
  for (const sample of samples) {
    const cleaned = cleanText(sample.text);
    const ruleScore = analyzeEngagement(cleaned).scores.overall;
    const scenario = MOCK_SCENARIOS[sample.id];
    const llm = await measureLlmCall(cleaned, {
      apiKey: 'mock-key',
      fetchImpl: makeStubFetch(scenario ? scenario() : []),
      sleep: async () => {}, // no real waiting between retry attempts
    });
    rows.push({ sample, ruleScore, ...llm });
  }

  const valid = rows.filter((r) => r.outcome === 'valid').length;
  const counts = {};
  rows.forEach((r) => { counts[r.outcome] = (counts[r.outcome] || 0) + 1; });
  const latencies = rows.map((r) => r.latencyMs);
  const fmt = (n) => n.toFixed(1);

  console.log('# Evaluation run: MOCK mode\n');
  console.log('> MOCK MODE: no network and no Groq call. The LLM replies are scripted fakes, so the');
  console.log('> counts and latencies below describe this test harness, NOT the model.\n');
  console.log('| id | category | rule-based score | LLM outcome | attempts | latency (ms) |');
  console.log('|---|---|---|---|---|---|');
  for (const r of rows) {
    const outcome = r.detail ? `${r.outcome} (${r.detail})` : r.outcome;
    console.log(`| ${r.sample.id} | ${r.sample.category} | ${r.ruleScore} | ${outcome} | ${r.attempts} | ${fmt(r.latencyMs)} |`);
  }
  console.log('\n## Machine-checkable results');
  console.log(`- Schema-valid LLM outputs: ${valid}/${rows.length} (${((valid / rows.length) * 100).toFixed(1)}%). This measures format validity, not answer quality or "AI accuracy".`);
  console.log(`- Outcomes: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`- Latency (mock stub, not model latency): median ${fmt(median(latencies))} ms, max ${fmt(Math.max(...latencies))} ms`);
  console.log('\n## Human relevance review');
  console.log('- Not part of this run. Subjective quality can only be judged by reading real model outputs.');
}

main().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});