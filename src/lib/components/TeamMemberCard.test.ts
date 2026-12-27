/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import TeamMemberCard from './TeamMemberCard.svelte';

describe('TeamMemberCard', () => {
	it('renders injected member data without fetching', () => {
		render(TeamMemberCard, { member: { id: 'one', name: 'Maya Chen', bio: 'Researches architecture.' } });

		expect(screen.getByRole('heading', { name: 'Maya Chen' })).toBeTruthy();
		expect(screen.getByText('Researches architecture.')).toBeTruthy();
	});

	it('renders a Gravatar image and falls back to initials when it fails', async () => {
		const { container } = render(TeamMemberCard, {
			member: {
				id: 'one',
				name: 'Maya Chen',
				bio: 'Researches architecture.',
				avatarUrl: 'https://gravatar.com/avatar/example?s=144&d=404'
			}
		});

		const image = screen.getByRole('img', { name: 'Maya Chen' });
		expect(image.getAttribute('src')).toBe('https://gravatar.com/avatar/example?s=144&d=404');

		await fireEvent.error(image);

		expect(screen.queryByRole('img', { name: 'Maya Chen' })).toBeNull();
		expect(container.querySelector('.member-avatar')?.textContent).toBe('MC');
	});

	it('renders Markdown links as anchors', () => {
		const { container } = render(TeamMemberCard, {
			member: { id: 'one', name: 'Maya Chen', bio: 'Read [my work](https://example.com).' }
		});

		const link = container.querySelector('.member-bio a');
		expect(link?.textContent).toBe('my work');
		expect(link?.getAttribute('href')).toBe('https://example.com');
	});

	it('renders line breaks inside a paragraph', () => {
		const { container } = render(TeamMemberCard, {
			member: { id: 'one', name: 'Maya Chen', bio: 'First line\nSecond line' }
		});

		const paragraph = container.querySelector('.member-bio p');
		expect(paragraph).not.toBeNull();
		expect(paragraph?.querySelectorAll('br')).toHaveLength(1);
		expect(paragraph?.textContent).toBe('First lineSecond line');
	});

	it('renders contiguous unordered and ordered list items semantically', () => {
		const { container } = render(TeamMemberCard, {
			member: {
				id: 'one',
				name: 'Maya Chen',
				bio: '- Research\n- Teaching\n\n1. First step\n2. Second step'
			}
		});

		expect(container.querySelectorAll('.member-bio ul li')).toHaveLength(2);
		expect(container.querySelectorAll('.member-bio ol li')).toHaveLength(2);
		expect(container.querySelector('.member-bio ul')?.textContent).toContain('Research');
		expect(container.querySelector('.member-bio ol')?.textContent).toContain('Second step');
	});

	it('supports plus bullets and CRLF line endings', () => {
		const { container } = render(TeamMemberCard, {
			member: { id: 'one', name: 'Maya Chen', bio: '+ Research\r\n+ Teaching' }
		});

		expect(container.querySelectorAll('.member-bio ul li')).toHaveLength(2);
		expect(container.querySelector('.member-bio ul')?.textContent).toContain('Teaching');
	});

	it('preserves mixed paragraph and list block order', () => {
		const { container } = render(TeamMemberCard, {
			member: {
				id: 'one',
				name: 'Maya Chen',
				bio: 'Intro\ncontinues\n\n* One\n* Two\n\nClosing'
			}
		});

		const blocks = Array.from(container.querySelector('.member-bio')?.children ?? []);
		expect(blocks.map((block) => block.tagName)).toEqual(['P', 'UL', 'P']);
		expect(blocks[0]?.textContent).toBe('Introcontinues');
		expect(blocks[2]?.textContent).toBe('Closing');
	});

	it('renders HTML-looking bio content as text', () => {
		render(TeamMemberCard, {
			member: { id: 'one', name: 'Maya Chen', bio: '<script>alert(1)</script>' }
		});

		expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
		expect(document.querySelector('script')).toBeNull();
	});

	it.each(['', '   ', '\r\n'])('shows the fallback when no bio is available: %j', (bio) => {
		render(TeamMemberCard, { member: { id: 'one', name: 'Maya Chen', bio } });

		expect(screen.getByText('No bio has been added yet.')).toBeTruthy();
	});
});
