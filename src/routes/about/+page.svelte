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
	<title>About — State of Software Architecture</title>
	<meta name="description" content="Purpose, scope, methodology, participation expectations, and privacy for the State of Software Architecture Survey." />
</svelte:head>

<section class="page-hero">
	<p class="eyebrow">About the study</p>
	<h1>Architecture practice, <span>in context.</span></h1>
	<p class="lead">A clear and practical view of how software architecture is understood, practiced, and evolving across teams worldwide.</p>
</section>

<section class="content-grid">
	<article class="feature-card wide">
		<p class="card-index">01</p>
		<h2>Purpose</h2>
		<p>Map the methods, systems, decisions, organizational conditions, and individual experiences shaping software architecture today.</p>
	</article>
	<article class="feature-card">
		<p class="card-index">02</p>
		<h2>Scope</h2>
		<p>The survey is designed for architects and practitioners across industries, organization sizes, technical domains, and career stages.</p>
	</article>
	<article class="feature-card">
		<p class="card-index">03</p>
		<h2>Privacy</h2>
		<p>Individual responses remain private. Public findings are aggregated and withheld where groups are too small or sensitive to report responsibly.</p>
	</article>
</section>

<section class="method-section">
	<div>
		<p class="eyebrow">Methodology</p>
		<h2>Designed for useful signals, not hype.</h2>
	</div>
	<ol class="method-list">
		<li><span>01</span><div><h3>Collect</h3><p>Participants contribute context about their role, environment, and architecture decisions.</p></div></li>
		<li><span>02</span><div><h3>Analyze</h3><p>Responses are reviewed for patterns and responsible sample limitations.</p></div></li>
		<li><span>03</span><div><h3>Publish</h3><p>Approved findings are shared in an understandable, privacy-preserving format.</p></div></li>
	</ol>
</section>

<section id="team" class="team-section" aria-labelledby="team-heading">
	<div class="team-intro">
		<p class="eyebrow">The survey team</p>
		<h2 id="team-heading">Meet the <span>team.</span></h2>
		<p class="lead">A small group making architecture practice easier to understand, discuss, and improve.</p>
	</div>

	<div class="section-heading">
		<p class="eyebrow">People behind the study</p>
		<h2>Different perspectives.<br /><span>One shared picture.</span></h2>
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

<section class="participation-panel">
	<div>
		<p class="eyebrow">Participation</p>
		<h2>Your perspective belongs here.</h2>
	</div>
	<a class="button primary" href="/survey">Take the survey <span aria-hidden="true">↗</span></a>
</section>

<style>
	.team-section {
		padding: 88px 5vw 110px;
	}

	.team-section > .team-intro {
		margin-bottom: 44px;
	}

	.team-section > .section-heading {
		margin-bottom: 44px;
	}

	.member-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 20px;
	}

	@media (max-width: 560px) {
		.team-section {
			padding: 70px 20px 80px;
		}
	}
</style>
