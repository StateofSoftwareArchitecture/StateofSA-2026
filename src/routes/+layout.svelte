<script lang="ts">
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { untrack } from 'svelte';
	import favicon from '#lib/assets/favicon.ico';
	import mainLogo from '#lib/assets/main logo transparency-01.png';
	import AnalyticsConsent from '#lib/components/AnalyticsConsent.svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import LogoutButton from '#lib/components/LogoutButton.svelte';
	import Profile from '#lib/components/Profile.svelte';
	import { pageView, type AnalyticsRouteCategory } from '../lib/analytics';
	import { provideLocaleContext } from '../lib/locales/context.svelte';
	import { translationsFor } from '../lib/locales';
	import type { LayoutProps } from './$types';
	import '../app.css';

	let { children, data }: LayoutProps = $props();
	const localeContext = provideLocaleContext(untrack(() => data.locale));
	const commonUi = $derived(translationsFor(localeContext.locale).commonUi);
	let menuOpen = $state(false);

	$effect(() => {
		const serverLocale = data.locale;
		if (serverLocale !== untrack(() => localeContext.locale)) localeContext.setLocale(serverLocale);
	});

	$effect(() => {
		if (typeof document !== 'undefined') document.documentElement.lang = localeContext.locale;
	});

	function toggleMenu() {
		menuOpen = !menuOpen;
	}
	async function handleLocaleChange(locale: typeof localeContext.locale) {
		localeContext.setLocale(locale);
		await invalidateAll();
	}


	function routeCategory(pathname: string): AnalyticsRouteCategory {
		if (pathname === '/survey' || pathname.startsWith('/survey/')) return 'survey';
		if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
		return 'public';
	}

	afterNavigate(({ to }) => {
		const pathname = to?.url.pathname ?? window.location.pathname;
		pageView(routeCategory(pathname));
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" sizes="180x180" href="#lib/assets/apple-touch-icon.png">
	<link rel="icon" type="image/png" sizes="32x32" href="#lib/assets/favicon-32x32.png">
	<link rel="icon" type="image/png" sizes="16x16" href="#lib/assets/favicon-16x16.png">
	<link rel="manifest" href="#lib/assets/site.webmanifest">
</svelte:head>

<a class="skip-link" href="#main-content">{commonUi.skipToMain}</a>

<header class="site-header">
	<a class="brand" href="/" aria-label={commonUi.brandHomeLabel}>
		<img class="brand-logo" src={mainLogo} alt={commonUi.brandName} />
	</a>

	<button class="menu-button" type="button" aria-expanded={menuOpen} aria-controls="main-navigation" onclick={toggleMenu}>
		<span class="sr-only">{commonUi.toggleNavigation}</span>
		<span></span><span></span>
	</button>

	<nav id="main-navigation" class={{ open: menuOpen }} aria-label={commonUi.primaryNavigation}>
		<a href="/">{commonUi.home}</a>
		<a href="/about">{commonUi.about}</a>
		<a href="/contact">{commonUi.contact}</a>
		{#if data.user}
			<Profile />
			<LogoutButton />
		{:else}
			<LoginButton />
		{/if}
		<LanguagePicker locale={localeContext.locale} onLocaleChange={handleLocaleChange} />
		<a class="nav-cta" href="/survey">{commonUi.takeSurvey} <span aria-hidden="true">↗</span></a>
	</nav>
</header>

<main id="main-content">
	{@render children()}
</main>

<footer class="site-footer">
	<div class="footer-brand">
		<img class="brand-logo" src={mainLogo} alt={commonUi.brandName} />
	</div>
	<div class="footer-links">
		<a href="/about">About</a>
		<a href="/contact">Contact</a>
		<a href="/survey">Survey portal</a>
		<a href="/privacy-policy">Privacy</a>
		<a href="/terms-of-service">Terms</a>
		{#if data.user?.roles.includes('admin')}<a href="/admin">Administration</a><a href="/admin/team">Team management</a>{/if}
	</div>
	<p class="copyright">2026 {commonUi.brandName}</p>
</footer>

<AnalyticsConsent />
