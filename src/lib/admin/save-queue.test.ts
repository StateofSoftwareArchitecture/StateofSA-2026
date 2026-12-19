import { describe, expect, it } from 'vitest';
import { createSaveQueue } from './save-queue';

describe('createSaveQueue', () => {
	it('never runs two saves at the same time and keeps their order', async () => {
		let running = 0;
		let maxRunning = 0;
		const order: number[] = [];
		let call = 0;
		const started = Promise.withResolvers<void>();
		const release = Promise.withResolvers<void>();
		const persist = createSaveQueue(async () => {
			const id = ++call;
			running++;
			maxRunning = Math.max(maxRunning, running);
			if (id === 1) {
				started.resolve();
				await release.promise;
			}
			order.push(id);
			running--;
			return true;
		});

		const saves = Promise.all([persist(), persist(), persist()]);
		await started.promise;
		release.resolve();
		await saves;

		expect(maxRunning).toBe(1);
		expect(order).toEqual([1, 2, 3]);
	});

	it('keeps saving after an earlier save fails', async () => {
		const results = [false, true];
		const persist = createSaveQueue(async () => results.shift() ?? true);

		expect(await persist()).toBe(false);
		expect(await persist()).toBe(true);
	});

	it('runs a category operation after pending saves and saves its updated state before the next operation', async () => {
		const events: string[] = [];
		const firstStarted = Promise.withResolvers<void>();
		const firstRelease = Promise.withResolvers<void>();
		let saveCall = 0;
		const persist = createSaveQueue(async () => {
			saveCall++;
			events.push(`save-${saveCall}-start`);
			if (saveCall === 1) {
				firstStarted.resolve();
				await firstRelease.promise;
			}
			events.push(`save-${saveCall}-end`);
			return true;
		});

		const pendingSave = persist();
		await firstStarted.promise;
		const categoryOperation = persist.enqueue(async (save) => {
			events.push('category-operation');
			const saved = await save();
			events.push(`category-save-${saved}`);
			return saved;
		});
		firstRelease.resolve();

		await Promise.all([pendingSave, categoryOperation]);

		expect(events).toEqual(['save-1-start', 'save-1-end', 'category-operation', 'save-2-start', 'save-2-end', 'category-save-true']);
	});
});
