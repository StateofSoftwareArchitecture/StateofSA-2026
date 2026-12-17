import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ locals }) => ({ user: locals.user });
