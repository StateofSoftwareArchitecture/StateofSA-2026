// Runs saves one at a time so overlapping requests never upsert the same new document concurrently.
export function createSaveQueue(save: () => Promise<boolean>): () => Promise<boolean> {
	let tail: Promise<unknown> = Promise.resolve();
	return () => {
		const result = tail.then(save, save);
		tail = result.catch(() => undefined);
		return result;
	};
}
