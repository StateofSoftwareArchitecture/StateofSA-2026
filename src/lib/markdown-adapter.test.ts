import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown-adapter';

describe('renderMarkdown', () => {
	it('renders standard Markdown links and formatting', () => {
		const html = renderMarkdown('Read **[my work](https://example.com)**.');

		expect(html).toContain('<strong><a href="https://example.com">my work</a></strong>');
		expect(html).toContain('<p>');
	});

	it('keeps raw HTML escaped', () => {
		const html = renderMarkdown('<script>alert(1)</script>');

		expect(html).not.toContain('<script>');
		expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
	});
});
