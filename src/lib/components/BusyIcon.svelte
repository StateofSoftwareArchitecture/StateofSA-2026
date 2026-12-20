<script lang="ts">
	import type { Component } from 'svelte';
	import { LoaderCircle } from '@lucide/svelte';

	type IconProps = { size?: number; 'aria-hidden'?: boolean | 'true' | 'false' };
	let { busy, icon: Icon, size = 15 }: { busy: boolean; icon: Component<IconProps>; size?: number } = $props();
</script>

{#if busy}
	<LoaderCircle class="busy-spin" {size} aria-hidden="true" />
{:else}
	<Icon {size} aria-hidden="true" />
{/if}
