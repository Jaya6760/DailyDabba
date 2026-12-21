import { describe, it, expect } from 'vitest';
import { sanitizeDecimalInput, parseDecimalDraft } from '../utils/numberInput';

describe('numberInput utilities', () => {
  describe('sanitizeDecimalInput', () => {
    it('drops letters, signs, scientific notation, and spaces while keeping digits and at most one dot', () => {
      expect(sanitizeDecimalInput('1e2')).toBe('12');
      expect(sanitizeDecimalInput('-5')).toBe('5');
      expect(sanitizeDecimalInput('abc')).toBe('');
      expect(sanitizeDecimalInput('1.2.3')).toBe('1.2');
      expect(sanitizeDecimalInput('0x10')).toBe('010');
      expect(sanitizeDecimalInput(' 2100.50 ')).toBe('2100.50');
    });
  });

  describe('parseDecimalDraft', () => {
    it('parses valid decimal drafts including trailing dots and zeros', () => {
      expect(parseDecimalDraft('14.')).toBe(14);
      expect(parseDecimalDraft('0.30')).toBe(0.3);
      expect(parseDecimalDraft('2100.50')).toBe(2100.5);
      expect(parseDecimalDraft('.5')).toBe(0.5);
      expect(parseDecimalDraft('0')).toBe(0);
    });

    it('returns null for empty, dot-only, negative, or non-finite values', () => {
      expect(parseDecimalDraft('')).toBeNull();
      expect(parseDecimalDraft('.')).toBeNull();
      expect(parseDecimalDraft('   ')).toBeNull();
      expect(parseDecimalDraft('-5')).toBeNull();
      expect(parseDecimalDraft('abc')).toBeNull();
      expect(parseDecimalDraft('Infinity')).toBeNull();
    });
  });
});
