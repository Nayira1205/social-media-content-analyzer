const test = require('node:test');
const assert = require('node:assert/strict');
const { parseInsights } = require('../services/insightValidator');

const GOOD = {
  tone: 'motivational',
  platformFit: 'Instagram works well for short punchy captions.',
  rewrittenOpener: 'Stop making these 3 morning mistakes.',
  topSuggestion: 'Add a surprising statistic to hook readers.',
};

test('parses and validates a clean JSON string', () => {
  const result = parseInsights(JSON.stringify(GOOD));
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, GOOD);
});

test('accepts JSON wrapped in markdown code fences', () => {
  const fenced = '```json\n' + JSON.stringify(GOOD) + '\n```';
  assert.equal(parseInsights(fenced).valid, true);
});

test('rejects empty or missing content', () => {
  for (const empty of ['', '   \n', undefined, null]) {
    const result = parseInsights(empty);
    assert.equal(result.valid, false);
    assert.equal(result.value, null);
    assert.match(result.errors[0], /empty/);
  }
});

test('rejects malformed JSON without throwing', () => {
  for (const bad of ['{"tone": "calm"', 'Sure! Here is your analysis:', '{tone: calm}']) {
    const result = parseInsights(bad);
    assert.equal(result.valid, false);
    assert.match(result.errors[0], /not valid JSON/);
  }
});

test('rejects JSON that parses but is not an object', () => {
  for (const notObject of ['"just a string"', '[1, 2, 3]', 'null', '42']) {
    assert.equal(parseInsights(notObject).valid, false);
  }
});

test('rejects valid JSON with a missing field and names it', () => {
  const { tone, ...incomplete } = GOOD;
  const result = parseInsights(JSON.stringify(incomplete));
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /tone/);
});

test('error messages never echo the model text', () => {
  const result = parseInsights('secret-token-123 is not json');
  assert.equal(result.valid, false);
  assert.equal(JSON.stringify(result.errors).includes('secret-token-123'), false);
});