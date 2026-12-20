<script lang="ts">
	import type { Sponsor } from '../sponsors';

	let { sponsors }: { sponsors: Sponsor[] } = $props();
</script>

{#if sponsors.length}
	<section class="sponsors" aria-labelledby="sponsors-heading">
		<p id="sponsors-heading">Supported by</p>
		<div class="sponsor-list">
			{#each sponsors as sponsor (sponsor.id)}
				<a class="sponsor-name sponsor-white-bg" href={sponsor.href} target="_blank" rel="noopener noreferrer" aria-label={sponsor.imageUrl ? sponsor.imageAlt : sponsor.name}>
					{#if sponsor.imageUrl}
						<img src={sponsor.imageUrl} alt={sponsor.imageAlt} />
					{:else}
						<b>{sponsor.name}</b>
					{/if}
				</a>
			{/each}
		</div>
	</section>
{/if}
