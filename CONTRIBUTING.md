# Contributing to dotenv-guard

Thank you for your interest in contributing to `dotenv-guard`!

## Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/0muhammed0kp03-lgtm/dotenv-guard.git
   cd dotenv-guard
   ```
2. Ensure you are running Node.js `>= 18.0.0`.
3. Run the test suite (zero external dependencies required):
   ```bash
   npm test
   ```

## Guidelines

- Keep `dotenv-guard` **zero-dependency** (use standard Node.js built-in modules only).
- Add unit or CLI tests under `test/` for any bug fix or new feature.
- Keep functions small, readable, and documented with JSDoc comments.
- Never commit real credentials, tokens, or `.env` files.

## Submitting Changes

1. Create a feature branch from `main`.
2. Make focused commits with clear messages.
3. Verify `npm test` passes completely.
4. Open a pull request describing the motivation and changes.
