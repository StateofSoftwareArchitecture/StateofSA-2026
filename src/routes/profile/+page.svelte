<script lang="ts">
	import type { PageProps } from './$types';
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';

	let { data, form }: PageProps = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.profile);
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="profile-page">
	<div class="profile-heading">
		<p class="eyebrow">{t.accountEyebrow}</p>
		<h1>{t.title}</h1>
		<p>{t.lead}</p>
	</div>

	<section class="profile-card" aria-labelledby="account-details">
		<h2 id="account-details">{t.accountDetails}</h2>
		<dl class="account-details">
			<div><dt>{t.id}</dt><dd>{data.user.id}</dd></div>
			<div><dt>{t.name}</dt><dd>{data.user.name}</dd></div>
			<div><dt>{t.email}</dt><dd>{data.user.email}</dd></div>
		</dl>
	</section>

	<section class="profile-card" aria-labelledby="survey-history">
		<h2 id="survey-history">{t.completedSurveys}</h2>
		{#if data.submissions.length}
			<ul class="submission-list">
				{#each data.submissions as submission (submission.id)}
					<li>
						<div>
							<h3>{submission.surveyTitle}</h3>
							<p><time datetime={submission.submittedAt}>{new Date(submission.submittedAt).toLocaleDateString(localeContext.locale)}</time> · {t.responseCount.replace('{count}', String(submission.responseCount))}</p>
						</div>
						<a class="text-link" href={`/profile/results/${encodeURIComponent(submission.id)}`}>{t.viewResults} <span aria-hidden="true">→</span></a>
					</li>
				{/each}
			</ul>
		{:else}
			<p>{t.empty}</p>
		{/if}
	</section>

	<section class="profile-card" aria-labelledby="notification-preferences">
		<h2 id="notification-preferences">{t.emailNotifications}</h2>
		<p>{t.notificationDescription}</p>
		<form method="POST" action="?/notifications">
			<label class="confirm-delete">
				<input type="checkbox" name="notificationOptIn" checked={data.notificationOptIn} />
				{t.notificationOptIn}
			</label>
			<button class="button secondary" type="submit">{t.savePreference}</button>
		</form>
		{#if form?.notificationSaved}<p role="status">{t.saved}</p>{/if}
	</section>

	<section class="profile-card delete-profile-card" aria-labelledby="delete-profile">
		<h2 id="delete-profile">{t.deleteTitle}</h2>
		<p>{t.deleteDescription}</p>
		{#if form?.deleteError}
			<p class="form-error" role="alert">{form.deleteError}</p>
		{/if}
		<form method="POST" action="?/delete">
			<label class="confirm-delete"><input type="checkbox" name="confirm" value="delete" required /> {t.deleteConfirm}</label>
			<button class="button danger-button" type="submit">{t.deleteButton}</button>
		</form>
	</section>
</section>
