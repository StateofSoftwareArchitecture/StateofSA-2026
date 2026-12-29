import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryDuplicateError, CategoryValidationError } from '../../../../lib/admin/category-model';
import { getDatabase } from '../../../../lib/server/mongodb';
import { createCategory, ensureCategories, listCategories } from '../../../../lib/server/categories';
import { GET, POST } from './+server';

vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../lib/server/categories', () => ({
	createCategory: vi.fn(),
	ensureCategories: vi.fn(),
	listCategories: vi.fn()
}));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'participant-1', email: 'participant@example.com', name: 'Participant', roles: ['participant'] } };
const category = {
	id: 'category-1',
	surveyId: 'main-survey',
	name: 'Practice',
	displayPosition: 1,
	system: false,
	skippable: false,
	normalizedName: 'practice'
};

function request(body: unknown): Request {
	return new Request('http://localhost/api/admin/categories', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

function malformedRequest(): Request {
	return new Request('http://localhost/api/admin/categories', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: '{'
	});
}

function database() {
	return { collection: vi.fn() } as never;
}

describe('/api/admin/categories', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(ensureCategories).mockResolvedValue(undefined);
	});

	it('rejects participants from listing categories', async () => {
		const response = await GET({ locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(listCategories).not.toHaveBeenCalled();
	});

	it('rejects participants from creating categories', async () => {
		const response = await POST({ request: request({ name: 'Practice' }), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(createCategory).not.toHaveBeenCalled();
	});

	it('lists categories for an administrator in the default survey', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(listCategories).mockResolvedValue([category]);

		const response = await GET({ locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ categories: [category] });
		expect(ensureCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(listCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(vi.mocked(ensureCategories).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(listCategories).mock.invocationCallOrder[0]);
	});

	it('creates a category for an administrator in the default survey', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(createCategory).mockResolvedValue(category);

		const response = await POST({ request: request({ name: ' Practice ' }), locals: adminLocals } as never);

		expect(response.status).toBe(201);
		expect(await response.json()).toEqual({ category });
		expect(ensureCategories).toHaveBeenCalledWith(databaseInstance, 'main-survey');
		expect(createCategory).toHaveBeenCalledWith(databaseInstance, { name: ' Practice ', surveyId: 'main-survey' });
		expect(vi.mocked(ensureCategories).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createCategory).mock.invocationCallOrder[0]);
	});

	it('maps invalid category names to a bad request', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(createCategory).mockRejectedValue(new CategoryValidationError());

		const response = await POST({ request: request({ name: ' ' }), locals: adminLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Category name is required' });
	});
	it('maps malformed JSON to a bad request', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);

		const response = await POST({ request: malformedRequest(), locals: adminLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid category payload' });
		expect(createCategory).not.toHaveBeenCalled();
	});


	it('maps duplicate category names to a conflict', async () => {
		const databaseInstance = database();
		vi.mocked(getDatabase).mockResolvedValue(databaseInstance);
		vi.mocked(createCategory).mockRejectedValue(new CategoryDuplicateError());

		const response = await POST({ request: request({ name: 'Practice' }), locals: adminLocals } as never);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: 'A category with this name already exists' });
	});
});
