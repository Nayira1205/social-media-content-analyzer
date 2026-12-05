// Conservative cleanup: tidy whitespace and drop control characters, nothing else.
// It never touches letters, digits, punctuation, #, @, emojis, or the single newlines
// and blank lines that separate lines and paragraphs.
function cleanText(input) {
    if (typeof input !== 'string') return '';
  
    return input
      .replace(/\r\n?/g, '\n') // Windows / old-Mac line endings -> \n
      .replace(/[\u000B\u000C]/g, '\n') // vertical tab and form feed act as line breaks
      .replace(/[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/g, '') // other control characters (keeps \t and \n)
      .replace(/ {2,}/g, ' ') // repeated spaces -> one space
      .replace(/[ \t]+$/gm, '') // trailing spaces/tabs at the end of each line
      .replace(/\n{3,}/g, '\n\n') // 3+ newlines -> one blank line
      .trim();
  }
  
  module.exports = { cleanText };