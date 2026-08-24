const fileInput = document.getElementById('fileInput');
const loading = document.getElementById('loading');
const errorBox = document.getElementById('error');
const results = document.getElementById('results');
const extractedTextEl = document.getElementById('extractedText');
const suggestionsEl = document.getElementById('suggestions');

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  errorBox.classList.add('hidden');
  results.classList.add('hidden');
  loading.classList.remove('hidden');

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Something went wrong.');

    extractedTextEl.textContent = data.extractedText;
    suggestionsEl.innerHTML = data.engagement.suggestions
      .map(s => `<div class="suggestion"><strong>${s.category}:</strong> ${s.suggestion}</div>`)
      .join('') || '<p>No major issues found!</p>';

    results.classList.remove('hidden');
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.classList.remove('hidden');
  } finally {
    loading.classList.add('hidden');
  }
});