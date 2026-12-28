import { beforeEach, describe, expect, it, vi } from 'vitest';
import { unsubscribeByToken } from '../../lib/email/unsubscribe';
import { getDatabase } from '../../lib/server/mongodb';
import { GET, POST } from './+server';

vi.mock('../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../lib/email/unsubscribe', () => ({ unsubscribeByToken: vi.fn() }));

const database = { collection: vi.fn() };

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(getDatabase).mockResolvedValue(database as never);
	vi.mocked(unsubscribeByToken).mockResolvedValue(true);
});

describe('GET /unsubscribe', () => {
	it('shows a confirmation page without mutating consent', async () => {
		const response = await GET({ url: new URL('http://localhost/unsubscribe?token=opaque-token') } as never);

		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.text()).toContain('Confirm');
		expect(getDatabase).not.toHaveBeenCalled();
		expect(unsubscribeByToken).not.toHaveBeenCalled();
	});

	it('handles a missing token without mutating consent', async () => {
		const response = await GET({ url: new URL('http://localhost/unsubscribe') } as never);

		expect(response.status).toBe(200);
		expect(getDatabase).not.toHaveBeenCalled();
		expect(unsubscribeByToken).not.toHaveBeenCalled();
	});

	it('uses the locale cookie for the confirmation page', async () => {
		const response = await GET({
			url: new URL('http://localhost/unsubscribe?token=opaque-token'),
			cookies: { get: () => 'pt-BR' }
		} as never);

		expect(await response.text()).toContain('Confirmar cancelamento');
	});

	it('provides a same-origin POST confirmation endpoint', () => {
		expect(POST).toBeTypeOf('function');
	});

	it('updates consent only after the same-origin POST confirmation', async () => {
		if (typeof POST !== 'function') {
			expect(POST).toBeTypeOf('function');
			return;
		}

		const response = await POST({
			url: new URL('http://localhost/unsubscribe'),
			request: new Request('http://localhost/unsubscribe', {
				method: 'POST',
				headers: { origin: 'http://localhost', 'content-type': 'application/x-www-form-urlencoded' },
				body: 'token=opaque-token'
			})
		} as never);

		expect(response.status).toBe(200);
		expect(unsubscribeByToken).toHaveBeenCalledWith(database, 'opaque-token');
	});

	it('uses the locale cookie for the success page', async () => {
		const response = await POST({
			url: new URL('http://localhost:5173/unsubscribe'),
			request: new Request('http://localhost:5173/unsubscribe', {
				method: 'POST',
				headers: { origin: 'http://localhost:5173', 'content-type': 'application/x-www-form-urlencoded' },
				body: 'token=opaque-token'
			}),
			cookies: { get: () => 'pt-BR' }
		} as never);

		expect(await response.text()).toContain('Preferência de notificação atualizada');
	});

	it('rejects cross-origin unsubscribe POSTs without mutating consent', async () => {
		if (typeof POST !== 'function') {
			expect(POST).toBeTypeOf('function');
			return;
		}

		const response = await POST({
			url: new URL('http://localhost/unsubscribe'),
			request: new Request('http://localhost/unsubscribe', {
				method: 'POST',
				headers: { origin: 'https://attacker.example', 'content-type': 'application/x-www-form-urlencoded' },
				body: 'token=opaque-token'
			})
		} as never);

		expect(response.status).toBe(403);
		expect(unsubscribeByToken).not.toHaveBeenCalled();
	});
});
