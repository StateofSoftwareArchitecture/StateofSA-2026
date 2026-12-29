import type { RequestHandler } from './$types';
import { getDatabase } from '../../lib/server/mongodb';
import { unsubscribeByToken } from '../../lib/email/unsubscribe';
import { localeCookieName, parseLocale, translationsFor } from '../../lib/locales';

const responseHeaders = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;'
	})[character] ?? character);
}

function response(body: string, status = 200): Response {
	return new Response(body, { status, headers: responseHeaders });
}

export const GET: RequestHandler = async ({ url, cookies }) => {
	const token = url.searchParams.get('token') ?? '';
	const t = translationsFor(parseLocale(cookies?.get(localeCookieName))).pageUi.unsubscribe;
	return response(
		`<!doctype html><title>${t.confirmTitle}</title><p>${t.confirmDescription}</p><form method="post" action="/unsubscribe"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">${t.confirmButton}</button></form>`
	);
};

export const POST: RequestHandler = async ({ request, url, cookies }) => {
	const t = translationsFor(parseLocale(cookies?.get(localeCookieName))).pageUi.unsubscribe;
	if (request.headers.get('origin') !== url.origin) {
		return response(t.originError, 403);
	}

	const formData = await request.formData();
	const token = String(formData.get('token') ?? '');
	await unsubscribeByToken(await getDatabase(), token);
	return response(`<!doctype html><title>${t.successTitle}</title><p>${t.successDescription}</p>`);
};
