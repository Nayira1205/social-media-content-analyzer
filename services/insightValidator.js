const REQUIRED_FIELDS = ['tone', 'platformFit', 'rewrittenOpener', 'topSuggestion'];

// Generous limits: real answers I saw were well under these. Anything longer is
// treated as a bad response (the app then falls back to rule-based results only).
const MAX_LENGTHS = {
  tone: 100,
  platformFit: 600,
  rewrittenOpener: 300,
  topSuggestion: 600,
};

// Checks that the parsed LLM output has the four string fields the UI expects.
// Returns { valid, value, errors }. On failure `value` is null so the caller can fall back.
function validateInsights(candidate) {
  if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { valid: false, value: null, errors: ['response is not a JSON object'] };
  }

  const value = {};
  const errors = [];

  for (const field of REQUIRED_FIELDS) {
    const raw = candidate[field];
    if (typeof raw !== 'string') {
      errors.push(`${field} is missing or not a string`);
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      errors.push(`${field} is empty`);
    } else if (trimmed.length > MAX_LENGTHS[field]) {
      errors.push(`${field} is too long (max ${MAX_LENGTHS[field]} characters)`);
    } else {
      value[field] = trimmed;
    }
  }

  if (errors.length > 0) {
    return { valid: false, value: null, errors };
  }
  return { valid: true, value, errors: [] };
}

// Turns the raw text from the model into validated insights. Never throws.
// Error messages describe the problem only; they never echo the model's text.
function parseInsights(rawContent) {
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return { valid: false, value: null, errors: ['response content is empty'] };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawContent.replace(/```json|```/g, '').trim());
  } catch {
    return { valid: false, value: null, errors: ['response is not valid JSON'] };
  }

  return validateInsights(parsed);
}

module.exports = { validateInsights, parseInsights, REQUIRED_FIELDS, MAX_LENGTHS };