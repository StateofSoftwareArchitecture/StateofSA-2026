<script lang="ts">
	import { onMount } from 'svelte';
	import {
		getAnalyticsConsent,
		setAnalyticsConsent,
		type AnalyticsConsent
	} from '../analytics';

	let consent = $state<AnalyticsConsent>('unknown');
	let showOptions = $state(false);

	onMount(() => {
		consent = getAnalyticsConsent();
	});

	function choose(choice: Exclude<AnalyticsConsent, 'unknown'>) {
		setAnalyticsConsent(choice);
		consent = choice;
		showOptions = false;
	}

	function openPrivacySettings() {
		showOptions = true;
	}
</script>

{#if consent === 'unknown' || showOptions}
	<aside class="analytics-consent" aria-labelledby="analytics-consent-title">
		<div>
			<h2 id="analytics-consent-title">Privacy choices</h2>
			<p>Help us improve State of Software Architecture with anonymous usage metrics.</p>
		</div>
		<div class="analytics-actions">
			<button class="button primary" type="button" onclick={() => choose('granted')}>Allow analytics</button>
			<button class="button secondary" type="button" onclick={() => choose('denied')}>Decline</button>
		</div>
	</aside>
{/if}

{#if consent !== 'unknown' && !showOptions}
	<button
		class="privacy-settings"
		type="button"
		aria-expanded={showOptions}
		onclick={openPrivacySettings}
	>
		Privacy settings
	</button>
{/if}

<style>
	.analytics-consent {
		position: fixed;
		z-index: 30;
		inset: auto 1rem 1rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem;
		max-width: 900px;
		margin: 0 auto;
		padding: 1rem 1.25rem;
		border: 1px solid var(--tertiary);
		background: var(--primary);
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
	}

	.analytics-consent h2 {
		margin: 0 0 0.25rem;
		color: var(--white);
		font-size: 1rem;
	}

	.analytics-consent p {
		margin: 0;
		color: var(--accent);
		font-size: 0.875rem;
	}

	.analytics-actions {
		display: flex;
		flex: 0 0 auto;
		gap: 0.75rem;
	}

	.analytics-actions .button {
		min-height: 42px;
		padding: 0 1rem;
	}

	.analytics-actions .button.secondary {
		border-color: var(--accent);
		background: transparent;
		color: var(--accent);
	}

	.analytics-actions .button.secondary:hover {
		border-color: var(--tertiary);
		color: var(--tertiary);
	}

	.privacy-settings {
		position: fixed;
		z-index: 29;
		right: 1rem;
		bottom: 1rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--line);
		background: var(--secondary);
		color: var(--accent);
		font-size: 0.75rem;
		cursor: pointer;
	}

	.privacy-settings:hover {
		border-color: var(--tertiary);
		color: var(--tertiary);
	}

	@media (max-width: 640px) {
		.analytics-consent {
			align-items: stretch;
			flex-direction: column;
			gap: 1rem;
		}

		.analytics-actions {
			flex-wrap: wrap;
		}
	}
</style>
