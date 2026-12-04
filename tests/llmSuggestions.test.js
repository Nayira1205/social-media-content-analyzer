const test = require('node:test');
const assert = require('node:assert/strict');
const { getLlmInsights } = require('../services/llmSuggestions');

const GOOD = {
  tone: 'motivational',
  platformFit: 'Instagram works well for short punchy captions.',
  rewrittenOpener: 'Stop making these 3 morning mistakes.',
  topSuggestion: 'Add a surprising statistic to hook readers.',
};

// A fake Groq HTTP response. Only the parts getLlmInsights uses.
function fakeResponse(status, body = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => 'SECRET_BODY_TEXT',
  };
}

function groqReply(content) {
  return fakeResponse(200, { choices: [{ message: { content } }] });
}

// Builds a stub fetch that records calls and plays back the given responses in order.
function stubFetch(...responses) {
  const calls = [];
  const fn = async (url, options) => {
    calls.push({ url, options });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  fn.calls = calls;
  return fn;
}

// Always passes a stub fetch and a fake key, so no test can reach the real Groq API.
function run(fetchImpl, options = {}) {
  return getLlmInsights('some post text', { fetchImpl, apiKey: 'test-key', ...options });
}

test('returns validated insights on a good response', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fetchImpl = stubFetch(groqReply(JSON.stringify(GOOD)));
  const result = await run(fetchImpl);
  assert.deepEqual(result, GOOD);
  assert.equal(fetchImpl.calls.length, 1);
});

test('returns null and makes no request when there is no API key', async (t) => {
  t.mock.method(console, 'log', () => {});
  const fetchImpl = stubFetch();
  const result = await run(fetchImpl, { apiKey: '' });
  assert.equal(result, null);
  assert.equal(fetchImpl.calls.length, 0);
});

test('returns null on a 401 client error', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fetchImpl = stubFetch(fakeResponse(401));
  assert.equal(await run(fetchImpl), null);
});

test('returns null when the model returns malformed JSON', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fetchImpl = stubFetch(groqReply('Sure! Here is my analysis:'));
  assert.equal(await run(fetchImpl), null);
});

test('returns null when the JSON fails field validation', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fetchImpl = stubFetch(groqReply(JSON.stringify({ ...GOOD, tone: 42 })));
  assert.equal(await run(fetchImpl), null);
});

test('returns null when the network call itself fails', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fetchImpl = stubFetch(new Error('network down'));
  assert.equal(await run(fetchImpl), null);
});

test('does not log the response body of a failed call', async (t) => {
  const errorLog = t.mock.method(console, 'error', () => {});
  await run(stubFetch(fakeResponse(500)));
  const logged = JSON.stringify(errorLog.mock.calls.map((c) => c.arguments));
  assert.equal(logged.includes('SECRET_BODY_TEXT'), false);
});