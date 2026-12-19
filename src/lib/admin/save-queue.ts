// Runs saves one at a time so overlapping requests never upsert the same new document concurrently.
export type SaveQueue = (() => Promise<boolean>) & {
	enqueue<T>(operation: (save: () => Promise<boolean>) => Promise<T>): Promise<T>;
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
	return persist;
}
