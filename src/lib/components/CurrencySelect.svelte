<script lang="ts">
	import { currencyCodes, currencyName } from '../survey/currencies';
	import type { Locale } from '../locales';

	type Labels = { placeholder: string; noMatches: string; clear: string };

	let {
		id,
		value = '',
		locale = 'en',
		labels,
		onselect
	}: { id: string; value?: string; locale?: Locale; labels: Labels; onselect: (code: string) => void } = $props();

	const entries = $derived(currencyCodes.map((code) => ({ code, name: currencyName(code, locale) })));

	let query = $state('');
	let open = $state(false);
	let active = $state(0);
	let root = $state<HTMLElement | null>(null);

	const matches = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return entries;
		return entries
			.filter((entry) => entry.code.toLowerCase().includes(needle) || entry.name.toLowerCase().includes(needle))
			.sort((a, b) => Number(!a.code.toLowerCase().startsWith(needle)) - Number(!b.code.toLowerCase().startsWith(needle)));
	});
	const shown = $derived(value ? `${value} — ${currencyName(value, locale)}` : '');
	const activeId = $derived(open && matches[active] ? `${id}-option-${matches[active].code}` : undefined);

	function choose(code: string) {
		onselect(code);
		query = '';
		open = false;
	}

	function show() {
		open = true;
		active = 0;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!open) return show();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			active = (active + step + matches.length) % Math.max(matches.length, 1);
			root?.querySelector(`#${CSS.escape(`${id}-option-${matches[active]?.code}`)}`)?.scrollIntoView({ block: 'nearest' });
		} else if (event.key === 'Enter' && open && matches[active]) {
			event.preventDefault();
			choose(matches[active].code);
		} else if (event.key === 'Escape' && open) {
			event.preventDefault();
			query = '';
			open = false;
		}
	}

	function handleFocusOut(event: FocusEvent) {
		if (event.relatedTarget instanceof Node && root?.contains(event.relatedTarget)) return;
		// Typing a full code and tabbing away selects it.
		const exact = entries.find((entry) => entry.code === query.trim().toUpperCase());
		if (open && exact) onselect(exact.code);
		query = '';
		open = false;
	}
</script>

<div class="currency-select" bind:this={root} onfocusout={handleFocusOut}>
	<input
		{id}
		class="text-input currency-input"
		type="text"
		role="combobox"
		autocomplete="off"
		spellcheck="false"
		aria-expanded={open}
		aria-controls={`${id}-listbox`}
		aria-activedescendant={activeId}
		aria-autocomplete="list"
		placeholder={labels.placeholder}
		value={open ? query : shown}
		onfocus={show}
		onclick={() => { if (!open) show(); }}
		oninput={(event) => { query = event.currentTarget.value; open = true; active = 0; }}
		onkeydown={handleKeydown}
	/>
	{#if value}<button class="currency-clear" type="button" aria-label={labels.clear} onclick={() => { onselect(''); query = ''; }}>×</button>{/if}
	{#if open}
		<ul class="currency-list" id={`${id}-listbox`} role="listbox">
			{#each matches as entry, index (entry.code)}
				<li id={`${id}-option-${entry.code}`} role="option" aria-selected={entry.code === value} class={['currency-option', { active: index === active }]} onmousedown={(event) => { event.preventDefault(); choose(entry.code); }}>
					<strong>{entry.code}</strong><span>{entry.name}</span>
				</li>
			{:else}
				<li class="currency-empty" role="presentation">{labels.noMatches}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.currency-select { position: relative; flex: 1 1 280px; min-width: 0; }
	.currency-input { margin-top: 0 !important; }
	.currency-clear { position: absolute; top: 0; right: 0; height: 52px; width: 40px; border: 0; background: none; color: #9ca8ac; font-size: 20px; cursor: pointer; }
	.currency-clear:hover { color: #66fcf1; }
	.currency-list { position: absolute; z-index: 20; top: 100%; left: 0; right: 0; max-height: 280px; overflow-y: auto; margin: 2px 0 0; padding: 0; list-style: none; background: #0b0c10; border: 1px solid #45a29e; }
	.currency-option { display: flex; gap: 12px; padding: 10px 14px; cursor: pointer; font-size: 13px; color: #c5c6c7; }
	.currency-option strong { color: #fff; min-width: 38px; }
	.currency-option.active, .currency-option:hover { background: rgba(102, 252, 241, .1); }
	.currency-option[aria-selected='true'] strong { color: #66fcf1; }
	.currency-empty { padding: 12px 14px; font-size: 12px; color: #9ca8ac; }
</style>
