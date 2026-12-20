import { describe, expect, it } from 'vitest';
import { publicationEventKey, resolvePublicationTransition } from './publication-trigger';

describe('survey publication notification trigger', () => {
	it('creates a new notification event only on an unpublished-to-published transition', () => {
		expect(resolvePublicationTransition('draft', true, 0)).toEqual({ shouldNotify: true, publicationVersion: 1 });
		expect(resolvePublicationTransition('published', true, 1)).toEqual({ shouldNotify: false, publicationVersion: 1 });
		expect(resolvePublicationTransition('draft', false, 1)).toEqual({ shouldNotify: false, publicationVersion: 1 });
	});

	it('treats an active survey as already published and keys events by version', () => {
		expect(resolvePublicationTransition('active', true, 4)).toEqual({ shouldNotify: false, publicationVersion: 4 });
		expect(resolvePublicationTransition('closed', true, 4)).toEqual({ shouldNotify: false, publicationVersion: 4 });
		expect(publicationEventKey('main-survey', 4)).toBe('main-survey:publication:4');
	});

	it('records a publication version without sending before the scheduled launch date', () => {
		expect(resolvePublicationTransition('draft', true, 0, '2099-01-15')).toEqual({
			shouldNotify: false,
			publicationVersion: 1
		});
	});
});
