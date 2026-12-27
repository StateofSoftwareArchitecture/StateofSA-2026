import type { RequestHandler } from './$types';
import { CategoryDuplicateError, CategoryInUseError, CategoryNotFoundError, CategoryProtectedError, CategoryValidationError } from '../../../../../lib/admin/category-model';
import { defaultSurveyId } from '../../../../../lib/server/admin-documents';
import { getDatabase } from '../../../../../lib/server/mongodb';
import { deleteCategory, ensureCategories, updateCategory, type CategoryUpdateInput } from '../../../../../lib/server/categories';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : Response.json({ error: 'Administrator access is required' }, { status: 403 });
}

function categoryError(cause: unknown): Response | null {
	if (cause instanceof CategoryValidationError) return Response.json({ error: cause.message }, { status: 400 });
	if (cause instanceof CategoryNotFoundError) return Response.json({ error: cause.message }, { status: 404 });
	if (cause instanceof CategoryDuplicateError || cause instanceof CategoryProtectedError || cause instanceof CategoryInUseError) {
		return Response.json({ error: cause.message }, { status: 409 });
	}
	return null;
}

function invalidPayload(): Response {
	return Response.json({ error: 'Invalid category payload' }, { status: 400 });
}

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const database = await getDatabase();
		await ensureCategories(database, defaultSurveyId);
		let body: { name?: unknown; displayPosition?: unknown; skippable?: unknown; skipButtonText?: unknown } | null;
		try {
			body = (await request.json()) as { name?: unknown; displayPosition?: unknown; skippable?: unknown; skipButtonText?: unknown } | null;
		} catch {
			return invalidPayload();
		}
		if (
			body === null ||
			typeof body !== 'object' ||
			Array.isArray(body) ||
			(!Object.hasOwn(body, 'name') && !Object.hasOwn(body, 'displayPosition') && !Object.hasOwn(body, 'skippable') && !Object.hasOwn(body, 'skipButtonText'))
		) {
			return invalidPayload();
		}
		const input: CategoryUpdateInput = { surveyId: defaultSurveyId };
		if (Object.hasOwn(body, 'name')) input.name = body.name;
		if (Object.hasOwn(body, 'displayPosition')) input.displayPosition = body.displayPosition as number;
		if (Object.hasOwn(body, 'skippable')) input.skippable = body.skippable;
		if (Object.hasOwn(body, 'skipButtonText')) input.skipButtonText = body.skipButtonText;
		const category = await updateCategory(database, params.id, input);
		return Response.json({ category });
	} catch (cause) {
		const response = categoryError(cause);
		if (response) return response;
		throw cause;
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const database = await getDatabase();
		await ensureCategories(database, defaultSurveyId);
		const deleted = await deleteCategory(database, params.id, defaultSurveyId);
		return deleted ? new Response(null, { status: 204 }) : Response.json({ error: 'Category not found' }, { status: 404 });
	} catch (cause) {
		const response = categoryError(cause);
		if (response) return response;
		throw cause;
	}
};
