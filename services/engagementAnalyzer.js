const HASHTAG_RE = /#\w+/g;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
const CTA_KEYWORDS = [
  'click', 'link in bio', 'comment', 'share', 'follow', 'subscribe',
  'sign up', 'learn more', 'shop now', 'dm us', 'tag a friend', 'swipe up',
];

function countMatches(re, text) {
  return (text.match(re) || []).length;
}

function firstSentence(text) {
  const match = text.match(/[^.!?\n]+[.!?]?/);
  return match ? match[0].trim() : text.slice(0, 80).trim();
}

function analyzeEngagement(text) {
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const hashtagCount = countMatches(HASHTAG_RE, text);
  const emojiCount = countMatches(EMOJI_RE, text);
  const opener = firstSentence(text);
  const hasQuestionOpener = /\?\s*$/.test(opener);
  const hasCTA = CTA_KEYWORDS.some((kw) => text.toLowerCase().includes(kw));
  const sentenceCount = countMatches(/[.!?]+/g, text) || 1;
  const avgSentenceLength = Math.round(wordCount / sentenceCount);

  const suggestions = [];

  if (wordCount > 220) {
    suggestions.push({
      category: 'Length',
      suggestion: `Post is ${wordCount} words — trim to under ~150 words for feed posts, or split into a thread.`,
    });
  } else if (wordCount < 15) {
    suggestions.push({
      category: 'Length',
      suggestion: `Only ${wordCount} words — very short posts underperform unless paired with a strong image.`,
    });
  }

  if (hashtagCount === 0) {
    suggestions.push({
      category: 'Discoverability',
      suggestion: 'No hashtags found. Add 3-5 relevant ones to improve discoverability.',
    });
  } else if (hashtagCount > 10) {
    suggestions.push({
      category: 'Discoverability',
      suggestion: `${hashtagCount} hashtags is a lot — narrow to 5-8 highly relevant ones to avoid looking spammy.`,
    });
  }

  if (!hasQuestionOpener) {
    suggestions.push({
      category: 'Hook',
      suggestion: `Your opener is a statement: "${opener}". Consider rephrasing as a question to invite comments.`,
    });
  }

  if (!hasCTA) {
    suggestions.push({
      category: 'Call to action',
      suggestion: 'No clear call-to-action found. Add one like "Comment below" or "Share with someone who needs this".',
    });
  }

  if (emojiCount === 0) {
    suggestions.push({
      category: 'Tone',
      suggestion: 'No emojis detected — a couple can improve scannability and warmth.',
    });
  }

  if (avgSentenceLength > 25) {
    suggestions.push({
      category: 'Readability',
      suggestion: 'Average sentence length is high — break long sentences up for easier mobile reading.',
    });
  }

  const scores = scoreCategories({
    wordCount, hashtagCount, emojiCount, avgSentenceLength, hasQuestionOpener, hasCTA,
  });

  return {
    metrics: { wordCount, hashtagCount, emojiCount, avgSentenceLength },
    suggestions,
    scores,
  };
}

// Each category is worth 20 points. Deductions map directly to the same
// checks used above for suggestions, so the score and the advice always agree.
function scoreCategories({ wordCount, hashtagCount, emojiCount, avgSentenceLength, hasQuestionOpener, hasCTA }) {
  let hook = hasQuestionOpener ? 20 : 12;

  let length = 20;
  if (wordCount > 220 || wordCount < 15) length = 10;
  if (wordCount > 400 || wordCount < 5) length = 5;

  let cta = hasCTA ? 20 : 8;

  let hashtags = 20;
  if (hashtagCount === 0) hashtags = 12;
  if (hashtagCount > 10) hashtags = 10;

  let tone = 20;
  if (emojiCount === 0) tone -= 5;
  if (avgSentenceLength > 25) tone -= 5;

  const categories = { hook, length, cta, hashtags, tone };
  const overall = Object.values(categories).reduce((sum, v) => sum + v, 0);

  return { overall, categories };
}

module.exports = { analyzeEngagement };