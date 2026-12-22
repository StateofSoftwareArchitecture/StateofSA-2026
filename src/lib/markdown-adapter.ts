import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({
	breaks: true,
	html: false,
	linkify: true
});

markdown.renderer.rules.softbreak = () => '<br>';

export function renderMarkdown(value: string): string {
	return markdown.render(value);
}
