# dotenv-guard

A zero-dependency Node.js CLI and library to validate `.env` files against `.env.example` schemas, catch duplicate or malformed assignments, and flag common secret leaks before deployment.

## Features

- **Zero dependencies** — uses only built-in Node.js modules (`node:fs`, `node:path`, `node:test`).
- **Schema validation** — checks `.env` against `.env.example` for missing required keys, empty values, and undocumented extra keys (`--strict`).
- **Flexible optional keys** — mark keys as optional in `.env.example` with a `# optional` comment or pass `--allow-empty KEY1,KEY2`.
- **Syntax & duplicate detection** — reports missing `=`, invalid variable names, unterminated quotes, multiline values, and duplicate keys with line numbers.
- **Secret hygiene warnings** — flags embedded credentials in URLs, private key blocks, and common token patterns while ignoring safe `<placeholder>` values.
- **Sanitized template generation** — `dotenv-guard init` generates a clean `.env.example` from `.env` without leaking values.
- **CI-ready** — deterministic exit codes (`0` pass, `1` validation error, `2` usage/file error) and `--json` output.

## Requirements

- Node.js **18.0.0** or later.

## Installation

Run directly with `npx`:

```bash
npx dotenv-guard check
```

Or install globally / as a dev dependency:

```bash
npm install -g dotenv-guard
# or
npm install --save-dev dotenv-guard
```

Or run from source:

```bash
git clone https://github.com/0muhammed0kp03-lgtm/dotenv-guard.git
cd dotenv-guard
npm link
```

## Usage

### Validate `.env` against `.env.example`

```bash
dotenv-guard check
```

Strict mode (fail if `.env` contains keys not documented in `.env.example`):

```bash
dotenv-guard check --strict
```

Custom paths, allowed empty keys, and JSON output:

```bash
dotenv-guard check \
  --env .env.production \
  --example .env.example \
  --allow-empty SENTRY_DSN,ANALYTICS_ID \
  --json
```

### Generate `.env.example` from `.env`

```bash
dotenv-guard init
dotenv-guard init --env .env.local --out .env.example --force
```

### Marking keys optional in `.env.example`

```dotenv
# Required
PORT=3000
DATABASE_URL=

# optional
SENTRY_DSN=
FEATURE_FLAG=false # optional
```

## Programmatic API

```js
import { parseEnv, validateEnv, generateExample } from 'dotenv-guard';

const result = validateEnv({
  envContent: 'PORT=3000\n',
  exampleContent: 'PORT=\nAPI_KEY=\n',
  strict: true,
});

console.log(result.valid); // false
console.log(result.errors);
```

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | Validation passed (or `init` / `--help` / `--version` succeeded) |
| `1` | Validation failed with one or more errors |
| `2` | Invalid CLI arguments or missing input file |

## Running Tests

```bash
npm test
```

## License

[MIT](./LICENSE) © 2026 Muhammed kp
