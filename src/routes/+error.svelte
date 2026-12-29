<script lang="ts">
	import { getLocaleContext } from '../lib/locales/context.svelte';
	import { translationsFor } from '../lib/locales';

	let { status }: { status: number } = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.notFound);
</script>

<svelte:head>
	<title>{status} — {t.title}</title>
	<meta name="description" content={t.description} />
</svelte:head>

<section class="page-hero error-page" role="alert">
	<p class="eyebrow">{status}</p>
	<h1>{t.title}</h1>
	<p class="lead">{t.description}</p>
	<a class="button primary" href="/">{t.returnHome}</a>
</section>
