<script lang="ts">
	import type { TeamMember } from '../team';

	type ParagraphBlock = {
		type: 'paragraph';
		lines: string[];
	};

	type ListBlock = {
		type: 'unordered-list' | 'ordered-list';
		items: string[];
	};

	type BioBlock = ParagraphBlock | ListBlock;

	const fallbackBio = 'No bio has been added yet.';

	let { member }: { member: TeamMember } = $props();
	const initials = $derived(member.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase());
	let failedAvatarUrl = $state<string | undefined>();
	const avatarUrl = $derived(member.avatarUrl);

	function parseBio(value: string): BioBlock[] {
		const blocks: BioBlock[] = [];
		const lines = value.replace(/\r\n?/g, '\n').split('\n');
		let paragraphLines: string[] = [];
		let listType: ListBlock['type'] | undefined;
		let listItems: string[] = [];

		function flushParagraph() {
			if (paragraphLines.length > 0) {
				blocks.push({ type: 'paragraph', lines: paragraphLines });
				paragraphLines = [];
			}
		}

		function flushList() {
			if (listType && listItems.length > 0) {
				blocks.push({ type: listType, items: listItems });
				listType = undefined;
				listItems = [];
			}
		}

		for (const line of lines) {
			if (line.trim() === '') {
				flushParagraph();
				flushList();
				continue;
			}

			const unorderedItem = line.match(/^\s*[-*+]\s+(.+)$/);
			const orderedItem = line.match(/^\s*\d+\.\s+(.+)$/);
			const nextListType = unorderedItem ? 'unordered-list' : orderedItem ? 'ordered-list' : undefined;

			if (nextListType) {
				flushParagraph();
				if (listType !== nextListType) {
					flushList();
					listType = nextListType;
				}
				listItems.push((unorderedItem ?? orderedItem)?.[1] ?? '');
				continue;
			}

			flushList();
			paragraphLines.push(line);
		}

		flushParagraph();
		flushList();
		return blocks;
	}

	let bioBlocks = $derived(parseBio(member.bio?.trim() ? member.bio : fallbackBio));

	function handleAvatarError() {
		failedAvatarUrl = member.avatarUrl;
	}
</script>

<article class="member-card">
	{#if avatarUrl && failedAvatarUrl !== avatarUrl}
		<img class="member-avatar" src={avatarUrl} alt={member.name} width="72" height="72" onerror={handleAvatarError} />
	{:else}
		<div class="member-avatar" aria-hidden="true">{initials}</div>
	{/if}
	<h3>{member.name}</h3>
	<div class="member-bio">
		{#each bioBlocks as block}
			{#if block.type === 'paragraph'}
				<p>
					{#each block.lines as line, index}
						{#if index > 0}<br />{/if}{line}
					{/each}
				</p>
			{:else if block.type === 'unordered-list'}
				<ul>
					{#each block.items as item}<li>{item}</li>{/each}
				</ul>
			{:else}
				<ol>
					{#each block.items as item}<li>{item}</li>{/each}
				</ol>
			{/if}
		{/each}
	</div>
</article>

<style>
	.member-card {
		background: var(--primary);
		border: 1px solid var(--line);
		padding: 32px;
		min-height: 260px;
	}

	.member-avatar {
		display: grid;
		place-items: center;
		width: 72px;
		height: 72px;
		margin-bottom: 42px;
		border: 1px solid var(--accent);
		border-radius: 50%;
		color: var(--tertiary);
		font-size: 20px;
		font-weight: 700;
		letter-spacing: 0.08em;
		object-fit: cover;
	}

	.member-card h3 {
		margin: 8px 0 14px;
		color: var(--white);
		font-size: 28px;
	}

	.member-bio {
		display: grid;
		gap: 14px;
	}

	.member-bio p,
	.member-bio ul,
	.member-bio ol {
		margin: 0;
	}

	.member-bio ul,
	.member-bio ol {
		display: grid;
		gap: 8px;
		padding-left: 24px;
	}
</style>
