require('dotenv').config();

const express = require('express');
const multer = require('multer');
const { extractFromPdf } = require('./services/pdfExtractor');
const { recognizeImageBuffer } = require('./services/ocrExtractor');
const { analyzeEngagement } = require('./services/engagementAnalyzer');
const { cleanText } = require('./services/textCleaner');
const { assessOcrQuality } = require('./services/ocrQuality');
const { getLlmInsights } = require('./services/llmSuggestions');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB — generous for a scanned page/PDF, small enough to fail fast
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_SIZE } });

app.post('/api/analyze', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  try {
    let extractedText;
    let pageCount = 1;
    let ocr = null; // set only for image uploads

    if (req.file.mimetype === 'application/pdf') {
      const result = await extractFromPdf(req.file.buffer);
      extractedText = result.text;
      pageCount = result.pageCount;
    } else if (['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(req.file.mimetype)) {
      ocr = await recognizeImageBuffer(req.file.buffer);
      extractedText = ocr.text;
    } else {
      return res.status(415).json({ error: `Unsupported file type: ${req.file.mimetype}` });
    }

    extractedText = cleanText(extractedText); // tidy whitespace/control chars; keeps emojis, #, @, newlines

    if (!extractedText) {
      return res.status(422).json({ error: 'No readable text was found in this file. Try a clearer scan or a text-based PDF.' });
    }

    const engagement = analyzeEngagement(extractedText);
    const warnings = [];
    if (ocr) {
      const quality = assessOcrQuality({ text: extractedText, confidence: ocr.confidence });
      if (quality.lowQuality) {
        console.warn('OCR quality warning:', quality.reasons.join('; '));
        warnings.push('The text extracted from this image may be inaccurate. Please double-check it before relying on the results.');
      }
    }
    const llmInsights = await getLlmInsights(extractedText);

    res.json({
      filename: req.file.originalname,
      extractedText,
      pageCount,
      engagement,
      llmInsights,     
      warnings,

    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process the file.' });
  }
});

// Handles multer errors (e.g. file too large) so the client gets clean JSON, not a stack trace
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `File is too large. Max size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.` });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});