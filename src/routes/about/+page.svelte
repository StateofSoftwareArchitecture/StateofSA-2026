<script lang="ts">
	import { onMount } from 'svelte';
	import mainLogo from '#lib/assets/main logo transparency-01.png';
	import TeamMemberCard from '../../lib/components/TeamMemberCard.svelte';
	import { fetchTeamMembers } from '../../lib/team-client';
	import type { TeamMember } from '../../lib/team';
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';

	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.about);
	let members = $state<TeamMember[]>([]);
	let loading = $state(true);
	let error = $state('');

	onMount(async () => {
		try {
			members = await fetchTeamMembers();
		} catch {
			error = t.loadError;
		} finally {
			loading = false;
		}
	});
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="page-hero">
	<p class="eyebrow">{t.eyebrow}</p>
	<h1>{t.title} <span>{t.titleAccent}</span></h1>
	<p class="lead">{t.lead}</p>
</section>

<section class="content-grid">
	<article class="feature-card">
		<p class="card-index">01</p>
		<h2>{t.purposeTitle}</h2>
		{#each t.purposeParagraphs as paragraph}<p>{paragraph}</p>{/each}
	</article>
	<article class="feature-card logo-card">
		<img src={mainLogo} alt={t.logoAlt} />
	</article>
	<article class="feature-card">
		<p class="card-index">02</p>
		<h2>{t.scopeTitle}</h2>
		{#each t.scopeParagraphs as paragraph}<p>{paragraph}</p>{/each}
		<ul>{#each t.disciplines as discipline}<li>{discipline}</li>{/each}</ul>
		<p>{t.discordHelp} <a href="https://discord.gg/JwRnNhjGBt" target="_blank" rel="noopener noreferrer">{t.discordLink}</a></p>
	</article>
	<article class="feature-card">
		<p class="card-index">03</p>
		<h2>{t.privacyTitle}</h2>
		<p>{t.privacyBody}</p>
	</article>
</section>

<section id="team" class="team-section" aria-labelledby="team-heading">
	<div class="team-intro">
		<p class="eyebrow">{t.teamEyebrow}</p>
		<h2 id="team-heading">{t.teamTitle} <span>{t.teamTitleAccent}</span></h2>
		<p class="lead">{t.teamLead}</p>
	</div>

	{#if loading}
		<p role="status">{t.loading}</p>
	{:else if error}
		<p class="form-error" role="alert">{error}</p>
	{:else if members.length === 0}
		<p>{t.empty}</p>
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
		<p class="eyebrow">{t.participationEyebrow}</p>
		<h2>{t.participationTitle}</h2>
	</div>
	<a class="button primary" href="/survey">{t.takeSurvey} <span aria-hidden="true">↗</span></a>
</section>

<style>
	.team-section {
		padding: 88px 5vw 110px;
	}

	.team-section > .team-intro {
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
