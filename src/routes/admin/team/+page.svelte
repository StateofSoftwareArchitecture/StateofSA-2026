<script lang="ts">
	import { onMount } from 'svelte';
	import TeamMemberCard from '../../../lib/components/TeamMemberCard.svelte';
	import TeamMemberForm from '../../../lib/components/TeamMemberForm.svelte';
	import { fetchAvailableAdministrators, fetchTeamMembers } from '../../../lib/team-client';
	import type { TeamMember, TeamMemberInput } from '../../../lib/team';

	let members = $state<TeamMember[]>([]);
	let administrators = $state<Array<{ id: string; name: string; email: string }>>([]);
	let loading = $state(true);
	let error = $state('');
	let editing = $state<TeamMember | undefined>();
	let formOpen = $state(false);
	let saving = $state(false);

	onMount(loadMembers);

	async function loadMembers() {
		loading = true;
		error = '';
		try {
			[members, administrators] = await Promise.all([fetchTeamMembers(), fetchAvailableAdministrators()]);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Unable to load team members';
		} finally {
			loading = false;
		}
	}

	async function saveMember(input: TeamMemberInput) {
		saving = true;
		error = '';
		try {
			const response = await fetch(editing ? `/api/team/${editing.id}` : '/api/team', {
				method: editing ? 'PUT' : 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(input)
			});
			if (!response.ok) throw new Error('Unable to save team member');
			formOpen = false;
			editing = undefined;
			await loadMembers();
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Unable to save team member';
		} finally {
			saving = false;
		}
	}

	async function removeMember(member: TeamMember) {
		if (!window.confirm(`Delete ${member.name}?`)) return;
		const response = await fetch(`/api/team/${member.id}`, { method: 'DELETE' });
		if (!response.ok) {
			error = 'Unable to delete team member';
			return;
		}
		await loadMembers();
	}
</script>

<svelte:head>
	<title>Team management — State of Software Architecture</title>
</svelte:head>

<section class="admin-team-page">
	<div class="page-heading">
		<div>
			<p class="eyebrow">Administration</p>
			<h1>Team members</h1>
			<p>Manage the text displayed on the public team page.</p>
		</div>
		<div class="heading-actions">
			<a class="button secondary" href="/admin">Back to admin</a>
			<button class="button primary" type="button" onclick={() => { editing = undefined; formOpen = true; }}>Add member</button>
		</div>
	</div>

	{#if error}<p class="form-error" role="alert">{error}</p>{/if}

	{#if formOpen}
		<div class="editor-card">
			<h2>{editing ? 'Edit member' : 'Add member'}</h2>
			{#key editing?.id ?? 'new'}
				<TeamMemberForm member={editing} {administrators} onsubmit={saveMember} oncancel={() => { formOpen = false; editing = undefined; }} />
			{/key}
			{#if saving}<p role="status">Saving…</p>{/if}
		</div>
	{/if}

	{#if loading}
		<p role="status">Loading team members…</p>
	{:else if members.length === 0}
		<p>No team members found.</p>
	{:else}
		<div class="member-grid">
			{#each members as member (member.id)}
				<div class="member-entry">
					<TeamMemberCard {member} />
					<div class="entry-actions">
						<button class="button secondary" type="button" onclick={() => { editing = member; formOpen = true; }}>Edit</button>
						{#if member.isAdministrator}<span class="protected-label">Administrator account</span>{/if}
						<button class="button danger-button" type="button" onclick={() => removeMember(member)}>Remove from team</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.admin-team-page {
		max-width: 1180px;
		margin: 0 auto;
		padding: 64px 5vw 100px;
	}

	.page-heading {
		display: flex;
		justify-content: space-between;
		align-items: end;
		gap: 24px;
		margin-bottom: 32px;
	}

	h1 {
		margin: 12px 0;
		color: var(--white);
	}

	.heading-actions,
	.entry-actions {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}

	.editor-card {
		max-width: 680px;
		margin-bottom: 36px;
		padding: 28px;
		background: var(--primary);
		border: 1px solid var(--line);
	}

	.editor-card h2 {
		margin-top: 0;
		color: var(--tertiary);
	}

	.member-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 20px;
	}

	.member-entry {
		display: grid;
		gap: 12px;
	}

	.protected-label {
		align-self: center;
		color: var(--accent);
		font-size: 12px;
	}

	@media (max-width: 700px) {
		.page-heading {
			align-items: flex-start;
			flex-direction: column;
		}
	}
</style>
