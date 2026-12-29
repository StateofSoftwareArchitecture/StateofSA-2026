<script lang="ts">
	import { getLocaleContext } from '../locales/context.svelte';
	import { translationsFor } from '../locales';

	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).commonUi);
</script>

<form class="nav-logout" method="POST" action="/auth/logout">
	<button type="submit">{t.signOut}</button>
</form>
