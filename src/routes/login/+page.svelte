<script lang="ts">
	import type { PageProps } from './$types';
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';

	let { data }: PageProps = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.auth);
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="app-shell auth-shell">
	<div class="app-panel">
		<p class="eyebrow">{t.accountEyebrow}</p>
		<h1>{t.signInTitle}</h1>
		<p>{t.signInDescription}</p>

		{#if data.errorMessage}
			<p class="form-error" role="alert">{data.errorMessage}</p>
		{/if}
		{#if data.statusMessage}
			<p class="success-message" role="status">{data.statusMessage}</p>
		{/if}
		{#if data.providers.length || data.auth0Configured}
			<div class="provider-list">
				{#if data.auth0Configured}
					<a class="button auth0-button provider-button" href={`/auth/auth0/login?redirectTo=${encodeURIComponent(data.redirectTo)}`}>
						<span class="auth0-mark" aria-hidden="true">A</span>
						{t.continueWith} Auth0
					</a>
					<p class="auth0-caption">{t.auth0Caption}</p>
				{/if}
				{#each data.providers as provider (provider.id)}
					<a class="button secondary provider-button" href={`/auth/${provider.id}?redirectTo=${encodeURIComponent(data.redirectTo)}`}>
						{t.continueWith} {provider.name}
					</a>
				{/each}
			</div>
		{:else}
			<p class="form-error" role="status">{t.unavailable}</p>
		{/if}

		{#if data.demoAuthEnabled}
			<div class="demo-login">
				<p class="eyebrow">{t.demoEyebrow}</p>
				<a class="button secondary provider-button" href="/auth/demo/staff?redirectTo=%2Fadmin">{t.demoStaff}</a>
				<a class="button secondary provider-button" href={`/auth/demo/participant?redirectTo=${encodeURIComponent(data.redirectTo)}`}>{t.demoParticipant}</a>
			</div>
		{/if}

		<p class="privacy-note">{t.privacyNote}</p>
	</div>
</section>
