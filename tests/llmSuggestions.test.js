const test = require('node:test');
const assert = require('node:assert/strict');
const { getLlmInsights, getRetryDelayMs } = require('../services/llmSuggestions');

const GOOD = {
  tone: 'motivational',
  platformFit: 'Instagram works well for short punchy captions.',
  rewrittenOpener: 'Stop making these 3 morning mistakes.',
  topSuggestion: 'Add a surprising statistic to hook readers.',
};

// A fake Groq HTTP response. Only the parts getLlmInsights uses.
function fakeResponse(status, body = {}, headers = {}) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name) => headers[name.toLowerCase()] ?? null },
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
    if (next === undefined) throw new Error('stubFetch: no more responses queued');
    if (next instanceof Error) throw next;
    return next;
  };
  fn.calls = calls;
  return fn;
}

// Always passes a stub fetch and a fake key, so no test can reach the real Groq API.
// The default sleep is instant, so tests never really wait.
function run(fetchImpl, options = {}) {
    return getLlmInsights('some post text', {
      fetchImpl, apiKey: 'test-key', sleep: async () => {}, ...options,
    });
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
    t.mock.method(console, 'warn', () => {});
    await run(stubFetch(fakeResponse(500), fakeResponse(500)));
  const logged = JSON.stringify(errorLog.mock.calls.map((c) => c.arguments));
  assert.equal(logged.includes('SECRET_BODY_TEXT'), false);
});

// ---- bounded retry ----

test('retries once after a 429 and returns the insights', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const sleeps = [];
    const fetchImpl = stubFetch(fakeResponse(429), groqReply(JSON.stringify(GOOD)));
    const result = await run(fetchImpl, { sleep: async (ms) => { sleeps.push(ms); } });
    assert.deepEqual(result, GOOD);
    assert.equal(fetchImpl.calls.length, 2);
    assert.deepEqual(sleeps, [500]);
  });
  
  test('retries once after a 503 and returns the insights', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fetchImpl = stubFetch(fakeResponse(503), groqReply(JSON.stringify(GOOD)));
    assert.deepEqual(await run(fetchImpl), GOOD);
    assert.equal(fetchImpl.calls.length, 2);
  });
  
  test('gives up with null after the single retry also fails', async (t) => {
    t.mock.method(console, 'error', () => {});
    t.mock.method(console, 'warn', () => {});
    const fetchImpl = stubFetch(fakeResponse(429), fakeResponse(429), fakeResponse(429));
    assert.equal(await run(fetchImpl), null);
    assert.equal(fetchImpl.calls.length, 2); // never a third attempt
  });
  
  test('does not retry permanent client errors', async (t) => {
    t.mock.method(console, 'error', () => {});
    for (const status of [400, 401, 403]) {
      const sleeps = [];
      const fetchImpl = stubFetch(fakeResponse(status));
      assert.equal(await run(fetchImpl, { sleep: async (ms) => { sleeps.push(ms); } }), null);
      assert.equal(fetchImpl.calls.length, 1);
      assert.deepEqual(sleeps, []);
    }
  });
  
  test('waits for the Retry-After time when it is short enough', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const sleeps = [];
    const fetchImpl = stubFetch(
      fakeResponse(429, {}, { 'retry-after': '2' }),
      groqReply(JSON.stringify(GOOD)),
    );
    await run(fetchImpl, { sleep: async (ms) => { sleeps.push(ms); } });
    assert.deepEqual(sleeps, [2000]);
  });
  
  test('does not retry when Retry-After is too long to wait for', async (t) => {
    t.mock.method(console, 'error', () => {});
    const fetchImpl = stubFetch(fakeResponse(429, {}, { 'retry-after': '30' }));
    assert.equal(await run(fetchImpl), null);
    assert.equal(fetchImpl.calls.length, 1);
  });
  
  test('a timeout (AbortError) returns null and is not retried', async (t) => {
    t.mock.method(console, 'error', () => {});
    const abortError = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const fetchImpl = stubFetch(abortError, groqReply(JSON.stringify(GOOD)));
    assert.equal(await run(fetchImpl), null);
    assert.equal(fetchImpl.calls.length, 1);
  });
  
  // ---- getRetryDelayMs on its own ----
  
  test('getRetryDelayMs: retries only 429 and selected 5xx statuses', () => {
    for (const status of [429, 500, 502, 503, 504]) {
      assert.equal(getRetryDelayMs(fakeResponse(status), 0), 500);
    }
    for (const status of [400, 401, 403, 404, 501]) {
      assert.equal(getRetryDelayMs(fakeResponse(status), 0), null);
    }
  });
  
  test('getRetryDelayMs: ignores a Retry-After date it cannot parse', () => {
    const res = fakeResponse(503, {}, { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' });
    assert.equal(getRetryDelayMs(res, 0), 500);
  });
  
  test('getRetryDelayMs: skips the retry when the overall deadline is nearly used up', () => {
    assert.equal(getRetryDelayMs(fakeResponse(503), 9_500), null);
    assert.equal(getRetryDelayMs(fakeResponse(503), 8_000), 500);
  });