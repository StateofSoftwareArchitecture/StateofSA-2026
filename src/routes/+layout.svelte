<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import favicon from '#lib/assets/favicon.svg';
	import AnalyticsConsent from '#lib/components/AnalyticsConsent.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import LogoutButton from '#lib/components/LogoutButton.svelte';
	import Profile from '#lib/components/Profile.svelte';
	import { pageView, type AnalyticsRouteCategory } from '../lib/analytics';
	import type { LayoutProps } from './$types';
	import '../app.css';

	let { children, data }: LayoutProps = $props();
	let locale = $state('EN');
	let menuOpen = $state(false);

	function toggleMenu() {
		menuOpen = !menuOpen;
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
		<a href="/privacy-policy">Privacy</a>
		<a href="/terms-of-service">Terms</a>
		{#if data.user?.roles.includes('admin')}<a href="/admin">Administration</a><a href="/admin/team">Team management</a>{/if}
	</div>
	<p class="copyright">© 2026 State of Software Architecture</p>
</footer>

<AnalyticsConsent />
