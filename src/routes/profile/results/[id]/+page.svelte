<script lang="ts">
	import type { PageProps } from './$types';
	import { describeAnswer, resolvePrompt } from '../../../../lib/survey/model';
	import { getLocaleContext } from '../../../../lib/locales/context.svelte';
	import { translationsFor } from '../../../../lib/locales';

	let { data }: PageProps = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.results);

	function promptFor(questionId: string): string {
		const question = data.questions.find((item) => item.id === questionId);
		return question ? resolvePrompt(question.prompt, data.questions, data.responses, questionId) : questionId;
	}

	function formatAnswer(questionId: string): string {
		const answer = data.responses[questionId];
		if (!answer) return t.noResponse;
		if (answer.status === 'skipped') return t.skipped;

		const question = data.questions.find((item) => item.id === questionId);
		const described = question ? describeAnswer(question, answer) : undefined;
		if (described) return described;
		const options = question?.options ?? [];
		const answerValue = answer.valueText !== undefined
			? Array.isArray(answer.valueText) ? answer.valueText.join(', ') : answer.valueText
			: Array.isArray(answer.value)
				? answer.value.map((value) => options.find((option) => option.id === value)?.label ?? value).join(', ')
				: options.find((option) => option.id === answer.value)?.label ?? String(answer.value ?? '');
		const subOptionLabel = answer.subValueText ?? options.flatMap((option) => option.subOptions ?? []).find((option) => option.id === answer.subValue)?.label;
		return [answerValue, subOptionLabel, answer.detail].filter(Boolean).join(' · ') || t.noResponse;
	}
</script>

<svelte:head>
	<title>{data.surveyTitle} {t.pageTitleSuffix}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<section class="profile-page">
	<a class="text-link" href="/profile">← {t.backToProfile}</a>
	<div class="profile-heading">
		<p class="eyebrow">{t.eyebrow}</p>
		<h1>{data.surveyTitle}</h1>
		<p>{t.submitted} <time datetime={data.submittedAt}>{new Date(data.submittedAt).toLocaleDateString(localeContext.locale)}</time></p>
	</div>
	<section class="profile-card" aria-label={t.responsesAriaLabel}>
		{#each data.questions as question (question.id)}
			<article class="result-answer">
				<h2>{promptFor(question.id) || question.id}</h2>
				<p>{formatAnswer(question.id)}</p>
			</article>
		{/each}
	</section>
</section>
