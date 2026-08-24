const express = require('express');
const multer = require('multer');
const { extractFromPdf } = require('./services/pdfExtractor');
const { recognizeImageBuffer } = require('./services/ocrExtractor');
const { analyzeEngagement } = require('./services/engagementAnalyzer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

const upload = multer({ storage: multer.memoryStorage() });

app.post('/api/analyze', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  try {
    let extractedText;
    let pageCount = 1;

    if (req.file.mimetype === 'application/pdf') {
      const result = await extractFromPdf(req.file.buffer);
      extractedText = result.text;
      pageCount = result.pageCount;
    } else if (['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(req.file.mimetype)) {
      extractedText = await recognizeImageBuffer(req.file.buffer);
    } else {
      return res.status(415).json({ error: `Unsupported file type: ${req.file.mimetype}` });
    }

    const engagement = analyzeEngagement(extractedText);

    res.json({
      filename: req.file.originalname,
      extractedText,
      pageCount,
      engagement,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process the file.' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});