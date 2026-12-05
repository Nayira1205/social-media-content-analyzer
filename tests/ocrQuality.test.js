const test = require('node:test');
const assert = require('node:assert/strict');
const { assessOcrQuality } = require('../services/ocrQuality');

const CLEAN_POST = [
  'Are you making these 3 common mistakes with your morning routine?',
  'Most people skip the one habit that actually changes their day.',
  '',
  'Start small, stay consistent, and track your progress.',
  '',
  'Comment below with your best tip and follow for more daily ideas.',
  '#productivity #habits #mindset',
].join('\n');

// Real output from my gibberish test image (OCR confidence 31).
const BAD_OCR = [
  '[I DE',
  'v1) [ . |. == 3 FE l',
  '1 | a Al Lh li',
  'g EY (SE A',
  '4 i \\ : 18 bl io',
  'a h al I 5 = We 2',
  '~ dE i i pe',
  '— CE = if of (§ 3 =',
  'Se JACM Se 7',
  'pe WEL SAN am —',
  '“(p= )',
  'LNT Rl WE See CO) ——',
  'a= = ) ——— f',
].join('\n');

test('does not warn for the clean OCR sample (confidence 95)', () => {
  assert.deepEqual(assessOcrQuality({ text: CLEAN_POST, confidence: 95 }), { lowQuality: false, reasons: [] });
});

test('does not warn when confidence is unavailable and the text looks normal', () => {
  assert.equal(assessOcrQuality({ text: CLEAN_POST }).lowQuality, false);
  assert.equal(assessOcrQuality({ text: CLEAN_POST, confidence: null }).lowQuality, false);
});

test('warns for the real gibberish OCR sample (confidence 31)', () => {
  const result = assessOcrQuality({ text: BAD_OCR, confidence: 31 });
  assert.equal(result.lowQuality, true);
  assert.equal(result.reasons.length, 2);
});

test('still warns about gibberish text when confidence is unavailable', () => {
  const result = assessOcrQuality({ text: BAD_OCR });
  assert.equal(result.lowQuality, true);
  assert.deepEqual(result.reasons, ['mostly short fragments and stray symbols']);
});

test('warns on very low confidence even if the text looks readable', () => {
  const result = assessOcrQuality({ text: CLEAN_POST, confidence: 40 });
  assert.equal(result.lowQuality, true);
  assert.deepEqual(result.reasons, ['low OCR confidence']);
});

test('never judges short legitimate posts, even with low confidence', () => {
  for (const short of ['Happy Diwali! 🪔', 'New blog is live 🎉', 'ok 👍', '🔥🔥🔥']) {
    assert.equal(assessOcrQuality({ text: short, confidence: 20 }).lowQuality, false);
  }
});

test('does not treat emojis as noise', () => {
  const emojiPost = '🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥 🔥';
  assert.equal(assessOcrQuality({ text: emojiPost }).lowQuality, false);
  assert.equal(assessOcrQuality({ text: 'Launch day 🚀🎉✨ so excited 😍🙌 see you there 👋🔥' }).lowQuality, false);
});

test('does not warn for texting slang', () => {
  assert.equal(assessOcrQuality({ text: 'ur gr8 2 b ok 4 u me & we r so up w/ it' }).lowQuality, false);
});

test('ignores URLs, underscores, mentions and hashtags', () => {
  const post = 'Read more: https://example.com/a_b?x=1&y=2#top @sam_k #news_today';
  assert.equal(assessOcrQuality({ text: post }).lowQuality, false);
});

test('handles missing or non-string input without throwing', () => {
  assert.equal(assessOcrQuality().lowQuality, false);
  assert.equal(assessOcrQuality({ text: null, confidence: 10 }).lowQuality, false);
});