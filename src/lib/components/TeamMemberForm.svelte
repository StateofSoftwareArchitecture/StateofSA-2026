<script lang="ts">
	import type { TeamMember, TeamMemberInput } from '../team';

	let {
		member = undefined,
		administrators = [],
		onsubmit,
		oncancel
	}: {
		member?: TeamMember;
		administrators?: Array<{ id: string; name: string; email: string }>;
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
		onsubmit({ name, bio, ...(accountId ? { accountId } : {}) });
	}
</script>

<form onsubmit={submit}>
	{#if administrators.length && !member}
		<label for="team-member-account">Administrator account (optional)</label>
		<select id="team-member-account" bind:value={accountId}>
			<option value="">No linked administrator</option>
			{#each administrators as administrator (administrator.id)}
				<option value={administrator.id}>{administrator.name} — {administrator.email}</option>
			{/each}
		</select>
	{/if}

	<label for="team-member-name">Name</label>
	<input id="team-member-name" name="name" bind:value={name} required />

	<label for="team-member-bio">Bio</label>
	<p class="field-hint">Blank lines create paragraphs. Use <code>- item</code> for bullets or <code>1. item</code> for numbered items.</p>
	<textarea id="team-member-bio" name="bio" rows="6" bind:value={bio} required></textarea>

	<div class="form-actions">
		<button class="button primary" type="submit">Save member</button>
		{#if oncancel}<button class="button secondary" type="button" onclick={oncancel}>Cancel</button>{/if}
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
</style>
