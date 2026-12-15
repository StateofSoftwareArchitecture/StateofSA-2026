import { describe, expect, it } from 'vitest';
import { saveDraftBeforePreview } from './preview';

describe('saveDraftBeforePreview', () => {
	it('does not navigate when saving the draft fails', async () => {
		let navigations = 0;

		const opened = await saveDraftBeforePreview(async () => false, () => {
			navigations += 1;
		});

		expect(opened).toBe(false);
		expect(navigations).toBe(0);
	});

	it('navigates only after the draft is saved', async () => {
		let navigations = 0;

		const opened = await saveDraftBeforePreview(async () => true, () => {
			navigations += 1;
		});

		expect(opened).toBe(true);
		expect(navigations).toBe(1);
	});
});
