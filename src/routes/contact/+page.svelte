<script lang="ts">
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';

	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.contact);
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="page-hero contact-hero">
	<p class="eyebrow">{t.eyebrow}</p>
	<h1>{t.title} <span>{t.titleAccent}</span></h1>
	<p class="lead">{t.lead}</p>
</section>

<section class="contact-grid">
	<div class="contact-card">
		<p class="eyebrow">{t.surveyTeamEyebrow}</p>
		<h2>{t.generalInquiries}</h2>
		<a href="https://x.com/stateofsoftarch" target="_blank" rel="noopener noreferrer">{t.twitter}</a>
	</div>
	<div class="contact-card">
		<p class="eyebrow">{t.discordEyebrow}</p>
		<h2>{t.discordHeading}</h2>
		<a href="https://discord.gg/JwRnNhjGBt" target="_blank" rel="noopener noreferrer">{t.discordLink}</a>
	</div>
	<div class="contact-card">
		<p class="eyebrow">{t.redditEyebrow}</p>
		<h2>{t.redditHeading}</h2>
		<a href="https://www.reddit.com/r/softwarearchitecture/" target="_blank" rel="noopener noreferrer">{t.redditLink}</a>
	</div>
</section>
