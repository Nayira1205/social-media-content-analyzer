// Informational check for likely-poor OCR text. It never blocks analysis.
// Thresholds come from measurements: a clean image scored OCR confidence 95 and a
// gibberish image scored 31 (only two samples, so treat 50 as a starting value).
const MIN_CHARS_TO_ASSESS = 15; // shorter posts are never judged, so short valid posts are safe
const LOW_CONFIDENCE = 50;
const MIN_LETTER_TOKENS = 6;
const MAX_WORD_LIKE_RATIO = 0.3; // share of letter-tokens that contain a run of 3+ letters
const MIN_NOISE_RATIO = 0.08; // share of characters that are stray symbols

const URL_RE = /(?:https?:\/\/|www\.)\S+/giu;
// Symbols that are common in OCR garbage but rare in real posts.
// Emojis, #, @, _ and ordinary punctuation are deliberately NOT in this set.
const NOISE_RE = /[|\\[\]{}<>~^=§¦\uFFFD]/gu;

function assessOcrQuality({ text, confidence } = {}) {
  const fine = { lowQuality: false, reasons: [] };
  if (typeof text !== 'string') return fine;

  const withoutUrls = text.replace(URL_RE, ' '); // URLs legitimately contain _ = ~
  const compact = withoutUrls.replace(/\s+/g, '');
  const charCount = Array.from(compact).length;
  if (charCount < MIN_CHARS_TO_ASSESS) return fine;

  const reasons = [];

  if (typeof confidence === 'number' && confidence < LOW_CONFIDENCE) {
    reasons.push('low OCR confidence');
  }

  const noiseRatio = (compact.match(NOISE_RE) || []).length / charCount;
  const letterTokens = withoutUrls.split(/\s+/).filter((t) => /\p{L}/u.test(t)); // emoji-only tokens ignored
  const wordLike = letterTokens.filter((t) => /\p{L}{3,}/u.test(t));
  if (
    letterTokens.length >= MIN_LETTER_TOKENS
    && wordLike.length / letterTokens.length < MAX_WORD_LIKE_RATIO
    && noiseRatio >= MIN_NOISE_RATIO
  ) {
    reasons.push('mostly short fragments and stray symbols');
  }

  return { lowQuality: reasons.length > 0, reasons };
}

module.exports = { assessOcrQuality };
