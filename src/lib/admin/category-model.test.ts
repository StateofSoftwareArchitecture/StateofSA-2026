import { describe, expect, it } from 'vitest';
import { isProtectedCategory, normalizeCategoryKey, normalizeCategoryName } from './category-model';
import type { Category } from './category-model';

describe('category model', () => {
	it('trims display names and case-folds category keys', () => {
		expect(normalizeCategoryName('  Architecture  ')).toBe('Architecture');
		expect(normalizeCategoryKey('  Architecture  ')).toBe('architecture');
		expect(normalizeCategoryKey('ÄRCHITECTURE')).toBe('ärchitecture');
	});

	it('maps blank and non-text legacy values to Uncategorized', () => {
		for (const value of ['', '   ', undefined, null, 42]) {
			expect(normalizeCategoryName(value)).toBe('Uncategorized');
		}
		expect(normalizeCategoryKey('   ')).toBe('uncategorized');
	});

	it('protects only the system Uncategorized category', () => {
		const uncategorized: Category = {
			id: 'uncategorized-id',
			surveyId: 'main-survey',
			name: 'Uncategorized',
			normalizedName: 'uncategorized',
			displayPosition: 0,
			system: true,
			skippable: false
		};
		const userCategory: Category = { ...uncategorized, id: 'practice-id', name: 'Practice', normalizedName: 'practice', system: false };
		const fakeSystemCategory: Category = { ...uncategorized, id: 'other-system-id', name: 'Practice', normalizedName: 'practice' };

		expect(isProtectedCategory(uncategorized)).toBe(true);
		expect(isProtectedCategory(userCategory)).toBe(false);
		expect(isProtectedCategory(fakeSystemCategory)).toBe(false);
	});
});
