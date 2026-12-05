// Lightweight evaluation of the LLM step. MOCK mode by default (no network, no Groq); --live uses the real API.
// Run with: npm run eval   |   live: node eval/run-eval.js --live --out eval/report-live.md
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

// ---------- live mode ----------
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function prepareLive() {
  require('dotenv').config({ quiet: true }); // loads GROQ_API_KEY from .env; the key is never printed
  if (!process.env.GROQ_API_KEY) {
    console.error('GROQ_API_KEY is not set (check your .env). Live evaluation cancelled.');
    process.exit(1);
  }
  console.error('WARNING: LIVE MODE. This sends the synthetic sample posts to the real Groq API');
  console.error(`using your configured key: ${samples.length} requests, up to ${samples.length * 2} if retries trigger.`);
  console.error('It may consume quota. Press Ctrl+C within 5 seconds to cancel.');
  await pause(5000);
}

// ---------- report ----------
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

function renderReport(rows) {
  const valid = rows.filter((r) => r.outcome === 'valid').length;
  const counts = {};
  rows.forEach((r) => { counts[r.outcome] = (counts[r.outcome] || 0) + 1; });
  const latencies = rows.map((r) => r.latencyMs);
  const fmt = (n) => n.toFixed(1);
  const lines = [];
  const add = (line = '') => lines.push(line);

  add(`# SocialPostLens LLM evaluation: ${LIVE ? 'LIVE' : 'MOCK'} run`);
  add();
  add(`- Date: ${new Date().toISOString().slice(0, 10)}`);
  add(`- Node: ${process.version}`);
  add(`- Samples: ${rows.length} synthetic posts from eval/samples.json, one run each`);
  if (LIVE) {
    add('- Model: as configured in services/llmSuggestions.js (real Groq API)');
  } else {
    add();
    add('> MOCK MODE: no network and no Groq call. The LLM replies are scripted fakes, so the');
    add('> counts and latencies below describe this test harness, NOT the model.');
  }
  add();
  add('| id | category | rule-based score | LLM outcome | attempts | latency (ms) |');
  add('|---|---|---|---|---|---|');
  for (const r of rows) {
    const outcome = r.detail ? `${r.outcome} (${r.detail})` : r.outcome;
    add(`| ${r.sample.id} | ${r.sample.category} | ${r.ruleScore} | ${outcome} | ${r.attempts} | ${fmt(r.latencyMs)} |`);
  }

  add();
  add('## Machine-checkable results');
  add(`- Schema-valid LLM outputs: ${valid}/${rows.length} (${((valid / rows.length) * 100).toFixed(1)}%). This measures format validity, not answer quality or "AI accuracy".`);
  add(`- Outcomes: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  add(`- Latency ${LIVE ? '(includes the retry wait when attempts = 2)' : '(mock stub, not model latency)'}: min ${fmt(Math.min(...latencies))} ms, median ${fmt(median(latencies))} ms, max ${fmt(Math.max(...latencies))} ms`);

  add();
  add('## Limitations');
  add('- Only 8 synthetic posts and a single run each, so this is a smoke test, not a benchmark.');
  add('- Latency depends on network conditions and Groq load at the time of the run.');
  add('- Schema validity says nothing about whether the advice is good.');

  add();
  add('## Human relevance review');
  if (!LIVE) {
    add('- Not part of this run. Subjective quality can only be judged by reading real model outputs.');
  } else {
    add('This part is subjective and filled in by hand. Nothing below is computed.');
    add();
    for (const r of rows.filter((row) => row.insights)) {
      add(`### ${r.sample.id} (${r.sample.category})`);
      add(`- Tone: ${oneLine(r.insights.tone)}`);
      add(`- Best-fit platform: ${oneLine(r.insights.platformFit)}`);
      add(`- Suggested opener: ${oneLine(r.insights.rewrittenOpener)}`);
      add(`- Top suggestion: ${oneLine(r.insights.topSuggestion)}`);
      add();
    }
    add('Scores: 1 = poor, 5 = very good. Fill in after reading the outputs above.');
    add();
    add('| id | tone fits the post | platform advice sensible | opener improves the original | suggestion actionable | notes |');
    add('|---|---|---|---|---|---|');
    for (const r of rows) add(`| ${r.sample.id} | | | | | |`);
  }
  return lines.join('\n');
}

// ---------- run ----------
async function main() {
  if (LIVE) await prepareLive();

  const rows = [];
  for (const sample of samples) {
    const cleaned = cleanText(sample.text);
    const ruleScore = analyzeEngagement(cleaned).scores.overall;
    const options = LIVE
      ? { apiKey: process.env.GROQ_API_KEY, fetchImpl: require('node-fetch') }
      : {
        apiKey: 'mock-key',
        fetchImpl: makeStubFetch(MOCK_SCENARIOS[sample.id] ? MOCK_SCENARIOS[sample.id]() : []),
        sleep: async () => {}, // no real waiting between retry attempts
      };
    const llm = await measureLlmCall(cleaned, options);
    rows.push({ sample, ruleScore, ...llm });
    if (LIVE) process.stderr.write(`  ${sample.id}: ${llm.outcome}\n`);
  }

  const report = renderReport(rows);
  console.log(report);

  if (OUT_PATH) {
    try {
      fs.writeFileSync(OUT_PATH, `${report}\n`, { flag: 'wx' }); // 'wx' = never overwrite an existing report
      console.error(`Report written to ${OUT_PATH}`);
    } catch (err) {
      console.error(`Could not write ${OUT_PATH}: ${err.code === 'EEXIST' ? 'file already exists (not overwritten)' : err.message}`);
      process.exitCode = 1;
    }
  }
}

main().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});