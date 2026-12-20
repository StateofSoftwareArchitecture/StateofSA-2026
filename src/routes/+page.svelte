<svelte:head>
	<title>State of Software Architecture Survey</title>
	<meta name="description" content="Explore the people, practices, and systems shaping software architecture." />
</svelte:head>

<script lang="ts">
	import type { PageData } from './$types';
	import iconTile from '#lib/assets/icon logo transparency-02.png';
	import icePanelSponsor from '#lib/assets/icepanel_logo.png';

	let { data }: { data: PageData } = $props();

	const statusLabels: Record<PageData['surveyStatus'], string> = {
		closed: 'CLOSED',
		'opening-soon': 'OPENING SOON',
		open: 'OPEN',
		unavailable: 'STATUS UNAVAILABLE'
	};
</script>

<section class="hero" style:--icon-tile="url({iconTile})">
	<div class="hero-grid" aria-hidden="true"></div>
	<div class="hero-content">
		<p class="eyebrow"><span></span> 2026 Global Survey</p>
		<h1>THE STATE OF<br /><span>SOFTWARE</span><br />ARCHITECTURE</h1>
		<p class="hero-summary">A global view of how architecture decisions are made, scaled, and understood across modern software teams.</p>
		<div class="hero-actions">
			<a class="button primary" href="/survey">Take the survey <span aria-hidden="true">↗</span></a>
			<a class="text-link" href="/about">Learn more about the survey<span aria-hidden="true">→</span></a>
		</div>
	</div>
	<div class="hero-status">
		<p>Survey status</p>
		<strong><i></i> {statusLabels[data.surveyStatus]}</strong>
	</div>
</section>

<section class="sponsors" aria-labelledby="sponsors-heading">
	<p id="sponsors-heading">Supported by</p>
	<div class="sponsor-list">
		<div class="sponsor-name sponsor-white-bg">
      <a href="https://icepanel.io" target="_blank" rel="noopener noreferrer">
        <img src={icePanelSponsor} alt="Icepanel sponsorship" />
    </div>
	</div>
</section>

<section class="overview-section">
	<div class="section-heading">
		<p class="eyebrow">The research</p>
		<h2>Behind the diagrams.<br /><span>Inside the decisions.</span></h2>
	</div>
	<div class="overview-copy">
		<p>Software architecture is more than a technology map. It is the shared practice of making consequential decisions under uncertainty.</p>
		<p>This study captures how practitioners define architecture, measure impact, work across boundaries, and adapt as systems evolve.</p>
		<a class="text-link" href="/about">Read the methodology <span aria-hidden="true">→</span></a>
	</div>
</section>

<section class="cta-section">
	<div>
		<p class="eyebrow">Add your experience</p>
		<h2>Help define what<br />comes next.</h2>
	</div>
	<div class="cta-copy">
		<p>Your experience contributes to a clearer, more useful picture of software architecture around the world.</p>
		<a class="button primary" href="/survey">Begin the survey <span aria-hidden="true">↗</span></a>
	</div>
</section>
