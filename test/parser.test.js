import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../src/parser.js';

test('parses standard, exported, quoted, and inline-commented entries', () => {
  const input = [
    '# App configuration',
    'PORT=3000 # server port',
    'export HOST="127.0.0.1"',
    "SINGLE='hello # not a comment'",
    'ESCAPED="line1\\nline2"',
  ].join('\n');

  const result = parseEnv(input);
  assert.equal(result.syntaxErrors.length, 0);
  assert.equal(result.duplicates.length, 0);
  assert.equal(result.map.PORT, '3000');
  assert.equal(result.map.HOST, '127.0.0.1');
  assert.equal(result.map.SINGLE, 'hello # not a comment');
  assert.equal(result.map.ESCAPED, 'line1\nline2');
});

test('parses multiline quoted values', () => {
  const input = 'MULTILINE="first\nsecond\nthird"\nAFTER=ok';
  const result = parseEnv(input);

  assert.equal(result.syntaxErrors.length, 0);
  assert.equal(result.map.MULTILINE, 'first\nsecond\nthird');
  assert.equal(result.map.AFTER, 'ok');
});

test('detects duplicate keys, invalid names, and missing equals', () => {
  const input = [
    'API_KEY=one',
    'INVALID LINE WITHOUT EQUALS',
    '123_BAD=nope',
    'API_KEY=two',
  ].join('\n');

  const result = parseEnv(input);
  assert.equal(result.duplicates.length, 1);
  assert.deepEqual(result.duplicates[0], {
    key: 'API_KEY',
    firstLine: 1,
    duplicateLine: 4,
  });
  assert.equal(result.syntaxErrors.length, 2);
});

test('marks entries with optional comment as optional', () => {
  const input = [
    '# optional',
    'SENTRY_DSN=',
    'LOG_LEVEL=info # optional',
    'DATABASE_URL=',
  ].join('\n');

  const result = parseEnv(input);
  const byKey = new Map(result.entries.map((e) => [e.key, e]));
  assert.equal(byKey.get('SENTRY_DSN').optional, true);
  assert.equal(byKey.get('LOG_LEVEL').optional, true);
  assert.equal(byKey.get('DATABASE_URL').optional, false);
});
