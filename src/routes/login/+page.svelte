<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Sign in — State of Software Architecture</title>
	<meta name="description" content="Sign in to participate in the State of Software Architecture survey." />
</svelte:head>

<section class="app-shell auth-shell">
	<div class="app-panel">
		<p class="eyebrow">Participant account</p>
		<h1>Sign in</h1>
		<p>Use a social account to access the survey and your completed survey results.</p>

		{#if data.errorMessage}
			<p class="form-error" role="alert">{data.errorMessage}</p>
		{/if}
		{#if data.statusMessage}
			<p class="success-message" role="status">{data.statusMessage}</p>
		{/if}
		{#if data.providers.length || data.auth0Configured}
			<div class="provider-list">
				{#if data.auth0Configured}
					<a
						class="button auth0-button provider-button"
						href={`/auth/auth0/login?redirectTo=${encodeURIComponent(data.redirectTo)}`}
					>
						<span class="auth0-mark" aria-hidden="true">A</span>
						Continue with Auth0
					</a>
					<p class="auth0-caption">Secure social sign-in powered by Auth0</p>
				{/if}
				{#each data.providers as provider (provider.id)}
					<a class="button secondary provider-button" href={`/auth/${provider.id}?redirectTo=${encodeURIComponent(data.redirectTo)}`}>
						Continue with {provider.name}
					</a>
				{/each}
			</div>
		{:else}
			<p class="form-error" role="status">Social sign-in is not configured yet. Please try again later.</p>
		{/if}

		{#if data.demoAuthEnabled}
			<div class="demo-login">
				<p class="eyebrow">Local demo access</p>
				<a class="button secondary provider-button" href="/auth/demo/staff?redirectTo=%2Fadmin">Sign in as demo staff</a>
				<a class="button secondary provider-button" href={`/auth/demo/participant?redirectTo=${encodeURIComponent(data.redirectTo)}`}>Sign in as demo participant</a>
			</div>
		{/if}

		<p class="privacy-note">Only a verified email address is used to create or match your participant account.</p>
	</div>
</section>
