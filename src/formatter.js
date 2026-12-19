/**
 * Format validation results into a readable terminal summary.
 *
 * @param {{
 *   valid: boolean,
 *   errors: Array<{ code: string, message: string }>,
 *   warnings: Array<{ code: string, message: string }>,
 *   stats: { envKeys: number, exampleKeys: number, missingKeys: number, emptyKeys: number, extraKeys: number }
 * }} result
 * @param {{ envPath?: string, examplePath?: string | null }} [context]
 * @returns {string}
 */
export function formatTextReport(result, context = {}) {
  const lines = [];
  const target = context.envPath || '.env';
  const schema = context.examplePath ? ` against ${context.examplePath}` : '';

  lines.push(`dotenv-guard: checked ${target}${schema}`);
  lines.push(
    `Keys: ${result.stats.envKeys} defined` +
      (context.examplePath ? ` / ${result.stats.exampleKeys} expected` : '')
  );

  if (result.errors.length > 0) {
    lines.push('');
    lines.push(`Errors (${result.errors.length}):`);
    for (const err of result.errors) {
      lines.push(`  [ERROR] ${err.message}`);
    }
  }

  if (result.warnings.length > 0) {
    lines.push('');
    lines.push(`Warnings (${result.warnings.length}):`);
    for (const warn of result.warnings) {
      lines.push(`  [WARN]  ${warn.message}`);
    }
  }

  lines.push('');
  lines.push(result.valid ? 'PASS: environment validation succeeded.' : 'FAIL: environment validation failed.');
  return lines.join('\n');
}

/**
 * Format validation results as pretty JSON.
 *
 * @param {object} result
 * @returns {string}
 */
export function formatJsonReport(result) {
  return JSON.stringify(result, null, 2);
}
