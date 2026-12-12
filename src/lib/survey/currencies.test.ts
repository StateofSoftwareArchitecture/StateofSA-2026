import { describe, expect, it } from 'vitest';
import { currencyAnswerLabel, currencyCodes, currencyName, isCurrencyAmount, isCurrencyCode, normalizeCurrencyAmount } from './currencies';

describe('currencies', () => {
	it('lists unique, sorted, three-letter ISO 4217 codes including common ones', () => {
		expect(new Set(currencyCodes).size).toBe(currencyCodes.length);
		expect([...currencyCodes]).toEqual([...currencyCodes].sort());
		expect(currencyCodes.every((code) => /^[A-Z]{3}$/.test(code))).toBe(true);
		for (const code of ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'INR', 'ZAR']) expect(isCurrencyCode(code)).toBe(true);
	});

	it('rejects unknown, lowercase and non-string codes', () => {
		expect(isCurrencyCode('usd')).toBe(false);
		expect(isCurrencyCode('XXX')).toBe(false);
		expect(isCurrencyCode('')).toBe(false);
		expect(isCurrencyCode(undefined)).toBe(false);
	});

	it('accepts plain, grouped and decimal amounts only', () => {
		for (const amount of ['0', '85000', '85,000', '1 200.50', '0.5']) expect(isCurrencyAmount(amount)).toBe(true);
		for (const amount of ['', undefined, '-5', 'abc', '12.', '.5', '1e5', '1.2.3', '9'.repeat(16)]) expect(isCurrencyAmount(amount)).toBe(false);
		expect(normalizeCurrencyAmount('85,000.25')).toBe('85000.25');
	});

	it('formats names and answers', () => {
		expect(currencyName('USD')).toBe('US Dollar');
		expect(currencyAnswerLabel('CAD', '85,000')).toBe('85000 CAD');
		expect(currencyAnswerLabel('', '5')).toBe('5');
	});
});
