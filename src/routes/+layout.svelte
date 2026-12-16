<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import LogoutButton from '#lib/components/LogoutButton.svelte';
	import Profile from '#lib/components/Profile.svelte';
	import type { LayoutProps } from './$types';
	import '../app.css';

	let { children, data }: LayoutProps = $props();
	let locale = $state('EN');
	let menuOpen = $state(false);

	function toggleMenu() {
		menuOpen = !menuOpen;
	}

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
		<a href="/team">Team</a>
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
		<a href="/team">Team</a>
		<a href="/contact">Contact</a>
		<a href="/survey">Survey portal</a>
		{#if data.user?.roles.includes('admin')}<a href="/admin">Administration</a><a href="/admin/team">Team management</a>{/if}
	</div>
	<p class="copyright">© 2026 State of Software Architecture</p>
</footer>
