// Tracks which controls are waiting on the server so each one can show its own progress.
export interface BusyTracker {
	isBusy(key: string): boolean;
	readonly any: boolean;
	run(key: string, operation: () => unknown, settled?: () => Promise<unknown>): Promise<void>;
}

export function createBusyTracker(read: () => string[], write: (keys: string[]) => void): BusyTracker {
	return {
		isBusy: (key) => read().includes(key),
		get any() {
			return read().length > 0;
		},
		async run(key, operation, settled) {
			// A second click on a control that is still saving must not start a duplicate request.
			if (read().includes(key)) return;
			write([...read(), key]);
			try {
				const result = operation();
				await Promise.allSettled([Promise.resolve(result), settled?.()]);
			} finally {
				write(read().filter((item) => item !== key));
			}
		}
	};
}
