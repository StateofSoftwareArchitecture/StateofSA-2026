<script lang="ts">
	import { localeLabels, parseLocale, supportedLocales, translationsFor, type Locale } from '../locales';

	let {
		locale,
		onLocaleChange
	}: { locale: Locale; onLocaleChange: (locale: Locale) => void } = $props();

	const t = $derived(translationsFor(locale).commonUi);

	function handleChange(event: Event) {
		const value = (event.currentTarget as HTMLSelectElement).value;
		onLocaleChange(parseLocale(value));
	}
</script>

<div class="locale-picker">
	<label class="sr-only" for="locale">{t.language}</label>
	<select id="locale" value={locale} aria-label={t.language} onchange={handleChange}>
		{#each supportedLocales as supportedLocale}
			<option value={supportedLocale}>{localeLabels[supportedLocale]}</option>
		{/each}
		<option value="ar" disabled>AR</option>
	</select>
</div>
