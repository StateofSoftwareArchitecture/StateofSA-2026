import type { RequestHandler } from './$types';
import { CategoryInUseError, CategoryNotFoundError } from '../../../../../../lib/admin/category-model';
import { defaultSurveyId } from '../../../../../../lib/server/admin-documents';
import { getDatabase } from '../../../../../../lib/server/mongodb';
import { ensureCategories, recoverCategoryDeletion } from '../../../../../../lib/server/categories';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : Response.json({ error: 'Administrator access is required' }, { status: 403 });
}

export const POST: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const database = await getDatabase();
		await ensureCategories(database, defaultSurveyId);
		const recovered = await recoverCategoryDeletion(database, params.id, defaultSurveyId);
		return recovered
			? new Response(null, { status: 204 })
			: Response.json({ error: 'Category deletion marker not found' }, { status: 404 });
	} catch (cause) {
		if (cause instanceof CategoryNotFoundError) return Response.json({ error: cause.message }, { status: 404 });
		if (cause instanceof CategoryInUseError) return Response.json({ error: cause.message }, { status: 409 });
		throw cause;
	}
};
