import { describe, expect, it } from 'vitest';
import { createSaveQueue } from './save-queue';

describe('createSaveQueue', () => {
	it('never runs two saves at the same time and keeps their order', async () => {
		let running = 0;
		let maxRunning = 0;
		const order: number[] = [];
		let call = 0;
		const persist = createSaveQueue(async () => {
			const id = ++call;
			running++;
			maxRunning = Math.max(maxRunning, running);
			await new Promise((resolve) => setTimeout(resolve, 5));
			order.push(id);
			running--;
			return true;
		});

		await Promise.all([persist(), persist(), persist()]);

		expect(maxRunning).toBe(1);
		expect(order).toEqual([1, 2, 3]);
	});

	it('keeps saving after an earlier save fails', async () => {
		const results = [false, true];
		const persist = createSaveQueue(async () => results.shift() ?? true);

		expect(await persist()).toBe(false);
		expect(await persist()).toBe(true);
	});
});
