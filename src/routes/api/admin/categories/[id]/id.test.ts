import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	CategoryDuplicateError,
	CategoryInUseError,
	CategoryNotFoundError,
	CategoryProtectedError,
	CategoryValidationError
} from '../../../../../lib/admin/category-model';
import { getDatabase } from '../../../../../lib/server/mongodb';
import { deleteCategory, ensureCategories, updateCategory } from '../../../../../lib/server/categories';
import { DELETE, PATCH } from './+server';

vi.mock('../../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../../lib/server/categories', () => ({
	deleteCategory: vi.fn(),
	ensureCategories: vi.fn(),
	updateCategory: vi.fn()
}));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'participant-1', email: 'participant@example.com', name: 'Participant', roles: ['participant'] } };
const category = {
	id: 'category-1',
	surveyId: 'main-survey',
	name: 'Architecture',
	displayPosition: 2,
	system: false,
	skippable: false,
	normalizedName: 'architecture'
};

function request(body: unknown): Request {
	return new Request('http://localhost/api/admin/categories/category-1', {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

function malformedRequest(): Request {
	return new Request('http://localhost/api/admin/categories/category-1', {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: '{'
	});
}

function database() {
	return { collection: vi.fn() } as never;
}

describe('/api/admin/categories/:id', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(ensureCategories).mockResolvedValue(undefined);
	});

	it('rejects participants from updating categories', async () => {
		const response = await PATCH({ params: { id: 'category-1' }, request: request({ name: 'Architecture' }), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(updateCategory).not.toHaveBeenCalled();
	});

	it('rejects participants from deleting categories', async () => {
		const response = await DELETE({ params: { id: 'category-1' }, locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(deleteCategory).not.toHaveBeenCalled();
	});

	it('updates a category for an administrator in the default survey', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockResolvedValue(category);

		const response = await PATCH({ params: { id: 'category-1' }, request: request({ name: 'Architecture', displayPosition: 2 }), locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ category });
		expect(ensureCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(updateCategory).toHaveBeenCalledWith(databaseInstance, 'category-1', { name: 'Architecture', displayPosition: 2, surveyId: 'main-survey' });
		expect(vi.mocked(ensureCategories).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(updateCategory).mock.invocationCallOrder[0]);
	});

	it('updates skippability for an administrator', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockResolvedValue({ ...category, skippable: true });

		const response = await PATCH({ params: { id: 'category-1' }, request: request({ skippable: true }), locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ category: { ...category, skippable: true } });
		expect(updateCategory).toHaveBeenCalledWith(databaseInstance, 'category-1', { skippable: true, surveyId: 'main-survey' });
	});

	it('updates a category skip button label for an administrator', async () => {
		const databaseInstance = database();
		const updated = { ...category, skipButtonText: 'Skip this area' };
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockResolvedValue(updated);

		const response = await PATCH({
			params: { id: 'category-1' },
			request: request({ skipButtonText: 'Skip this area' }),
			locals: adminLocals
		} as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ category: updated });
		expect(updateCategory).toHaveBeenCalledWith(databaseInstance, 'category-1', { skipButtonText: 'Skip this area', surveyId: 'main-survey' });
	});

	it('maps invalid category updates to a bad request', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockRejectedValue(new CategoryValidationError());

		const response = await PATCH({ params: { id: 'category-1' }, request: request({ name: ' ' }), locals: adminLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Category name is required' });
	});
	it('maps malformed JSON to a bad request', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);

		const response = await PATCH({ params: { id: 'category-1' }, request: malformedRequest(), locals: adminLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid category payload' });
		expect(updateCategory).not.toHaveBeenCalled();
	});

	it.each([
		['null', null],
		['a primitive', 'category'],
		['an array', ['name', 'Architecture']],
		['an empty object', {}]
	])('rejects %s PATCH payloads', async (_description, body) => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);

		const response = await PATCH({ params: { id: 'category-1' }, request: request(body), locals: adminLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid category payload' });
		expect(updateCategory).not.toHaveBeenCalled();
	});

	it('maps duplicate category updates to a conflict', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockRejectedValue(new CategoryDuplicateError());

		const response = await PATCH({ params: { id: 'category-1' }, request: request({ name: 'Practice' }), locals: adminLocals } as never);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: 'A category with this name already exists' });
	});

	it('maps a missing category update to not found', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(updateCategory).mockRejectedValue(new CategoryNotFoundError());

		const response = await PATCH({ params: { id: 'missing' }, request: request({ name: 'Practice' }), locals: adminLocals } as never);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'Category not found' });
	});

	it('deletes a category for an administrator in the default survey', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(deleteCategory).mockResolvedValue(true);

		const response = await DELETE({ params: { id: 'category-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(204);
		expect(await response.text()).toBe('');
		expect(ensureCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(deleteCategory).toHaveBeenCalledWith(databaseInstance, 'category-1', 'main-survey');
		expect(vi.mocked(ensureCategories).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(deleteCategory).mock.invocationCallOrder[0]);
	});

	it('maps a false deletion to not found', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(deleteCategory).mockResolvedValue(false);

		const response = await DELETE({ params: { id: 'missing' }, locals: adminLocals } as never);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'Category not found' });
	});

	it('maps a missing category delete to not found', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(deleteCategory).mockRejectedValue(new CategoryNotFoundError());

		const response = await DELETE({ params: { id: 'missing' }, locals: adminLocals } as never);

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'Category not found' });
	});

	it.each([
		['protected', new CategoryProtectedError()],
		['in-use', new CategoryInUseError()]
	])('maps a %s category delete to a conflict', async (_name, cause) => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(deleteCategory).mockRejectedValue(cause);

		const response = await DELETE({ params: { id: 'category-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: cause.message });
	});
});
