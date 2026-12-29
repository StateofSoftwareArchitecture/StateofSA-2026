<script lang="ts">
	import type { PageData } from './$types';
	import iconTile from '#lib/assets/icon logo transparency-02.png';
	import icePanelSponsor from '#lib/assets/icepanel-Logo-White.svg';
	import { getLocaleContext } from '../lib/locales/context.svelte';
	import { translationsFor } from '../lib/locales';

	let { data }: { data: PageData } = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).homeUi);

	const statusLabels = $derived<Record<PageData['surveyStatus'], string>>({
		closed: t.statusClosed,
		'opening-soon': t.statusOpeningSoon,
		open: t.statusOpen,
		unavailable: t.statusUnavailable
	});
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="hero" style:--icon-tile="url({iconTile})">
	<div class="hero-grid" aria-hidden="true"></div>
	<div class="hero-content">
		<p class="eyebrow"><span></span> {t.globalSurvey}</p>
		<h1>{t.heroTitleLine1}<br /><span>{t.heroTitleLine2}</span><br />{t.heroTitleLine3}</h1>
		<p class="hero-summary">{t.heroSummary}</p>
		<div class="hero-actions">
			<a class="button primary" href="/survey">{t.takeSurvey} <span aria-hidden="true">↗</span></a>
			<a class="text-link" href="/about">{t.learnMore}<span aria-hidden="true">→</span></a>
		</div>
	</div>
	<div class="hero-status">
		<p>{t.surveyStatus}</p>
		<strong><i></i> {statusLabels[data.surveyStatus]}</strong>
	</div>
</section>

<section class="sponsors" aria-labelledby="sponsors-heading">
	<p id="sponsors-heading">{t.supportedBy}</p>
	<div class="sponsor-list">
		<a class="sponsor-name sponsor-white-bg" href="https://icepanel.io" target="_blank" rel="noopener noreferrer">
			<img src={icePanelSponsor} alt={t.icePanelSponsorship} />
		</a>
	</div>
</section>

<section class="overview-section">
	<div class="section-heading">
		<p class="eyebrow">{t.researchEyebrow}</p>
		<h2>{t.researchTitleLead}<br /><span>{t.researchTitleAccent}</span></h2>
	</div>
	<div class="overview-copy">
		<p>{t.researchSummaryOne}</p>
		<p>{t.researchSummaryTwo}</p>
		<a class="text-link" href="/about">{t.readMethodology} <span aria-hidden="true">→</span></a>
	</div>
</section>

<section class="cta-section">
	<div>
		<p class="eyebrow">{t.addExperience}</p>
		<h2>{t.ctaTitleLead}<br />{t.ctaTitleAccent}</h2>
	</div>
	<div class="cta-copy">
		<p>{t.ctaSummary}</p>
		<a class="button primary" href="/survey">{t.beginSurvey} <span aria-hidden="true">↗</span></a>
	</div>
</section>
