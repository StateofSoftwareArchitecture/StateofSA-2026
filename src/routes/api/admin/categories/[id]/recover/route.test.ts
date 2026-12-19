import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryInUseError, CategoryNotFoundError } from '../../../../../../lib/admin/category-model';
import { getDatabase } from '../../../../../../lib/server/mongodb';
import { ensureCategories, recoverCategoryDeletion } from '../../../../../../lib/server/categories';
import { POST } from './+server';

vi.mock('../../../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../../../lib/server/categories', () => ({
	ensureCategories: vi.fn(),
	recoverCategoryDeletion: vi.fn()
}));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'participant-1', email: 'participant@example.com', name: 'Participant', roles: ['participant'] } };

function database() {
	return { collection: vi.fn() } as never;
}

describe('/api/admin/categories/:id/recover', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(ensureCategories).mockResolvedValue(undefined);
	});

	it('rejects participants from recovering a category marker', async () => {
		const response = await POST({ params: { id: 'category-1' }, locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(recoverCategoryDeletion).not.toHaveBeenCalled();
	});

	it('clears a deletion marker for an administrator', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(recoverCategoryDeletion).mockResolvedValue(true);

		const response = await POST({ params: { id: 'category-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(204);
		expect(await response.text()).toBe('');
		expect(ensureCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(recoverCategoryDeletion).toHaveBeenCalledWith(databaseInstance, 'category-1', 'main-survey');
	});

	it('returns not found when no deletion marker is present', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(recoverCategoryDeletion).mockResolvedValue(false);

		const response = await POST({ params: { id: 'category-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'Category deletion marker not found' });
	});

	it.each([
		['missing', new CategoryNotFoundError(), 404],
		['busy', new CategoryInUseError('The category has active writers and cannot be recovered yet'), 409]
	])('maps %s recovery errors', async (_name, cause, status) => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(recoverCategoryDeletion).mockRejectedValue(cause);

		const response = await POST({ params: { id: 'category-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(status);
		expect(await response.json()).toEqual({ error: cause.message });
	});
});
