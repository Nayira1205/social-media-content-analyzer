const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText } = require('../services/textCleaner');
const { analyzeEngagement } = require('../services/engagementAnalyzer');

const BASELINE_POST = [
  'Are you making these 3 common mistakes with your morning routine?',
  'Most people skip the one habit that actually changes their day.',
  'Start small, stay consistent, and track your progress.',
  'Comment below with your best tip and follow for more daily ideas.',
  '#productivity #habits #mindset',
].join('\n');

test('leaves already-clean text unchanged', () => {
  assert.equal(cleanText(BASELINE_POST), BASELINE_POST);
});

test('collapses repeated spaces and trims trailing spaces but keeps single newlines', () => {
  assert.equal(cleanText('Hello    world   \nSecond   line  '), 'Hello world\nSecond line');
});

test('keeps one blank line between paragraphs and collapses longer gaps', () => {
  assert.equal(cleanText('Para one.\n\nPara two.'), 'Para one.\n\nPara two.');
  assert.equal(cleanText('Para one.\n\n\n\n\nPara two.'), 'Para one.\n\nPara two.');
  assert.equal(cleanText('Para one.\n   \n  \nPara two.'), 'Para one.\n\nPara two.');
});

test('normalises Windows and old-Mac line endings', () => {
  assert.equal(cleanText('one\r\ntwo\rthree'), 'one\ntwo\nthree');
});

test('strips control characters but keeps tabs and newlines', () => {
  assert.equal(cleanText('a\u0000b\u0007c\td\ne\u007Ff'), 'abc\td\nef');
});

test('treats a form feed as a line break instead of gluing words together', () => {
  assert.equal(cleanText('end of page\fnext page'), 'end of page\nnext page');
});

test('preserves hashtags, mentions, punctuation, non-Latin letters and emojis', () => {
  const rich = '🚀 Launch day!! @user_1 #भारत #AI… "quoted" — 👨‍👩‍👧 ❤️ ✨ café';
  assert.equal(cleanText(rich), rich);
  assert.equal(analyzeEngagement(cleanText(rich)).metrics.emojiCount,
    analyzeEngagement(rich).metrics.emojiCount);
});

test('returns an empty string for non-string input', () => {
  for (const bad of [undefined, null, 42, {}]) {
    assert.equal(cleanText(bad), '');
  }
});

test('whitespace-only differences do not change the score', () => {
  const messy = '  Are you making these 3 common mistakes with your morning routine?   \n\n\n\n'
    + 'Most people skip the one habit that actually changes their day.\n'
    + 'Start small,   stay consistent, and track your progress.\n\n\n'
    + 'Comment below with your best tip and follow for more daily ideas.\n'
    + '#productivity #habits #mindset  \n\n';
  const before = analyzeEngagement(messy);
  const after = analyzeEngagement(cleanText(messy));
  assert.deepEqual(after.scores, before.scores);
  assert.deepEqual(after.metrics, before.metrics);
});

test('preserves URLs, including query strings, fragments and underscores', () => {
    const withUrl = 'Read more: https://example.com/a_b?x=1&y=2#top and www.site.org/path_name\nDM @sam_k #news_today';
    assert.equal(cleanText(withUrl), withUrl);
  });