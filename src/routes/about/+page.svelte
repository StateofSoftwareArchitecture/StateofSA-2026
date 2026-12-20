<script lang="ts">
	import { onMount } from 'svelte';
	import mainLogo from '#lib/assets/main logo transparency-01.png';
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
	<article class="feature-card">
		<p class="card-index">01</p>
		<h2>Purpose</h2>
		<p>The Survey is meant to create greater transparency and understanding of software architecture practices and challenges across different contexts, disciplines, and environments. Since its inception in the mid 1950's, software architecture has continuously evolved.<br/><br/>
		Navigating the career path and day-to-day work of Software Architecture has been challenging. Understanding what good looks like seems to vary from team to team, what is effective is passed by word of mouth or by the small groups hosting conferences. The exchange of good ideas is slow, constrained, and frequently colored by personal experiences.<br/><br/>
		What artifacts work? What company's have a great architecture practice? What does 'great' even mean? How does AI change the way architecture is created, documented, and executed? None of these questions have confident answers. The State of Software Architecture Survey was created to provide that confidence.
	 </p>
	</article>
	<article class="feature-card logo-card">
		<img src={mainLogo} alt="State of Software Architecture" />
	</article>
	<article class="feature-card">
		<p class="card-index">02</p>
		<h2>Scope</h2>
		<p>The survey is designed for architects and practitioners across industries, organization sizes, technical domains, career stages, and geographic regions.<br/><br/>
			
			We currently directly support two disciplines: 
		</p>
		<ul>
			<li>Web / Distributed Systems</li>
			<li>Embedded / Firmware / OS Systems</li>
		</ul>
		<p>If you work in another discipline than what is listed above, we need your help! Join <a href="https://discord.gg/JwRnNhjGBt" target="_blank" rel="noopener noreferrer">our Discord server</a> to help form future surveys.</p>
	</article>
	<article class="feature-card">
		<p class="card-index">03</p>
		<h2>Privacy</h2>
		<p>Individual responses remain private. Public findings are aggregated and withheld where groups are too small or sensitive to report responsibly.</p>
	</article>
</section>

<section id="team" class="team-section" aria-labelledby="team-heading">
	<div class="team-intro">
		<p class="eyebrow">The survey team</p>
		<h2 id="team-heading">Meet the <span>team.</span></h2>
		<p class="lead">A small group of volunteers making architecture practice easier to understand, discuss, and improve.</p>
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

	.logo-card {
		display: grid;
		place-items: center;
		padding: 44px;
	}

	.logo-card img {
		width: 100%;
		max-width: auto;
		height: auto;
		object-fit: contain;
	}

	@media (max-width: 560px) {
		.team-section {
			padding: 70px 20px 80px;
		}
	}
</style>
