// Runs saves one at a time so overlapping requests never upsert the same new document concurrently.
export type SaveQueue = (() => Promise<boolean>) & {
	enqueue<T>(operation: (save: () => Promise<boolean>) => Promise<T>): Promise<T>;
	// Resolves once everything queued so far has settled; work queued afterwards is not awaited.
	idle(): Promise<void>;
};

export function createSaveQueue(save: () => Promise<boolean>): SaveQueue {
	let tail: Promise<unknown> = Promise.resolve();
	const enqueue = <T>(operation: (save: () => Promise<boolean>) => Promise<T>): Promise<T> => {
		const result = tail.then(() => operation(save), () => operation(save));
		tail = result.catch(() => undefined);
		return result;
	};
	const persist = (() => enqueue(() => save())) as SaveQueue;
	persist.enqueue = enqueue;
	persist.idle = () => tail.then(() => undefined);
	return persist;
}
