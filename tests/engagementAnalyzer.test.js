const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeEngagement } = require('../services/engagementAnalyzer');

// Same post I used for the manual PDF baseline (without the "-- 1 of 1 --" marker).
const BASELINE_POST = [
  'Are you making these 3 common mistakes with your morning routine?',
  'Most people skip the one habit that actually changes their day.',
  'Start small, stay consistent, and track your progress.',
  'Comment below with your best tip and follow for more daily ideas.',
  '#productivity #habits #mindset',
].join('\n');

test('baseline post scores 95/100 with the expected category scores', () => {
  const result = analyzeEngagement(BASELINE_POST);

  assert.equal(result.scores.overall, 95);
  assert.deepEqual(result.scores.categories, {
    hook: 20, length: 20, cta: 20, hashtags: 20, tone: 15,
  });
  assert.equal(result.metrics.wordCount, 45);
  assert.equal(result.metrics.hashtagCount, 3);
  assert.equal(result.metrics.emojiCount, 0);
});

test('OCR-style text with extra blank lines gets the same score', () => {
  const ocrStyle = BASELINE_POST.replace('day.\n', 'day.\n\n').replace('progress.\n', 'progress.\n\n');
  const result = analyzeEngagement(ocrStyle);

  assert.equal(result.scores.overall, 95);
});