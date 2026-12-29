import { beforeEach, describe, expect, it, vi } from 'vitest';

let sentryWrapperUsed = false;
const sentryHandle = vi.fn(() => async ({ event, resolve }: { event: unknown; resolve: (event: unknown) => unknown }) => {
	sentryWrapperUsed = true;
	return resolve(event);
});
const handleErrorWithSentry = vi.fn(() => vi.fn());

vi.mock('@sentry/sveltekit', () => ({
	handleErrorWithSentry,
	init: vi.fn(),
	sentryHandle
}));

vi.mock('@sveltejs/kit', () => ({
	redirect: (status: number, location: string) => {
		throw { status, location };
	},
	error: (status: number, message: string) => {
		throw { status, body: { message } };
	}
}));

type TestHandle = (input: { event: unknown; resolve: (event: unknown) => unknown }) => unknown;

vi.mock('@sveltejs/kit/hooks', () => ({
	sequence: (first: TestHandle, second: TestHandle) =>
		async ({ event, resolve }: { event: unknown; resolve: (event: unknown) => unknown }) =>
			first({ event, resolve: (nextEvent: unknown) => second({ event: nextEvent, resolve }) })
}));

vi.mock('./lib/server/auth', () => ({
	getAuthenticatedUser: vi.fn()
}));

vi.mock('./lib/server/demo-auth', () => ({
	initializeDemoAccounts: vi.fn().mockResolvedValue(undefined),
	isDemoAccount: (id: string) => id === 'demo-staff' || id === 'demo-participant',
	isLocalDemoRequest: () => false
}));

const { getAuthenticatedUser } = await import('./lib/server/auth');
const { handle } = await import('./hooks.server');

const authenticatedUser = (roles: string[]) => ({
	id: 'account-id',
	email: 'person@example.com',
	name: 'Person',
	roles
});

function event(routeId: string, requestUrl = `http://localhost${routeId}`, method = 'GET') {
	const request = new Request(requestUrl, { method });
	return {
		cookies: {},
		locals: {},
		request,
		route: { id: routeId },
		url: new URL(requestUrl)
	};
}

beforeEach(() => {
	vi.mocked(getAuthenticatedUser).mockReset();
	sentryWrapperUsed = false;
});

describe('server hook composition', () => {
	it('keeps the Sentry wrapper around the application handle', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('ok'));

		await expect(handle({ event: event('/'), resolve } as never)).resolves.toBeInstanceOf(Response);

		expect(sentryWrapperUsed).toBe(true);
	});

	it('redirects unauthenticated users from protected routes to login', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('should not resolve'));

		await expect(
			handle({ event: event('/admin', 'http://localhost/admin?tab=users'), resolve } as never)
		).rejects.toMatchObject({
			status: 303,
			location: '/login?redirectTo=%2Fadmin%3Ftab%3Dusers'
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('does not preserve SvelteKit internal data-request parameters in login redirects', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('should not resolve'));
		const requestEvent = event('/admin', 'http://localhost/admin/__data.json?x-sveltekit-invalidated=100');
		requestEvent.url = new URL('http://localhost/admin?tab=users');

		await expect(handle({ event: requestEvent, resolve } as never)).rejects.toMatchObject({
			status: 303,
			location: '/login?redirectTo=%2Fadmin%3Ftab%3Dusers'
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('keeps ordinary unauthenticated survey requests protected', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('should not resolve'));

		await expect(handle({ event: event('/survey'), resolve } as never)).rejects.toMatchObject({
			status: 303,
			location: '/login?redirectTo=%2Fsurvey'
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('allows unauthenticated GET invite previews through to the loader', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('invite preview'));

		const response = await handle({
			event: event('/survey', 'http://localhost/survey?invite=opaque-token'),
			resolve
		} as never);

		expect(await response.text()).toBe('invite preview');
		expect(resolve).toHaveBeenCalledOnce();
	});

	it('keeps invite-bearing survey POST requests protected', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(null);
		const resolve = vi.fn(async () => new Response('should not resolve'));

		await expect(handle({
			event: event('/survey', 'http://localhost/survey?invite=opaque-token', 'POST'),
			resolve
		} as never)).rejects.toMatchObject({
			status: 303,
			location: '/login?redirectTo=%2Fsurvey%3Finvite%3Dopaque-token'
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('returns the existing forbidden error for non-admin users on admin routes', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(authenticatedUser(['participant']));
		const resolve = vi.fn(async () => new Response('should not resolve'));

		await expect(handle({ event: event('/admin'), resolve } as never)).rejects.toMatchObject({
			status: 403,
			body: { message: 'Administrator access is required' }
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('passes authorized requests through to resolve', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue(authenticatedUser(['admin']));
		const resolve = vi.fn(async () => new Response('authorized'));
		const requestEvent = event('/admin');

		const response = await handle({ event: requestEvent, resolve } as never);

		expect(response).toBeInstanceOf(Response);
		expect(await response.text()).toBe('authorized');
		expect(resolve).toHaveBeenCalledWith(requestEvent);
	});

	it('does not authorize an existing demo session outside local demo mode', async () => {
		vi.mocked(getAuthenticatedUser).mockResolvedValue({ ...authenticatedUser(['admin']), id: 'demo-staff' });

		await expect(handle({ event: event('/admin'), resolve: vi.fn() } as never))
			.rejects.toMatchObject({ status: 303 });
	});
});
