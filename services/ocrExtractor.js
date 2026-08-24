const Tesseract = require('tesseract.js');

async function recognizeImageBuffer(buffer) {
  const { data } = await Tesseract.recognize(buffer, 'eng', {
    logger: () => {}, // suppresses Tesseract's verbose per-tile progress logs
  });
  return data.text.trim();
}

module.exports = { recognizeImageBuffer };