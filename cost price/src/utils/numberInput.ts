/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Keeps only digits and at most one decimal point.
 * Any non-digit / non-dot characters (letters, '-', 'e', spaces, etc.) are dropped.
 * If a second '.' is present, it and anything after it are truncated.
 */
export function sanitizeDecimalInput(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) {
    return cleaned;
  }
  const beforeSecond = cleaned.slice(0, firstDot + 1);
  const afterFirst = cleaned.slice(firstDot + 1);
  const secondDot = afterFirst.indexOf('.');
  return secondDot === -1
    ? beforeSecond + afterFirst
    : beforeSecond + afterFirst.slice(0, secondDot);
}

/**
 * Parses a decimal draft string into a non-negative finite number, or null if empty/invalid.
 */
export function parseDecimalDraft(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed === '.') {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}
