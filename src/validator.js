import { parseEnv } from './parser.js';

const PLACEHOLDER_RE = /^(?:changeme|replace[_-]?me|your[_-].*|<[^>]+>|example|dummy|test|localhost)$/i;
const PRIVATE_KEY_RE = new RegExp('-----BEGIN\\s+(?:[A-Z0-9]+\\s+)?PRIVATE\\s+KEY-----');
const CREDENTIAL_URL_RE = /^[a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:([^@\s]+)@[^/\s]+/i;
const TOKEN_PREFIX_PATTERNS = [
  { label: 'GitHub PAT', re: new RegExp('^' + 'gh[pousr]_[A-Za-z0-9_]{20,}$') },
  { label: 'AWS Access Key', re: new RegExp('^' + 'AKIA[0-9A-Z]{16}$') },
  { label: 'Slack Token', re: new RegExp('^' + 'xox[baprs]-[A-Za-z0-9-]{10,}$') },
];

/**
 * Check whether a value looks like a safe placeholder rather than a real credential.
 * @param {string} value
 * @returns {boolean}
 */
function isPlaceholderValue(value) {
  const trimmed = String(value ?? '').trim();
  return !trimmed || PLACEHOLDER_RE.test(trimmed) || /^<.*>$/.test(trimmed);
}

/**
 * Inspect an individual entry value for accidental private keys or embedded credentials.
 * @param {{ key: string, value: string, line: number }} entry
 * @returns {Array<{ code: string, key: string, line: number, message: string }>}
 */
function inspectValueHygiene(entry) {
  const warnings = [];
  const { key, value, line } = entry;

  if (!value) {
    return warnings;
  }

  if (PRIVATE_KEY_RE.test(value)) {
    warnings.push({
      code: 'private_key_detected',
      key,
      line,
      message: `Variable "${key}" contains a private key block; ensure this file is excluded from version control.`,
    });
  }

  const urlMatch = value.match(CREDENTIAL_URL_RE);
  if (urlMatch && !isPlaceholderValue(urlMatch[1])) {
    warnings.push({
      code: 'embedded_url_credentials',
      key,
      line,
      message: `Variable "${key}" contains embedded credentials in a URL.`,
    });
  }

  for (const pattern of TOKEN_PREFIX_PATTERNS) {
    if (pattern.re.test(value)) {
      warnings.push({
        code: 'token_pattern_detected',
        key,
        line,
        message: `Variable "${key}" matches a ${pattern.label} pattern; keep this value secret.`,
      });
    }
  }

  return warnings;
}

/**
 * Validate a .env string against an optional .env.example schema.
 *
 * @param {{
 *   envContent: string,
 *   exampleContent?: string | null,
 *   strict?: boolean,
 *   allowEmpty?: string[]
 * }} options
 * @returns {{
 *   valid: boolean,
 *   errors: Array<{ code: string, key?: string, line?: number, message: string }>,
 *   warnings: Array<{ code: string, key?: string, line?: number, message: string }>,
 *   stats: { envKeys: number, exampleKeys: number, missingKeys: number, emptyKeys: number, extraKeys: number }
 * }}
 */
export function validateEnv({ envContent, exampleContent = null, strict = false, allowEmpty = [] }) {
  const envParsed = parseEnv(envContent);
  const exampleParsed = exampleContent !== null ? parseEnv(exampleContent) : null;
  const allowEmptySet = new Set(allowEmpty.map((k) => k.trim()).filter(Boolean));

  const errors = [];
  const warnings = [];

  for (const err of envParsed.syntaxErrors) {
    errors.push({
      code: 'syntax_error',
      line: err.line,
      message: `Line ${err.line}: ${err.message}`,
    });
  }

  for (const dup of envParsed.duplicates) {
    errors.push({
      code: 'duplicate_key',
      key: dup.key,
      line: dup.duplicateLine,
      message: `Duplicate key "${dup.key}" at line ${dup.duplicateLine} (first defined at line ${dup.firstLine}).`,
    });
  }

  let missingKeys = 0;
  let emptyKeys = 0;
  let extraKeys = 0;

  if (exampleParsed) {
    for (const err of exampleParsed.syntaxErrors) {
      errors.push({
        code: 'example_syntax_error',
        line: err.line,
        message: `Example file line ${err.line}: ${err.message}`,
      });
    }

    const exampleByKey = new Map(exampleParsed.entries.map((e) => [e.key, e]));
    const envByKey = new Map(envParsed.entries.map((e) => [e.key, e]));

    for (const [key, exampleEntry] of exampleByKey.entries()) {
      const envEntry = envByKey.get(key);
      const isOptional = exampleEntry.optional || allowEmptySet.has(key);

      if (!envEntry) {
        if (isOptional) {
          warnings.push({
            code: 'missing_optional_key',
            key,
            message: `Optional key "${key}" defined in example file is omitted.`,
          });
        } else {
          missingKeys += 1;
          errors.push({
            code: 'missing_key',
            key,
            message: `Missing required key "${key}" (expected from example schema line ${exampleEntry.line}).`,
          });
        }
        continue;
      }

      if (envEntry.value === '' && !isOptional) {
        emptyKeys += 1;
        errors.push({
          code: 'empty_value',
          key,
          line: envEntry.line,
          message: `Required key "${key}" is empty at line ${envEntry.line}.`,
        });
      }
    }

    for (const envEntry of envParsed.entries) {
      if (!exampleByKey.has(envEntry.key)) {
        extraKeys += 1;
        const finding = {
          code: 'extra_key',
          key: envEntry.key,
          line: envEntry.line,
          message: `Undocumented key "${envEntry.key}" at line ${envEntry.line} is not present in example schema.`,
        };
        if (strict) {
          errors.push(finding);
        } else {
          warnings.push(finding);
        }
      }
    }
  }

  for (const entry of envParsed.entries) {
    warnings.push(...inspectValueHygiene(entry));
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      envKeys: Object.keys(envParsed.map).length,
      exampleKeys: exampleParsed ? Object.keys(exampleParsed.map).length : 0,
      missingKeys,
      emptyKeys,
      extraKeys,
    },
  };
}

/**
 * Generate a sanitized .env.example template from an existing .env string.
 * Preserves section comments and replaces non-empty values with safe placeholders.
 *
 * @param {string} envContent
 * @returns {string}
 */
export function generateExample(envContent) {
  const normalized = String(envContent ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const parsed = parseEnv(envContent);
  const lineToEntry = new Map(parsed.entries.map((entry) => [entry.line, entry]));
  const output = [];

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      output.push(raw);
      continue;
    }

    const entry = lineToEntry.get(lineNum);
    if (entry) {
      const suffix = entry.optional ? ' # optional' : '';
      output.push(`${entry.key}=${suffix}`);
      if (entry.value.includes('\n')) {
        const extraLines = entry.value.split('\n').length - 1;
        i += extraLines;
      }
    }
  }

  return output.join('\n').replace(/\n+$/, '') + '\n';
}
