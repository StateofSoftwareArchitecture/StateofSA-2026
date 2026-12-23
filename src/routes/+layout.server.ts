import type { LayoutServerLoad } from './$types';
import { localeCookieName, parseLocale } from '../lib/locales';

export const load: LayoutServerLoad = ({ cookies, locals }) => ({
	user: locals.user,
	locale: parseLocale(cookies.get(localeCookieName))
});
