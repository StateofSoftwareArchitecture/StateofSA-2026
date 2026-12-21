<script lang="ts">
	import type { PageProps } from './$types';
	import { describeAnswer, resolvePrompt } from '../../../../lib/survey/model';

	let { data }: PageProps = $props();

	function promptFor(questionId: string): string {
		const question = data.questions.find((item) => item.id === questionId);
		return question ? resolvePrompt(question.prompt, data.questions, data.responses, questionId) : questionId;
	}

	function formatAnswer(questionId: string): string {
		const answer = data.responses[questionId];
		if (!answer) return 'No response';
		if (answer.status === 'skipped') return 'Skipped';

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
		return [answerValue, subOptionLabel, answer.detail].filter(Boolean).join(' · ') || 'No response';
	}
</script>

<svelte:head>
	<title>{data.surveyTitle} results — State of Software Architecture</title>
	<meta name="description" content="Review your own completed survey responses." />
</svelte:head>

<section class="profile-page">
	<a class="text-link" href="/profile">← Back to profile</a>
	<div class="profile-heading">
		<p class="eyebrow">Your completed survey</p>
		<h1>{data.surveyTitle}</h1>
		<p>Submitted <time datetime={data.submittedAt}>{new Date(data.submittedAt).toLocaleDateString()}</time></p>
	</div>
	<section class="profile-card" aria-label="Your survey responses">
		{#each data.questions as question (question.id)}
			<article class="result-answer">
				<h2>{promptFor(question.id) || question.id}</h2>
				<p>{formatAnswer(question.id)}</p>
			</article>
		{/each}
	</section>
</section>
