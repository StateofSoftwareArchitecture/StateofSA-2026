import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConfiguredEmailDeliveryAdapter, ResendEmailDeliveryAdapter } from './adapters/resend-email-delivery-adapter';

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe('configured email delivery adapter', () => {
	it('does not dispatch when email delivery is not configured', () => {
		vi.stubEnv('EMAIL_PROVIDER', '');

		expect(createConfiguredEmailDeliveryAdapter()).toBeNull();
	});

	it('sends through Resend using the configured sender and API key', async () => {
		vi.stubEnv('EMAIL_PROVIDER', 'resend');
		vi.stubEnv('RESEND_API_KEY', 're_test_key');
		vi.stubEnv('EMAIL_FROM', 'State of SA <survey@example.com>');
		const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: 'resend-message-1' }));
		vi.stubGlobal('fetch', fetchMock);

		const adapter = createConfiguredEmailDeliveryAdapter();
		await expect(adapter?.send({ to: 'participant@example.com', subject: 'Survey live', html: '<p>Live</p>' })).resolves.toEqual({
			messageId: 'resend-message-1'
		});
		expect(fetchMock).toHaveBeenCalledWith(
			'https://api.resend.com/emails',
			expect.objectContaining({
				method: 'POST',
				headers: expect.objectContaining({ Authorization: 'Bearer re_test_key' })
			})
		);
	});

	it('passes a stable idempotency key to the provider request', async () => {
		const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: 'resend-message-2' }));
		vi.stubGlobal('fetch', fetchMock);
		const adapter = new ResendEmailDeliveryAdapter('re_test_key', 'State of SA <survey@example.com>');
		const message = {
			to: 'participant@example.com',
			subject: 'Survey live',
			html: '<p>Live</p>',
			idempotencyKey: 'main-survey:publication:1:google-account'
		};

		await adapter.send(message as never);

		expect(fetchMock).toHaveBeenCalledWith(
			'https://api.resend.com/emails',
			expect.objectContaining({
				headers: expect.objectContaining({ 'Idempotency-Key': message.idempotencyKey })
			})
		);
	});

	it('aborts a provider request that exceeds the configured timeout', async () => {
		const fetchMock = vi.fn((_url: string, init: RequestInit) => {
			const { promise, reject } = Promise.withResolvers<Response>();
			init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
			return promise;
		});
		vi.stubGlobal('fetch', fetchMock);
		const Adapter = ResendEmailDeliveryAdapter as unknown as new (apiKey: string, from: string, endpoint: string, timeoutMs: number) => ResendEmailDeliveryAdapter;
		const adapter = new Adapter('re_test_key', 'State of SA <survey@example.com>', 'https://email.test/send', 5);

		await expect(adapter.send({ to: 'participant@example.com', subject: 'Survey live', html: '<p>Live</p>' })).rejects.toThrow(/timed out/i);
	});
});
