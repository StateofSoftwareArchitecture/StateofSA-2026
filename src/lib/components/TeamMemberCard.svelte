<script lang="ts">
	import { renderMarkdown } from '../markdown-adapter';
	import type { TeamMember } from '../team';
	import { getLocaleContext } from '../locales/context.svelte';
	import { translationsFor } from '../locales';

	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.team);

	let { member }: { member: TeamMember } = $props();
	const initials = $derived(member.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase());
	let failedAvatarUrl = $state<string | undefined>();
	const avatarUrl = $derived(member.avatarUrl);

	let bioHtml = $derived(renderMarkdown(member.bio?.trim() ? member.bio : t.noBio));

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
	<div class="member-bio">{@html bioHtml}</div>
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

	.member-bio :global(p),
	.member-bio :global(ul),
	.member-bio :global(ol) {
		margin: 0;
	}

	.member-bio :global(ul),
	.member-bio :global(ol) {
		display: grid;
		gap: 8px;
		padding-left: 24px;
	}
</style>
