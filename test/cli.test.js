import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'dotenv-guard.js');

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-guard-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('CLI check passes and emits valid JSON report', () => {
  withTempDir((dir) => {
    fs.writeFileSync(path.join(dir, '.env.example'), 'PORT=\nAPI_KEY=\n');
    fs.writeFileSync(path.join(dir, '.env'), 'PORT=4000\nAPI_KEY=demo_key\n');

    const stdout = execFileSync(process.execPath, [CLI_PATH, 'check', '--json'], {
      cwd: dir,
      encoding: 'utf8',
    });

    const report = JSON.parse(stdout);
    assert.equal(report.valid, true);
    assert.equal(report.stats.envKeys, 2);
  });
});

test('CLI check exits with status 1 on missing keys', () => {
  withTempDir((dir) => {
    fs.writeFileSync(path.join(dir, '.env.example'), 'PORT=\nREQUIRED_SECRET=\n');
    fs.writeFileSync(path.join(dir, '.env'), 'PORT=4000\n');

    const proc = spawnSync(process.execPath, [CLI_PATH, 'check'], {
      cwd: dir,
      encoding: 'utf8',
    });

    assert.equal(proc.status, 1);
    assert.match(proc.stdout, /Missing required key "REQUIRED_SECRET"/);
  });
});

test('CLI init creates sanitized .env.example and refuses overwrite without --force', () => {
  withTempDir((dir) => {
    fs.writeFileSync(path.join(dir, '.env'), 'PORT=3000\nAPI_SECRET=xyz\n');

    const first = spawnSync(process.execPath, [CLI_PATH, 'init'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(first.status, 0);
    assert.equal(
      fs.readFileSync(path.join(dir, '.env.example'), 'utf8'),
      'PORT=\nAPI_SECRET=\n'
    );

    const second = spawnSync(process.execPath, [CLI_PATH, 'init'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(second.status, 2);

    const forced = spawnSync(process.execPath, [CLI_PATH, 'init', '--force'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(forced.status, 0);
  });
});
