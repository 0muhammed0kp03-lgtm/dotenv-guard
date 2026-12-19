import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnv, generateExample } from '../src/validator.js';

test('passes when all required keys are populated', () => {
  const exampleContent = ['PORT=3000', 'DATABASE_URL=', '# optional', 'DEBUG='].join('\n');
  const envContent = ['PORT=8080', 'DATABASE_URL=postgres://localhost:5432/app'].join('\n');

  const result = validateEnv({ envContent, exampleContent });
  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.stats.missingKeys, 0);
  assert.equal(result.stats.emptyKeys, 0);
});

test('fails on missing required keys and empty required values', () => {
  const exampleContent = ['PORT=', 'API_KEY=', 'JWT_SECRET='].join('\n');
  const envContent = ['PORT=3000', 'API_KEY='].join('\n');

  const result = validateEnv({ envContent, exampleContent });
  assert.equal(result.valid, false);
  assert.equal(result.stats.missingKeys, 1);
  assert.equal(result.stats.emptyKeys, 1);
  assert.deepEqual(
    result.errors.map((e) => e.code).sort(),
    ['empty_value', 'missing_key']
  );
});

test('treats extra keys as warnings normally and errors in strict mode', () => {
  const exampleContent = 'PORT=3000';
  const envContent = ['PORT=3000', 'EXTRA_FLAG=1'].join('\n');

  const relaxed = validateEnv({ envContent, exampleContent, strict: false });
  assert.equal(relaxed.valid, true);
  assert.equal(relaxed.warnings.some((w) => w.code === 'extra_key'), true);

  const strict = validateEnv({ envContent, exampleContent, strict: true });
  assert.equal(strict.valid, false);
  assert.equal(strict.errors.some((e) => e.code === 'extra_key'), true);
});

test('respects allowEmpty list', () => {
  const exampleContent = ['PORT=', 'OPTIONAL_NOTE='].join('\n');
  const envContent = ['PORT=3000', 'OPTIONAL_NOTE='].join('\n');

  const result = validateEnv({
    envContent,
    exampleContent,
    allowEmpty: ['OPTIONAL_NOTE'],
  });
  assert.equal(result.valid, true);
});

test('flags private keys, embedded URL credentials, and synthetic token patterns', () => {
  const syntheticPem = ['-----BEGIN ', 'RSA PRIVATE KEY-----', '\nabc'].join('');
  const syntheticUrl = ['https://admin:', 'real_secret_value@db.example.com/prod'].join('');
  const syntheticToken = ['ghp', '_', 'a'.repeat(36)].join('');
  const placeholderUrl = 'https://user:<password>@example.com/db';

  const envContent = [
    `CERT="${syntheticPem}"`,
    `DB_URL=${syntheticUrl}`,
    `GH_TOKEN=${syntheticToken}`,
    `SAFE_URL=${placeholderUrl}`,
  ].join('\n');

  const result = validateEnv({ envContent });
  assert.equal(result.valid, true);
  const codes = result.warnings.map((w) => w.code);
  assert.equal(codes.includes('private_key_detected'), true);
  assert.equal(codes.includes('embedded_url_credentials'), true);
  assert.equal(codes.includes('token_pattern_detected'), true);
  assert.equal(result.warnings.filter((w) => w.key === 'SAFE_URL').length, 0);
});

test('generateExample strips sensitive values while keeping comments', () => {
  const envContent = [
    '# Server settings',
    'PORT=8080',
    'SECRET_KEY=super_secret_value',
    '# optional',
    'SENTRY_DSN=https://example.invalid/123',
  ].join('\n');

  const generated = generateExample(envContent);
  assert.equal(
    generated,
    [
      '# Server settings',
      'PORT=',
      'SECRET_KEY=',
      '# optional',
      'SENTRY_DSN= # optional',
      '',
    ].join('\n')
  );
});
