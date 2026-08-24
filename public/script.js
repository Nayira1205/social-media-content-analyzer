const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const browseBtn = document.getElementById('browseBtn');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loadingText');
const errorBox = document.getElementById('error');
const results = document.getElementById('results');
const extractedTextEl = document.getElementById('extractedText');
const suggestionsEl = document.getElementById('suggestions');
const llmInsightsEl = document.getElementById('llmInsights');
const scoreSectionEl = document.getElementById('scoreSection');

const ACCEPTED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // must match server.js MAX_FILE_SIZE

const CATEGORY_LABELS = { hook: 'Hook', length: 'Length', cta: 'Call to action', hashtags: 'Hashtags', tone: 'Tone' };

// category scores are out of 20, overall is out of 100 — same thresholds scaled 5x
function tierForScore(value, max) {
  const pct = value / max;
  if (pct >= 0.8) return 'tier-good';
  if (pct >= 0.5) return 'tier-warn';
  return 'tier-bad';
}

// Suggestion text embeds the extracted document's own opening line, and LLM insights are
// derived from that same text — both are rendered via innerHTML below, so they must be
// escaped first to avoid injecting markup from an uploaded file's content.
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

browseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleFile(e.target.files[0]);
});

['dragenter', 'dragover'].forEach(evt =>
  dropZone.addEventListener(evt, (e) => { e.preventDefault(); dropZone.classList.add('drag-active'); })
);
['dragleave', 'drop'].forEach(evt =>
  dropZone.addEventListener(evt, (e) => { e.preventDefault(); dropZone.classList.remove('drag-active'); })
);
dropZone.addEventListener('drop', (e) => {
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

function validateFile(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported file type. Please upload a PDF, PNG, JPG, or WEBP.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return `File is too large. Max size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.`;
  }
  if (file.size === 0) {
    return 'This file is empty.';
  }
  return null;
}

async function handleFile(file) {
  const validationError = validateFile(file);
  if (validationError) {
    errorBox.textContent = validationError;
    errorBox.classList.remove('hidden');
    results.classList.add('hidden');
    return;
  }

  errorBox.classList.add('hidden');
  results.classList.add('hidden');
  loading.classList.remove('hidden');
  loadingText.textContent = file.type === 'application/pdf' ? 'Extracting text from PDF…' : 'Running OCR on image…';

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Something went wrong.');

    loadingText.textContent = 'Analyzing content…';

    extractedTextEl.textContent = data.extractedText;
    renderScore(data.engagement.scores);
    suggestionsEl.innerHTML = data.engagement.suggestions
      .map(s => `<div class="suggestion"><strong>${escapeHtml(s.category)}:</strong> ${escapeHtml(s.suggestion)}</div>`)
      .join('') || '<p class="muted">No major issues found — this post is in good shape.</p>';

    renderLlmInsights(data.llmInsights);

    results.classList.remove('hidden');
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.classList.remove('hidden');
  } finally {
    loading.classList.add('hidden');
  }
}

function renderScore(scores) {
  const overallTier = tierForScore(scores.overall, 100);
  const rows = Object.entries(scores.categories)
    .map(([key, val]) => {
      const tier = tierForScore(val, 20);
      const pct = Math.round((val / 20) * 100);
      return `
        <div class="score-row">
          <span class="score-label">${CATEGORY_LABELS[key] || key}</span>
          <span class="meter"><span class="meter-fill ${tier}" style="width:${pct}%"></span></span>
          <span class="score-value">${val}/20</span>
        </div>`;
    })
    .join('');

  scoreSectionEl.innerHTML = `
    <div class="score-overall ${overallTier}">${scores.overall}<span>/100</span></div>
    <div class="score-breakdown">${rows}</div>
  `;
}

function renderLlmInsights(insights) {
  if (!insights) {
    llmInsightsEl.innerHTML = '<p class="muted">AI insights are temporarily unavailable. You can still use the content analysis and suggestions above.</p>';
    return;
  }

  llmInsightsEl.innerHTML = `
    <div class="insight"><strong>Tone:</strong> ${escapeHtml(insights.tone)}</div>
    <div class="insight"><strong>Best-fit platform:</strong> ${escapeHtml(insights.platformFit)}</div>
    <div class="insight"><strong>Suggested opener:</strong> ${escapeHtml(insights.rewrittenOpener)}</div>
    <div class="insight top"><strong>Top suggestion:</strong> ${escapeHtml(insights.topSuggestion)}</div>
  `;
}