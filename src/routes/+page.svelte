<svelte:head>
	<title>State of Software Architecture Survey</title>
	<meta name="description" content="Explore the people, practices, and systems shaping software architecture." />
</svelte:head>

<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const statusLabels: Record<PageData['surveyStatus'], string> = {
		closed: 'CLOSED',
		'opening-soon': 'OPENING SOON',
		open: 'OPEN',
		unavailable: 'STATUS UNAVAILABLE'
	};
</script>

<section class="hero">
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
		<div class="sponsor-name"><b>AXIOM</b><span>ARCHITECTURE</span></div>
		<div class="sponsor-mark" aria-label="Northstar Systems"><b>NS</b><span>NORTHSTAR</span></div>
		<div class="sponsor-name"><b>FIELD<span>/</span>WORK</b><span>ENGINEERING GROUP</span></div>
		<div class="sponsor-mark wide-mark" aria-label="Continuum Research"><b>◫</b><span>CONTINUUM</span></div>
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

<section class="findings-section" aria-labelledby="findings-heading">
	<div class="findings-heading">
		<p class="eyebrow">Latest findings</p>
		<h2 id="findings-heading">Signals from the field</h2>
	</div>
	<div class="findings-grid">
		<article>
			<p class="metric">68<span>%</span></p>
			<h3>Connect architecture to business outcomes</h3>
			<p>Participants reporting regular alignment between technical decisions and organizational goals.</p>
			<div class="bar"><i style="width:68%"></i></div>
		</article>
		<article>
			<p class="metric">41<span>%</span></p>
			<h3>Use formal decision records</h3>
			<p>Teams that document consequential architecture decisions as reusable records.</p>
			<div class="bar"><i style="width:41%"></i></div>
		</article>
		<article>
			<p class="metric">3.2<span>×</span></p>
			<h3>Higher confidence with shared context</h3>
			<p>Relative confidence reported when decision context is accessible across disciplines.</p>
			<div class="bar"><i style="width:76%"></i></div>
		</article>
	</div>
	<p class="findings-note">Illustrative preview — publication requires approved aggregated findings and collection context.</p>
</section>

<section class="cta-section">
	<div>
		<p class="eyebrow">Add your perspective</p>
		<h2>Help define what<br />comes next.</h2>
	</div>
	<div class="cta-copy">
		<p>Your experience contributes to a clearer, more useful picture of software architecture around the world.</p>
		<a class="button primary" href="/survey">Begin the survey <span aria-hidden="true">↗</span></a>
	</div>
</section>
