const test = require('node:test');
const assert = require('node:assert/strict');
const { validateInsights, MAX_LENGTHS } = require('../services/insightValidator');

const GOOD = {
  tone: 'motivational',
  platformFit: 'Instagram works well for short punchy captions.',
  rewrittenOpener: 'Stop making these 3 morning mistakes.',
  topSuggestion: 'Add a surprising statistic to hook readers.',
};

test('accepts a complete, well-formed response', () => {
  const result = validateInsights(GOOD);
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, GOOD);
  assert.deepEqual(result.errors, []);
});

test('trims whitespace and drops unexpected extra fields', () => {
  const result = validateInsights({ ...GOOD, tone: '  calm  ', extra: 'ignore me' });
  assert.equal(result.valid, true);
  assert.equal(result.value.tone, 'calm');
  assert.equal('extra' in result.value, false);
});

test('rejects a response with a missing field and names it', () => {
  const { topSuggestion, ...incomplete } = GOOD;
  const result = validateInsights(incomplete);
  assert.equal(result.valid, false);
  assert.equal(result.value, null);
  assert.match(result.errors[0], /topSuggestion/);
});

test('rejects non-string and empty/whitespace-only fields', () => {
  assert.equal(validateInsights({ ...GOOD, tone: { mood: 'happy' } }).valid, false);
  assert.equal(validateInsights({ ...GOOD, platformFit: 42 }).valid, false);
  assert.equal(validateInsights({ ...GOOD, rewrittenOpener: '   ' }).valid, false);
});

test('rejects anything that is not a plain JSON object', () => {
  for (const bad of [null, undefined, 'text', 123, [GOOD]]) {
    assert.equal(validateInsights(bad).valid, false);
  }
});

test('rejects an overlong value instead of truncating it', () => {
  const tooLong = 'a'.repeat(MAX_LENGTHS.topSuggestion + 1);
  const result = validateInsights({ ...GOOD, topSuggestion: tooLong });
  assert.equal(result.valid, false);
  assert.equal(result.value, null);
  assert.match(result.errors[0], /topSuggestion is too long/);
});

test('accepts a value exactly at the maximum length', () => {
  const atLimit = 'a'.repeat(MAX_LENGTHS.tone);
  assert.equal(validateInsights({ ...GOOD, tone: atLimit }).valid, true);
});