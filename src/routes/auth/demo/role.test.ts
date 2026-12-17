import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../../lib/server/mongodb';
import { createLoginSession, setLoginCookie } from '../../../lib/server/auth';
import { GET } from './[role]/+server';

vi.mock('../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../lib/server/auth', () => ({
	createLoginSession: vi.fn(),
	setLoginCookie: vi.fn(),
	isLocalDemoAuthEnabled: (url: URL) => process.env.DEMO_AUTH === 'true' && url.hostname === 'localhost',
	isSafeReturnPath: (path: string | undefined): path is string => Boolean(path?.startsWith('/') && !path.startsWith('//'))
}));

const locals = { user: null };

function database(account: Record<string, unknown> | null) {
	return {
		collection: () => ({ findOne: vi.fn().mockResolvedValue(account) })
	} as never;
}

describe('/auth/demo/:role', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		process.env.DEMO_AUTH = 'true';
		vi.mocked(createLoginSession).mockResolvedValue('session-token');
	});

	it('creates a staff session and redirects to the requested path', async () => {
		vi.mocked(getDatabase).mockResolvedValue(database({ id: 'demo-staff', active: true, roles: ['admin'] }));

		const response = await GET({
			params: { role: 'staff' },
			url: new URL('http://localhost/auth/demo/staff?redirectTo=%2Fadmin'),
			cookies: { set: vi.fn() }
		} as never);

		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe('/admin');
		expect(createLoginSession).toHaveBeenCalledWith('demo-staff');
		expect(setLoginCookie).toHaveBeenCalledWith(expect.anything(), 'session-token', false);
	});

	it('rejects demo sign-in when disabled', async () => {
		process.env.DEMO_AUTH = 'false';
		const response = await GET({ params: { role: 'participant' }, url: new URL('http://localhost/auth/demo/participant'), cookies: { set: vi.fn() } } as never);

		expect(response.status).toBe(404);
	});

	it('rejects demo sign-in on a public hostname', async () => {
		vi.mocked(getDatabase).mockResolvedValue(database({ id: 'demo-staff', active: true, roles: ['admin'] }));
		const response = await GET({ params: { role: 'staff' }, url: new URL('https://survey.example.com/auth/demo/staff'), cookies: { set: vi.fn() } } as never);

		expect(response.status).toBe(404);
		expect(createLoginSession).not.toHaveBeenCalled();
	});
});
