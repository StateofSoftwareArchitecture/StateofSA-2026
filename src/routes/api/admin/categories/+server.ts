import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { CategoryDuplicateError, CategoryInUseError, CategoryNotFoundError, CategoryProtectedError, CategoryValidationError } from '../../../../lib/admin/category-model';
import { defaultSurveyId } from '../../../../lib/server/admin-documents';
import { getDatabase } from '../../../../lib/server/mongodb';
import { createCategory, ensureCategories, listCategories } from '../../../../lib/server/categories';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : json({ error: 'Administrator access is required' }, { status: 403 });
}

function categoryError(cause: unknown): Response | null {
	if (cause instanceof CategoryValidationError) return json({ error: cause.message }, { status: 400 });
	if (cause instanceof CategoryNotFoundError) return json({ error: cause.message }, { status: 404 });
	if (cause instanceof CategoryDuplicateError || cause instanceof CategoryProtectedError || cause instanceof CategoryInUseError) {
		return json({ error: cause.message }, { status: 409 });
	}
	return null;
}

function invalidPayload(): Response {
	return json({ error: 'Invalid category payload' }, { status: 400 });
}

export const GET: RequestHandler = async ({ locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const database = await getDatabase();
		await ensureCategories(database, defaultSurveyId);
		return json({ categories: await listCategories(database, defaultSurveyId) });
	} catch (cause) {
		const response = categoryError(cause);
		if (response) return response;
		throw cause;
	}
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const database = await getDatabase();
		await ensureCategories(database, defaultSurveyId);
		let body: { name?: unknown; skippable?: unknown } | null;
		try {
			body = (await request.json()) as { name?: unknown; skippable?: unknown } | null;
		} catch {
			return invalidPayload();
		}
		const category = await createCategory(database, {
			name: body?.name,
			...(body?.skippable === undefined ? {} : { skippable: body.skippable }),
			surveyId: defaultSurveyId
		});
		return json({ category }, { status: 201 });
	} catch (cause) {
		const response = categoryError(cause);
		if (response) return response;
		throw cause;
	}
};
