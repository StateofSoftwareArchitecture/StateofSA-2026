// Active ISO 4217 currency codes. Funds, precious metals, and testing/accounting codes are intentionally excluded.
export const currencyCodes = [
	'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BRL', 'BSD',
	'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN',
	'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD',
	'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD',
	'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD',
	'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP',
	'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD',
	'UYU', 'UZS', 'VED', 'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW', 'ZWG'
] as const;

const codeSet = new Set<string>(currencyCodes);

export const currencyAmountMaxLength = 15;

export function isCurrencyCode(value: unknown): boolean {
	return typeof value === 'string' && codeSet.has(value);
}

// Accepts digits with optional thousands separators and a decimal part, e.g. "85,000" or "1200.50".
export function normalizeCurrencyAmount(amount: string | undefined): string {
	return (amount ?? '').replace(/[\s,]/g, '');
}

export function isCurrencyAmount(amount: string | undefined): boolean {
	const normalized = normalizeCurrencyAmount(amount);
	return /^\d+(\.\d+)?$/.test(normalized) && normalized.length <= currencyAmountMaxLength;
}

export function currencyName(code: string, locale = 'en'): string {
	try {
		return new Intl.DisplayNames([locale], { type: 'currency' }).of(code) ?? code;
	} catch {
		return code;
	}
}

export function currencyAnswerLabel(code: unknown, amount: string | undefined): string {
	return [normalizeCurrencyAmount(amount), typeof code === 'string' ? code : ''].filter(Boolean).join(' ');
}
