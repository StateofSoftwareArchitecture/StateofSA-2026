import type { RequestHandler } from './$types';
import { getDatabase } from '../../lib/server/mongodb';
import { unsubscribeByToken } from '../../lib/email/unsubscribe';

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

export const GET: RequestHandler = async ({ url }) => {
	const token = url.searchParams.get('token') ?? '';
	return response(
		`<!doctype html><title>Confirm unsubscribe</title><p>Use the button below to confirm that you no longer want future survey launch notifications.</p><form method="post" action="/unsubscribe"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Confirm unsubscribe</button></form>`
	);
};

export const POST: RequestHandler = async ({ request, url }) => {
	if (request.headers.get('origin') !== url.origin) {
		return response('Unsubscribe confirmation must come from this site.', 403);
	}

	const formData = await request.formData();
	const token = String(formData.get('token') ?? '');
	await unsubscribeByToken(await getDatabase(), token);
	return response('<!doctype html><title>Notification preference updated</title><p>You will not receive future survey launch notifications.</p>');
};
