import { describe, expect, it } from 'vitest';
import { createBusyTracker } from './busy';
import { createSaveQueue } from './save-queue';

function tracker() {
	let keys: string[] = [];
	return createBusyTracker(() => keys, (next) => { keys = next; });
}

describe('createBusyTracker', () => {
	it('is busy only for the running key and clears when the work finishes', async () => {
		const busy = tracker();
		let release!: () => void;
		const pending = busy.run('save', () => new Promise<void>((resolve) => { release = resolve; }));

		expect(busy.isBusy('save')).toBe(true);
		expect(busy.isBusy('other')).toBe(false);
		expect(busy.any).toBe(true);

		release();
		await pending;
		expect(busy.isBusy('save')).toBe(false);
		expect(busy.any).toBe(false);
	});

	it('clears the key when the work fails', async () => {
		const busy = tracker();

		await expect(busy.run('save', () => Promise.reject(new Error('boom')))).resolves.toBeUndefined();

		expect(busy.any).toBe(false);
	});

	it('ignores a second run for a key that is still busy', async () => {
		const busy = tracker();
		let calls = 0;
		let release!: () => void;
		const first = busy.run('save', () => { calls += 1; return new Promise<void>((resolve) => { release = resolve; }); });

		await busy.run('save', () => { calls += 1; });
		release();
		await first;

		expect(calls).toBe(1);
	});

	it('stays busy until saves queued behind the operation have settled', async () => {
		const busy = tracker();
		let finishSave!: (saved: boolean) => void;
		const queue = createSaveQueue(() => new Promise<boolean>((resolve) => { finishSave = resolve; }));

		const run = busy.run('edit', () => { void queue(); }, () => queue.idle());
		await Promise.resolve();
		await Promise.resolve();
		expect(busy.isBusy('edit')).toBe(true);

		finishSave(true);
		await run;
		expect(busy.isBusy('edit')).toBe(false);
	});
});
