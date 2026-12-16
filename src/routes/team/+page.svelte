<script lang="ts">
	import { teamMembers } from '#lib/team';
</script>

<svelte:head>
	<title>Team — State of Software Architecture</title>
	<meta name="description" content="Meet the fictional team behind the State of Software Architecture Survey." />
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
	<div class="member-grid">
		{#each teamMembers as member (member.id)}
			<article class="member-card">
				<div class="member-avatar" aria-label={`Initials for ${member.name}`}>{member.initials}</div>
				<p class="eyebrow">{member.role}</p>
				<h3>{member.name}</h3>
				<p>{member.bio}</p>
			</article>
		{/each}
	</div>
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
		grid-template-columns: repeat(3, 1fr);
		gap: 20px;
	}

	.member-card {
		background: var(--primary);
		border: 1px solid var(--line);
		padding: 32px;
		min-height: 310px;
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
	}

	.member-card h3 {
		margin: 8px 0 14px;
		color: var(--white);
		font-size: 28px;
	}

	.member-card p:last-child {
		margin: 0;
	}

	@media (max-width: 900px) {
		.member-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 560px) {
		.team-grid {
			padding: 70px 20px 80px;
		}
	}
</style>
