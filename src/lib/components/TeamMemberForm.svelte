<script lang="ts">
	import type { TeamMember, TeamMemberInput } from '../team';

	let {
		member = undefined,
		onsubmit,
		oncancel
	}: {
		member?: TeamMember;
		onsubmit: (input: TeamMemberInput) => void;
		oncancel?: () => void;
	} = $props();

	let name = $state('');
	let bio = $state('');

	$effect(() => {
		name = member?.name ?? '';
		bio = member?.bio ?? '';
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		onsubmit({ name, bio });
	}
</script>

<form onsubmit={submit}>
	<label for="team-member-name">Name</label>
	<input id="team-member-name" name="name" bind:value={name} required />

	<label for="team-member-bio">Bio</label>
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

	input,
	textarea {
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
