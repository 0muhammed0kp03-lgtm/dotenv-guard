#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { validateEnv, generateExample, formatTextReport, formatJsonReport } from '../src/index.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');

const HELP_TEXT = `dotenv-guard v${pkg.version}
Validate .env files against .env.example schemas and catch common secret leaks.

Usage:
  dotenv-guard check [options]   Validate .env against .env.example (default command)
  dotenv-guard init [options]    Generate a sanitized .env.example from .env

Options:
  --env <path>           Path to .env file (default: .env)
  --example <path>       Path to .env.example file (default: .env.example if present)
  --out <path>           Output path for init command (default: .env.example)
  --strict               Treat undocumented extra keys in .env as errors
  --allow-empty <keys>   Comma-separated list of keys allowed to be empty
  --force                Overwrite existing output file in init command
  --json                 Print machine-readable JSON output
  -h, --help             Show this help message
  -v, --version          Print version number`;

/**
 * Parse CLI arguments into command and options.
 * @param {string[]} argv
 * @returns {{ command: string, options: Record<string, string | boolean | string[]> }}
 */
function parseArgs(argv) {
  const args = [...argv];
  let command = 'check';
  if (args[0] && !args[0].startsWith('-')) {
    command = args.shift();
  }

  const options = {
    env: '.env',
    example: null,
    out: '.env.example',
    strict: false,
    allowEmpty: [],
    force: false,
    json: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    switch (token) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '-v':
      case '--version':
        options.version = true;
        break;
      case '--strict':
        options.strict = true;
        break;
      case '--force':
        options.force = true;
        break;
      case '--json':
        options.json = true;
        break;
      case '--env':
        options.env = requireNextArg(args, ++i, '--env');
        break;
      case '--example':
        options.example = requireNextArg(args, ++i, '--example');
        break;
      case '--out':
        options.out = requireNextArg(args, ++i, '--out');
        break;
      case '--allow-empty':
        options.allowEmpty = requireNextArg(args, ++i, '--allow-empty')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
        break;
      default:
        throw new Error(`Unknown option: ${token}`);
    }
  }

  return { command, options };
}

function requireNextArg(args, idx, flag) {
  if (idx >= args.length || args[idx].startsWith('-')) {
    throw new Error(`Missing value for ${flag}`);
  }
  return args[idx];
}

function readRequiredFile(filePath) {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

function runCheck(options) {
  const envContent = readRequiredFile(options.env);
  let examplePath = options.example;

  if (examplePath === null && fs.existsSync(path.resolve(process.cwd(), '.env.example'))) {
    examplePath = '.env.example';
  }

  const exampleContent = examplePath ? readRequiredFile(examplePath) : null;
  const result = validateEnv({
    envContent,
    exampleContent,
    strict: options.strict,
    allowEmpty: options.allowEmpty,
  });

  if (options.json) {
    console.log(formatJsonReport(result));
  } else {
    console.log(formatTextReport(result, { envPath: options.env, examplePath }));
  }

  process.exitCode = result.valid ? 0 : 1;
}

function runInit(options) {
  const envContent = readRequiredFile(options.env);
  const outResolved = path.resolve(process.cwd(), options.out);

  if (fs.existsSync(outResolved) && !options.force) {
    throw new Error(`Output file already exists: ${options.out} (use --force to overwrite)`);
  }

  const template = generateExample(envContent);
  fs.writeFileSync(outResolved, template, 'utf8');
  console.log(`Generated ${options.out} from ${options.env}`);
}

function main() {
  try {
    const { command, options } = parseArgs(process.argv.slice(2));

    if (options.help) {
      console.log(HELP_TEXT);
      return;
    }
    if (options.version) {
      console.log(pkg.version);
      return;
    }

    if (command === 'check') {
      runCheck(options);
    } else if (command === 'init') {
      runInit(options);
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
  } catch (err) {
    console.error(`dotenv-guard error: ${err.message}`);
    process.exitCode = 2;
  }
}

main();
