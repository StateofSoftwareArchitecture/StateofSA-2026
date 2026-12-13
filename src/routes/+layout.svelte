<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import {
		createAnalyticsClient,
		getAnalyticsConsent,
		getAnalyticsStorage,
		setAnalyticsConsent,
		type AnalyticsClient,
		type AnalyticsConsent,
		type AnalyticsStorage
	} from '../lib/analytics';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import LogoutButton from '#lib/components/LogoutButton.svelte';
	import Profile from '#lib/components/Profile.svelte';
	import type { LayoutProps } from './$types';
	import '../app.css';

	let { children, data }: LayoutProps = $props();
	let locale = $state('EN');
	let menuOpen = $state(false);
	let consent = $state<AnalyticsConsent>('unknown');
	let consentReady = $state(false);
	let consentSettingsOpen = $state(false);
	let analyticsStorage: AnalyticsStorage | undefined;
	let analyticsClient: AnalyticsClient | null = null;
	let lastTrackedPath = '';
	let consentDialog = $state<HTMLDivElement>();
	let privacyPreferencesButton = $state<HTMLButtonElement>();

	function toggleMenu() {
		menuOpen = !menuOpen;
	}

	function trackPage(url: URL) {
		if (!analyticsClient) return;

		const pathKey = `${url.pathname}${url.search}`;
		if (pathKey === lastTrackedPath) return;
		lastTrackedPath = pathKey;
		analyticsClient.trackPageView({
			url,
			title: document.title,
			referrer: document.referrer
		});
	}

	function enableAnalytics() {
		analyticsClient?.revoke();
		analyticsClient = createAnalyticsClient({ consent: 'granted' });
		if (analyticsClient) trackPage(new URL(window.location.href));
	}

	async function focusConsentDialog() {
		await tick();
		consentDialog?.querySelector<HTMLButtonElement>('button')?.focus();
	}

	async function closeConsentSettings() {
		consentSettingsOpen = false;
		await tick();
		privacyPreferencesButton?.focus();
	}

	async function openConsentSettings() {
		consentSettingsOpen = true;
		await focusConsentDialog();
	}

	async function chooseConsent(nextConsent: Exclude<AnalyticsConsent, 'unknown'>) {
		setAnalyticsConsent(analyticsStorage, nextConsent);
		consent = nextConsent;
		consentSettingsOpen = false;

		if (nextConsent === 'granted') {
			enableAnalytics();
		} else {
			analyticsClient?.revoke();
			analyticsClient = null;
		}

		await tick();
		privacyPreferencesButton?.focus();
	}

	afterNavigate(({ to }) => {
		if (consentReady && to?.url) trackPage(to.url);
	});

	onMount(() => {
		analyticsStorage = getAnalyticsStorage();
		consent = getAnalyticsConsent(analyticsStorage);
		consentReady = true;
		if (consent === 'granted') {
			enableAnalytics();
		} else {
			void focusConsentDialog();
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

<header class="site-header">
	<a class="brand" href="/" aria-label="State of Software Architecture home">
		<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
		<span>STATE OF<br /><strong>SOFTWARE ARCHITECTURE</strong></span>
	</a>

	<button class="menu-button" type="button" aria-expanded={menuOpen} aria-controls="main-navigation" onclick={toggleMenu}>
		<span class="sr-only">Toggle navigation</span>
		<span></span><span></span>
	</button>

	<nav id="main-navigation" class={{ open: menuOpen }} aria-label="Primary navigation">
		<a href="/">Home</a>
		<a href="/about">About</a>
		<a href="/contact">Contact</a>
		{#if data.user}
			<Profile />
			<LogoutButton />
		{:else}
			<LoginButton />
		{/if}
		<div class="locale-picker">
			<label class="sr-only" for="locale">Language</label>
			<select id="locale" bind:value={locale} aria-label="Language">
				<option>EN</option>
				<option disabled>ES</option>
				<option disabled>AR</option>
			</select>
		</div>
		<a class="nav-cta" href="/survey">Take the survey <span aria-hidden="true">↗</span></a>
	</nav>
</header>

{#if consentReady && (consent === 'unknown' || consentSettingsOpen)}
	<div
		class="analytics-consent"
		role="dialog"
		aria-labelledby="analytics-consent-heading"
		aria-describedby="analytics-consent-description"
		bind:this={consentDialog}
	>
		<div>
			<p class="eyebrow">Privacy choices</p>
			<h2 id="analytics-consent-heading">Help us improve the survey site</h2>
			<p id="analytics-consent-description">
				We use optional, privacy-safe analytics to understand which pages are useful and how visitors find the survey.
				Analytics stays off until you opt in; we do not send names, email addresses, or cross-site identifiers.
			</p>
		</div>
		<div class="analytics-consent-actions">
			<button class="button primary" type="button" onclick={() => chooseConsent('granted')}>Allow analytics</button>
			<button class="button secondary" type="button" onclick={() => chooseConsent('denied')}>Decline analytics</button>
			{#if consent !== 'unknown'}
				<button class="quiet-button" type="button" onclick={() => closeConsentSettings()}>Cancel</button>
			{/if}
		</div>
	</div>
{:else if consentReady}
	<button
		class="analytics-preferences"
		type="button"
		bind:this={privacyPreferencesButton}
		onclick={() => openConsentSettings()}
	>
		Privacy settings
	</button>
{/if}

<main id="main-content">
	{@render children()}
</main>

<footer class="site-footer">
	<div class="footer-brand">
		<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
		<p>State of Software<br />Architecture</p>
	</div>
	<div class="footer-links">
		<a href="/about">About</a>
		<a href="/contact">Contact</a>
		<a href="/survey">Survey portal</a>
		{#if data.user?.roles.includes('admin')}<a href="/admin">Administration</a>{/if}
	</div>
	<p class="copyright">© 2026 State of Software Architecture</p>
</footer>
