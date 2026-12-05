const Tesseract = require('tesseract.js');

async function recognizeImageBuffer(buffer) {
  const { data } = await Tesseract.recognize(buffer, 'eng', {
    logger: () => {}, // suppresses Tesseract's verbose per-tile progress logs
  });
  return { text: data.text.trim(), confidence: data.confidence }; // confidence: 0-100 mean from Tesseract
}

module.exports = { recognizeImageBuffer };