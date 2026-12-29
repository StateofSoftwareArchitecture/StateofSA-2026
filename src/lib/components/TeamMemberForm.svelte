<script lang="ts">
	import BusyIcon from './BusyIcon.svelte';
	import { Check } from '@lucide/svelte';
	import type { TeamMember, TeamMemberInput } from '../team';
	import { getLocaleContext } from '../locales/context.svelte';
	import { translationsFor } from '../locales';

	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.team.form);

	let {
		member = undefined,
		administrators = [],
		saving = false,
		onsubmit,
		oncancel
	}: {
		member?: TeamMember;
		administrators?: Array<{ id: string; name: string; email: string }>;
		saving?: boolean;
		onsubmit: (input: TeamMemberInput) => void;
		oncancel?: () => void;
	} = $props();

	let name = $state('');
	let bio = $state('');
	let accountId = $state('');

	$effect(() => {
		name = member?.name ?? '';
		bio = member?.bio ?? '';
		accountId = member?.accountId ?? '';
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		onsubmit({ name, bio, ...(accountId ? { accountId } : {}) });
	}
</script>

<form onsubmit={submit}>
	{#if administrators.length && !member}
		<label for="team-member-account">{t.accountLabel}</label>
		<select id="team-member-account" bind:value={accountId}>
			<option value="">{t.noLinkedAdministrator}</option>
			{#each administrators as administrator (administrator.id)}
				<option value={administrator.id}>{administrator.name} — {administrator.email}</option>
			{/each}
		</select>
	{/if}

	<label for="team-member-name">{t.nameLabel}</label>
	<input id="team-member-name" name="name" bind:value={name} required />

	<label for="team-member-bio">{t.bioLabel}</label>
	<p class="field-hint">{t.markdownHint}</p>
	<textarea id="team-member-bio" name="bio" rows="6" bind:value={bio} required></textarea>

	<div class="form-actions">
		<button class="button primary busy-button" type="submit" disabled={saving} aria-busy={saving}><BusyIcon busy={saving} icon={Check} />{saving ? t.saving : t.save}</button>
		{#if oncancel}<button class="button secondary" type="button" disabled={saving} onclick={oncancel}>{t.cancel}</button>{/if}
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 12px;
	}

	label {
		color: var(--accent);
		font-size: 13px;
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	.field-hint {
		margin: -4px 0 0;
		color: var(--muted);
		font-size: 12px;
		line-height: 1.4;
	}

	input,
	textarea,
	select {
		width: 100%;
		box-sizing: border-box;
		border: 1px solid var(--line);
		background: var(--secondary);
		color: var(--white);
		padding: 12px;
		font: inherit;
		resize: vertical;
	}

	.form-actions {
		display: flex;
		gap: 12px;
		margin-top: 8px;
	}

	.busy-button {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.busy-button:disabled,
	.form-actions button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
