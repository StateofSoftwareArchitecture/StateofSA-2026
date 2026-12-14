import { describe, expect, it } from 'vitest';
import { resolveSurveyAvailability } from './survey-availability';

const now = new Date('2026-12-12T12:00:00.000Z');

describe('survey availability', () => {
	it('returns closed when no survey is available', () => {
		expect(resolveSurveyAvailability(null, now)).toBe('closed');
	});

	it('returns opening-soon for a draft with a future launch date', () => {
		expect(resolveSurveyAvailability({ status: 'draft', expectedLaunchDate: '2026-12-20' }, now)).toBe('opening-soon');
	});

	it('returns open for a published survey without a future launch date', () => {
		expect(resolveSurveyAvailability({ status: 'published', expectedLaunchDate: '2026-12-01' }, now)).toBe('open');
	});
});
