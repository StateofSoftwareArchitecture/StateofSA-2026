<script lang="ts">
	import { onMount } from 'svelte';
	import TeamMemberCard from '../../lib/components/TeamMemberCard.svelte';
	import { fetchTeamMembers } from '../../lib/team-client';
	import type { TeamMember } from '../../lib/team';

	let members = $state<TeamMember[]>([]);
	let loading = $state(true);
	let error = $state('');

	onMount(async () => {
		try {
			members = await fetchTeamMembers();
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Unable to load team members';
		} finally {
			loading = false;
		}
	});
</script>

<svelte:head>
	<title>Team — State of Software Architecture</title>
	<meta name="description" content="Meet the team behind the State of Software Architecture Survey." />
</svelte:head>

<section class="page-hero">
	<p class="eyebrow">The survey team</p>
	<h1>Meet the <span>team.</span></h1>
	<p class="lead">A small group making architecture practice easier to understand, discuss, and improve.</p>
</section>

<section class="team-grid" aria-labelledby="team-heading">
	<div class="section-heading">
		<p class="eyebrow">People behind the study</p>
		<h2 id="team-heading">Different perspectives.<br /><span>One shared picture.</span></h2>
	</div>

	{#if loading}
		<p role="status">Loading team members…</p>
	{:else if error}
		<p class="form-error" role="alert">{error}</p>
	{:else if members.length === 0}
		<p>No team members have been added yet.</p>
	{:else}
		<div class="member-grid">
			{#each members as member (member.id)}
				<TeamMemberCard {member} />
			{/each}
		</div>
	{/if}
</section>

<style>
	.team-grid {
		padding: 88px 5vw 110px;
	}

	.team-grid > .section-heading {
		margin-bottom: 44px;
	}

	.member-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 20px;
	}

	@media (max-width: 560px) {
		.team-grid {
			padding: 70px 20px 80px;
		}
	}
</style>
