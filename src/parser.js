const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Unescape standard backslash sequences inside a double-quoted dotenv value.
 * @param {string} raw
 * @returns {string}
 */
function unescapeDoubleQuoted(raw) {
  return raw.replace(/\\([nrt\\"'])/g, (_, ch) => {
    switch (ch) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      default:
        return ch;
    }
  });
}

/**
 * Strip an unquoted inline comment preceded by whitespace.
 * @param {string} raw
 * @returns {string}
 */
function stripInlineComment(raw) {
  const match = raw.match(/^(.*?)\s+#.*$/);
  return (match ? match[1] : raw).trim();
}

/**
 * Read a quoted value starting at the opening quote, spanning lines if needed.
 * @param {string[]} lines
 * @param {number} startIndex
 * @param {string} firstChunk
 * @param {string} quote
 * @returns {{ value: string, endIndex: number, comment: string, unterminated: boolean }}
 */
function readQuotedValue(lines, startIndex, firstChunk, quote) {
  let buffer = firstChunk.slice(1);
  let lineIdx = startIndex;

  while (lineIdx < lines.length) {
    let escaped = false;
    for (let i = 0; i < buffer.length; i += 1) {
      const ch = buffer[i];
      if (quote === '"' && ch === '\\' && !escaped) {
        escaped = true;
        continue;
      }
      if (ch === quote && !escaped) {
        const inner = buffer.slice(0, i);
        const remainder = buffer.slice(i + 1).trim();
        const comment = remainder.startsWith('#') ? remainder.slice(1).trim() : '';
        return {
          value: quote === '"' ? unescapeDoubleQuoted(inner) : inner,
          endIndex: lineIdx,
          comment,
          unterminated: false,
        };
      }
      escaped = false;
    }

    lineIdx += 1;
    if (lineIdx < lines.length) {
      buffer += `\n${lines[lineIdx]}`;
    }
  }

  return {
    value: buffer,
    endIndex: lines.length - 1,
    comment: '',
    unterminated: true,
  };
}

/**
 * Parse a .env format string into structured entries, a key-value map,
 * duplicate key reports, and syntax error reports.
 *
 * @param {string} content
 * @returns {{
 *   entries: Array<{ key: string, value: string, line: number, optional: boolean, rawLine: string }>,
 *   map: Record<string, string>,
 *   duplicates: Array<{ key: string, firstLine: number, duplicateLine: number }>,
 *   syntaxErrors: Array<{ line: number, message: string, rawLine: string }>
 * }}
 */
export function parseEnv(content) {
  const normalized = String(content ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const entries = [];
  const map = Object.create(null);
  const firstSeenLine = Object.create(null);
  const duplicates = [];
  const syntaxErrors = [];

  let pendingOptional = false;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    const lineNum = i + 1;

    if (!trimmed) {
      pendingOptional = false;
      continue;
    }

    if (trimmed.startsWith('#')) {
      pendingOptional = /\boptional\b/i.test(trimmed);
      continue;
    }

    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trimStart() : trimmed;
    const eqIndex = withoutExport.indexOf('=');

    if (eqIndex === -1) {
      syntaxErrors.push({
        line: lineNum,
        message: 'Missing "=" delimiter in assignment',
        rawLine,
      });
      pendingOptional = false;
      continue;
    }

    const key = withoutExport.slice(0, eqIndex).trim();
    if (!KEY_PATTERN.test(key)) {
      syntaxErrors.push({
        line: lineNum,
        message: `Invalid environment variable name "${key}"`,
        rawLine,
      });
      pendingOptional = false;
      continue;
    }

    const rawValue = withoutExport.slice(eqIndex + 1).trimStart();
    let value = '';
    let inlineComment = '';

    if (rawValue.startsWith('"') || rawValue.startsWith("'")) {
      const quote = rawValue[0];
      const quoted = readQuotedValue(lines, i, rawValue, quote);
      if (quoted.unterminated) {
        syntaxErrors.push({
          line: lineNum,
          message: `Unterminated ${quote === '"' ? 'double' : 'single'}-quoted value for "${key}"`,
          rawLine,
        });
      }
      value = quoted.value;
      inlineComment = quoted.comment;
      i = quoted.endIndex;
    } else {
      const hashIdx = rawValue.search(/\s+#/);
      if (hashIdx !== -1) {
        inlineComment = rawValue.slice(hashIdx).replace(/^\s+#\s?/, '').trim();
      }
      value = stripInlineComment(rawValue);
    }

    const isOptional = pendingOptional || /\boptional\b/i.test(inlineComment);
    pendingOptional = false;

    if (Object.prototype.hasOwnProperty.call(firstSeenLine, key)) {
      duplicates.push({
        key,
        firstLine: firstSeenLine[key],
        duplicateLine: lineNum,
      });
    } else {
      firstSeenLine[key] = lineNum;
    }

    map[key] = value;
    entries.push({
      key,
      value,
      line: lineNum,
      optional: isOptional,
      rawLine,
    });
  }

  return { entries, map, duplicates, syntaxErrors };
}
