<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { Check } from '@lucide/svelte';
	import BusyIcon from '../../lib/components/BusyIcon.svelte';
	import type { PageProps } from './$types';
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';
	import CurrencySelect from '../../lib/components/CurrencySelect.svelte';
	import { currencyAmountMaxLength } from '../../lib/survey/currencies';
	import {
		applyAnswer,
		clearAnswer,
		describeAnswer,
		detailMaxLength,
		getFamiliarityOptions,
		getNumericValidationError,
		getVisibleQuestions,
		normalizeMultiSelection,
		resolvePrompt,
		validatePage,
		type Answer,
		type AnswerMap,
		type SurveyOption,
		type SurveyQuestion
	} from '../../lib/survey/model';
	import { submitParticipantResponse } from '../../lib/survey/submission';
	import { surveyCompletion, surveyStart } from '../../lib/analytics';

	const participantLoginPath = '/login?redirectTo=/survey';

	let { data }: PageProps = $props();
	const initialSurveyData = untrack(() => data);
	type Stage = 'intro' | 'survey' | 'review' | 'complete';
	let stage = $state<Stage>('intro');
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const globalTranslations = $derived(translationsFor(localeContext.locale));
	const surveyContentLocale = $derived(stage === 'intro' ? localeContext.locale : 'en');
	const translations = $derived(translationsFor(surveyContentLocale));
	const t = $derived(translations.surveyUi);
	const commonUi = $derived(globalTranslations.commonUi);
	const familiarityOptions = $derived(getFamiliarityOptions({
		neverHeard: t.familiarityNeverHeard,
		heard: t.familiarityHeard,
		used: t.familiarityUsed,
		notInterested: t.familiarityNotInterested,
		interested: t.familiarityInterested,
		positive: t.familiarityPositive,
		negative: t.familiarityNegative
	}));
	const familiaritySubDescriptions = $derived<Record<string, string>>({
		'never-heard.not-interested': t.familiarityNeverHeardNotInterestedDescription,
		'never-heard.interested': t.familiarityNeverHeardInterestedDescription,
		'heard.not-interested': t.familiarityHeardNotInterestedDescription,
		'heard.interested': t.familiarityHeardInterestedDescription,
		'used.positive': t.familiarityUsedPositiveDescription,
		'used.negative': t.familiarityUsedNegativeDescription
	});

	type SurveySection = { id: string; categoryKey: string; title: string; total: number; skipButtonText?: string };
	let routeMode = $state<'waiting' | 'preview' | 'participant'>(initialSurveyData.routeMode);
	let previewSource = $state<'admin' | 'invite'>(initialSurveyData.previewSource ?? 'admin');
	let expectedLaunchDate = $state(initialSurveyData.expectedLaunchDate);
	let activeQuestions = $state<SurveyQuestion[]>(initialSurveyData.questions);
	const activeSections = $derived(createSections(activeQuestions));
	let currentPage = $state(0);
	let answers = $state<AnswerMap>({});
	let participantId = $state('');
	let validationVisible = $state(false);
	let selectionMessage = $state('');
	let submissionError = $state(false);
	let alreadySubmitted = $state(false);
	let existingSubmissionId = $state('');
	let submitting = $state(false);
	let scrollProgress = $state(0);
	let questionList = $state<HTMLElement | null>(null);
	let loadedLocale = $state(initialSurveyData.locale);

	$effect(() => {
		if (data.locale === loadedLocale) return;
		loadedLocale = data.locale;
		routeMode = data.routeMode;
		expectedLaunchDate = data.expectedLaunchDate;
		activeQuestions = data.questions;
	});

	const visibleQuestions = $derived(getVisibleQuestions(activeQuestions, answers));
	const currentSection = $derived(activeSections[currentPage]);
	// A page is one whole category; conditional questions appear in place as their rules become true.
	const currentQuestions = $derived(
		currentSection ? visibleQuestions.filter((question) => categoryFor(question) === currentSection.categoryKey) : []
	);
	const currentCategoryQuestions = $derived(
		currentSection ? activeQuestions.filter((question) => categoryFor(question) === currentSection.categoryKey) : []
	);
	const currentResponseQuestions = $derived(currentQuestions.filter((question) => question.type !== 'directions'));
	const currentCategoryResponseQuestions = $derived(currentCategoryQuestions.filter((question) => question.type !== 'directions'));
	// Skip applies to what is still open; once nothing is open, the button offers to reopen the skipped questions.
	const currentCategoryHasOpenQuestions = $derived(
		currentQuestions.some((question) => question.type !== 'directions' && !answers[question.id])
	);
	const currentCategoryHasSkippedAnswers = $derived(
		currentCategoryResponseQuestions.some((question) => answers[question.id]?.status === 'skipped')
	);
	const invalidIds = $derived(validationVisible ? validatePage(currentQuestions, answers) : []);
	const visibleResponseQuestions = $derived(visibleQuestions.filter((question) => question.type !== 'directions'));
	const answeredCount = $derived(visibleResponseQuestions.filter((question) => answers[question.id]).length);
	const completionPercent = $derived(
		visibleResponseQuestions.length === 0 ? 0 : Math.round((answeredCount / visibleResponseQuestions.length) * 100)
	);
	const sectionProgress = $derived(
		activeSections.map((section, index) => {
			const questions = visibleQuestions.filter(
				(question) => categoryFor(question) === section.categoryKey && question.type !== 'directions'
			);
			const done = questions.filter((question) => answers[question.id]).length;
			return { ...section, index, done, total: questions.length, complete: questions.length > 0 && done === questions.length };
		})
	);
	const currentSectionProgress = $derived(sectionProgress[currentPage]);

	function categoryFor(question: SurveyQuestion): string {
		const category = question.category?.trim();
		return category || 'Uncategorized';
	}
	function numericValidationMessage(question: SurveyQuestion): string | undefined {
		if (!validationVisible || question.type !== 'numeric') return undefined;

		const error = getNumericValidationError(question, answers[question.id]);
		if (!error) return undefined;
		if (error === 'invalid') return t.numericInvalid;
		if (question.min !== undefined && question.max !== undefined) {
			return t.numericRange.replace('{min}', String(question.min)).replace('{max}', String(question.max));
		}
		if (error === 'below-minimum' && question.min !== undefined) {
			return t.numericMinimum.replace('{min}', String(question.min));
		}
		if (error === 'above-maximum' && question.max !== undefined) {
			return t.numericMaximum.replace('{max}', String(question.max));
		}
		return undefined;
	}

	function createSections(questions: SurveyQuestion[]): SurveySection[] {
		const sections: SurveySection[] = [];
		const sectionByCategory = new SvelteMap<string, SurveySection>();

		for (const question of questions) {
			const categoryKey = categoryFor(question);
			let section = sectionByCategory.get(categoryKey);
			if (!section) {
				section = { id: categoryKey, categoryKey, title: categoryKey, total: 0, skipButtonText: question.categorySkipButtonText };
				sectionByCategory.set(categoryKey, section);
				sections.push(section);
			}
			if (question.type !== 'directions') section.total += 1;
		}

		return sections;
	}

	function formattedLaunchDate(): string {
		if (!expectedLaunchDate) return t.launchDateNotAnnounced;
		const date = new Date(`${expectedLaunchDate}T12:00:00`);
		return Number.isNaN(date.getTime())
			? t.launchDateNotAnnounced
			: new Intl.DateTimeFormat(surveyContentLocale, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
	}

	function scaleValues(question: SurveyQuestion): number[] {
		const min = question.min ?? 1;
		const max = question.max ?? 5;
		return Array.from({ length: max - min + 1 }, (_, index) => index + min);
	}

	function familiaritySubDescription(optionId: string, subOptionId: string): string {
		return familiaritySubDescriptions[`${optionId}.${subOptionId}`] ?? '';
	}

	function startSurvey() {
		if (routeMode === 'waiting') return;
		participantId = routeMode === 'preview' ? '' : crypto.randomUUID();
		answers = {};
		currentPage = 0;
		submissionError = false;
		alreadySubmitted = false;
		existingSubmissionId = '';
		stage = 'survey';
		if (routeMode === 'participant') surveyStart();
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function persistCurrentPage() {
		// Participant page answers remain in the current session until final submission.
	}

	function handleExit() {
		if (stage === 'survey') persistCurrentPage();
	}

	function updateAnswer(questionId: string, answer: Answer) {
		const question = activeQuestions.find((item) => item.id === questionId);
		if (
			question &&
			['shortText', 'numeric', 'essay', 'dropdown'].includes(question.type) &&
			answer.status === 'answered' &&
			String(answer.value ?? '').trim() === ''
		) {
			answers = clearAnswer(activeQuestions, answers, questionId);
			selectionMessage = '';
			return;
		}
		answers = applyAnswer(activeQuestions, answers, questionId, answer);
		selectionMessage = '';
	}

	function categoryIsSkippable(): boolean {
		return currentCategoryResponseQuestions.length > 0 && currentCategoryResponseQuestions.every((question) => question.skippable === true);
	}

	function skipCurrentCategory() {
		if (!currentSection || !categoryIsSkippable()) return;

		let nextAnswers = answers;
		for (const question of currentCategoryResponseQuestions) {
			if (!nextAnswers[question.id]) {
				nextAnswers = applyAnswer(activeQuestions, nextAnswers, question.id, { status: 'skipped' });
			}
		}
		answers = nextAnswers;
		validationVisible = false;
		// Skipped questions stay editable one by one if the participant comes back to this category.
		if (currentPage < activeSections.length - 1) {
			currentPage += 1;
			scrollProgress = 0;
			window.scrollTo({ top: 0, behavior: 'smooth' });
			return;
		}
		stage = 'review';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function answerQuestion(questionId: string) {
		answers = clearAnswer(activeQuestions, answers, questionId);
		validationVisible = false;
	}

	function answerCurrentCategory() {
		if (!currentSection || !categoryIsSkippable()) return;

		let nextAnswers = answers;
		for (const question of currentCategoryResponseQuestions) {
			if (nextAnswers[question.id]?.status === 'skipped') {
				nextAnswers = clearAnswer(activeQuestions, nextAnswers, question.id);
			}
		}
		answers = nextAnswers;
		validationVisible = false;
	}

	function selectedValues(question: SurveyQuestion): string[] {
		const value = answers[question.id]?.value;
		return Array.isArray(value) ? value : [];
	}

	function selected(question: SurveyQuestion, option: SurveyOption): boolean {
		return selectedValues(question).includes(option.id);
	}

	function toggleMulti(question: SurveyQuestion, option: SurveyOption, checked: boolean) {
		const current = selectedValues(question);
		const proposed = checked ? [...current, option.id] : current.filter((id) => id !== option.id);
		const normalized = normalizeMultiSelection(question, proposed);
		if (checked && !normalized.includes(option.id)) {
			selectionMessage = t.maxReached;
			return;
		}
		if (normalized.length === 0) {
			answers = applyAnswer(activeQuestions, answers, question.id, { status: 'answered', value: [] });
			return;
		}
		const detail = answers[question.id]?.detail;
		updateAnswer(question.id, { status: 'answered', value: normalized, detail });
	}

	function changeCurrency(question: SurveyQuestion, patch: { code?: string; amount?: string }) {
		const existing = answers[question.id];
		const code = patch.code ?? String(existing?.value ?? '');
		const amount = patch.amount ?? existing?.amount ?? '';
		if (!code && !amount.trim()) {
			answers = clearAnswer(activeQuestions, answers, question.id);
			return;
		}
		updateAnswer(question.id, { status: 'answered', value: code, amount });
	}

	function selectedOptionWithDetail(question: SurveyQuestion): SurveyOption | undefined {
		const value = answers[question.id]?.value;
		const selectedIds = Array.isArray(value) ? value : [value];
		return question.options?.find((option) => option.hasDetail && selectedIds.includes(option.id));
	}

	function changeDetail(question: SurveyQuestion, detail: string) {
		const existing = answers[question.id];
		if (existing?.value === undefined) return;
		updateAnswer(question.id, { status: 'answered', value: existing.value, detail });
	}

	function updateFamiliarity(question: SurveyQuestion, optionId: string) {
		const existing = answers[question.id];
		const value = existing?.value === optionId ? existing.subValue : undefined;
		updateAnswer(question.id, { status: 'answered', value: optionId, subValue: value });
	}

	function updateFamiliaritySub(question: SurveyQuestion, optionId: string, subOptionId: string) {
		const existing = answers[question.id];
		updateAnswer(question.id, {
			status: 'answered',
			value: optionId,
			subValue: existing?.value === optionId && existing.subValue === subOptionId ? undefined : subOptionId
		});
	}

	function sectionIndexForQuestion(questionId: string): number {
		const question = activeQuestions.find((item) => item.id === questionId);
		if (!question) return 0;
		return Math.max(0, activeSections.findIndex((section) => section.categoryKey === categoryFor(question)));
	}

	function handleSurveySubmit(event: SubmitEvent) {
		event.preventDefault();
		advance();
	}

	function handleSurveyKeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.defaultPrevented) return;
		if (event.target instanceof HTMLTextAreaElement) return;
		event.preventDefault();
		(event.currentTarget as HTMLFormElement).requestSubmit();
	}

	function advance() {
		validationVisible = true;
		const invalid = validatePage(currentQuestions, answers);
		if (invalid.length) {
			focusQuestion(invalid[0]);
			return;
		}
		persistCurrentPage();
		if (activeSections.length === 0) {
			stage = 'review';
			window.scrollTo({ top: 0, behavior: 'smooth' });
			return;
		}
		if (currentPage < activeSections.length - 1) {
			currentPage += 1;
			validationVisible = false;
			scrollProgress = 0;
			return;
		}
		const allInvalid = validatePage(visibleQuestions, answers);
		if (allInvalid.length) {
			currentPage = sectionIndexForQuestion(allInvalid[0]);
			validationVisible = true;
			focusQuestion(allInvalid[0]);
			return;
		}
		stage = 'review';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function goBack() {
		persistCurrentPage();
		if (currentPage === 0) {
			stage = 'intro';
			return;
		}
		currentPage -= 1;
		validationVisible = false;
		scrollProgress = 0;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function editSection(index: number) {
		if (activeSections.length === 0) return;
		currentPage = Math.max(0, Math.min(index, activeSections.length - 1));
		validationVisible = false;
		stage = 'survey';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	async function submitSurvey() {
		if (routeMode === 'preview' || submitting) return;
		const invalid = validatePage(visibleQuestions, answers);
		if (invalid.length) {
			currentPage = sectionIndexForQuestion(invalid[0]);
			stage = 'survey';
			validationVisible = true;
			focusQuestion(invalid[0]);
			return;
		}
		if (routeMode === 'participant') {
			if (!data.isAuthenticated) return;
			submitting = true;
			submissionError = false;
			alreadySubmitted = false;
			existingSubmissionId = '';
			let result: Awaited<ReturnType<typeof submitParticipantResponse>> = { status: 'failed' };
			try {
				result = await submitParticipantResponse(fetch, {
					participantRandomId: participantId,
					responses: answers
				});
			} finally {
				submitting = false;
			}
			if (result.status === 'failed') {
				submissionError = true;
				return;
			}
			alreadySubmitted = result.status === 'already-submitted';
			existingSubmissionId = result.status === 'already-submitted' ? result.submissionId ?? '' : '';
		}
		stage = 'complete';
		surveyCompletion();
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function resetSurvey() {
		answers = {};
		participantId = '';
		currentPage = 0;
		stage = 'intro';
		submissionError = false;
		alreadySubmitted = false;
		existingSubmissionId = '';
		validationVisible = false;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function exitPreview() {
		if (routeMode !== 'preview') return;
		void goto(previewSource === 'admin' ? '/admin' : '/');
	}

	function focusQuestion(questionId: string) {
		requestAnimationFrame(() => {
			const element = document.getElementById(`question-${questionId}`);
			element?.focus();
			element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		});
	}

	function updateScrollPosition() {
		if (!questionList) return;
		const bounds = questionList.getBoundingClientRect();
		const travel = bounds.height - window.innerHeight * 0.6;
		if (travel <= 0) {
			scrollProgress = 100;
			return;
		}
		const progress = (-bounds.top + window.innerHeight * 0.3) / travel;
		scrollProgress = Math.max(0, Math.min(100, Math.round(progress * 100)));
	}

	function answerLabel(question: SurveyQuestion): string {
		const answer = answers[question.id];
		if (!answer) return t.noResponse;
		if (answer.status === 'skipped') return t.statusSkipped;
		const value = answer.value;
		const described = describeAnswer(question, answer);
		if (described) return described;
		let label: string;
		if (Array.isArray(value)) {
			label = value.map((id) => question.options?.find((option) => option.id === id)?.label ?? id).join(', ');
		} else if (question.type === 'scale') {
			label = String(value ?? t.noResponse);
		} else {
			label = question.options?.find((option) => option.id === value)?.label ?? String(value ?? t.noResponse);
		}
		if (answer.subValue) {
			const subLabel = question.options?.flatMap((option) => option.subOptions ?? []).find((option) => option.id === answer.subValue)?.label;
			if (subLabel) label += ` · ${subLabel}`;
		}
		if (answer.detail) label += ` · ${answer.detail}`;
		return label;
	}

	function setQuestionList(node: HTMLElement) {
		questionList = node;
		return () => {
			if (questionList === node) questionList = null;
		};
	}
</script>

<svelte:head>
	<title>{routeMode === 'preview' ? t.previewPageTitle : t.participantPageTitle} — {t.brand}</title>
	<meta name="description" content={routeMode === 'preview' ? t.previewPageDescription : t.participantPageDescription} />
</svelte:head>

<svelte:window onscroll={updateScrollPosition} onbeforeunload={handleExit} />

{#snippet detailInput(question: SurveyQuestion)}
	<label class="detail-label" for={`${question.id}-detail`}>{t.detailLabel}</label>
	<input class="text-input detail-input" id={`${question.id}-detail`} maxlength={detailMaxLength} value={answers[question.id]?.detail ?? ''} oninput={(event) => changeDetail(question, event.currentTarget.value)} />
{/snippet}

<section class="survey-shell" aria-label={t.mainLandmark}>
	<div class="survey-topline">
		<a class="survey-back-link" href="/">← <span>{commonUi.home}</span></a>
		<div class="survey-product-label"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>{t.brand}</div>
		<span class="demo-chip">{routeMode === 'preview' ? t.draftPreviewLabel : t.participantLabel}</span>
	</div>

	{#if routeMode === 'waiting'}
		<section class="waiting-screen" aria-labelledby="waiting-title">
			<p class="eyebrow">{t.waitEyebrow}</p>
			<h1 id="waiting-title">{data.surveyClosed ? t.closedTitle : t.waitTitle}</h1>
			<p class="waiting-summary">{data.surveyClosed ? t.closedSummary : t.waitSummary}</p>
			{#if !data.surveyClosed}<div class="launch-date-block"><span>{t.expectedLaunchDateLabel}</span><strong><time datetime={expectedLaunchDate || undefined}>{formattedLaunchDate()}</time></strong></div>{/if}
			<a class="button secondary" href="/">{t.returnToPublicSite}</a>
		</section>
	{:else}
		{#if routeMode === 'preview'}<div class="preview-mode-banner" role="note">{t.draftPreviewNotice}</div>{/if}
		{#if stage === 'intro'}
		<div class="survey-intro">
			<div class="intro-copy">
				<p class="eyebrow">{routeMode === 'preview' ? t.draftPreviewLabel : t.introEyebrow}</p>
				<h1>{t.introTitle}</h1>
				<p class="intro-summary">{routeMode === 'preview' ? t.previewIntroSummary : t.introSummary}</p>
				<div class="intro-facts"><span>◷ {t.introTime}</span><span>{t.introQuestions}</span></div>
				<button class="button primary" type="button" onclick={startSurvey} disabled={routeMode === 'participant' && !data.isAuthenticated}>{routeMode === 'preview' ? t.previewDraftAction : t.startSurvey} <span aria-hidden="true">→</span></button>
				{#if routeMode === 'preview'}<a class="quiet-button" href={previewSource === 'admin' ? '/admin' : '/'}>← {previewSource === 'admin' ? t.backToAdministration : t.returnToPublicSite}</a>{/if}
			</div>
			<aside class="intro-privacy">
				<p class="eyebrow">{routeMode === 'preview' ? t.previewPrivacyTitle : t.introPrivacyTitle}</p>
				<p>{routeMode === 'preview' ? t.previewPrivacy : t.introPrivacy}</p>
				<div class="privacy-rule"></div>
				<p class="prototype-notice">{routeMode === 'preview' ? t.draftPreviewNotice : t.participantNotice}</p>
				<p class="prototype-notice" role="note">{t.questionsLanguageNotice}</p>
			</aside>
		</div>
	{:else if stage === 'survey'}
		<div class="survey-progress-header">
			<div class="progress-copy"><span>{t.progressLabel}</span><strong>{completionPercent}%</strong></div>
			<div class="overall-progress" role="progressbar" aria-label={t.progressLabel} aria-valuemin="0" aria-valuemax="100" aria-valuenow={completionPercent}><span style={`width:${completionPercent}%`}></span></div>
			<nav class="section-progress" aria-label={t.progressNav}>
				{#each sectionProgress as section (section.id)}
					<div class={['section-step', { active: section.index === currentPage, complete: section.complete }]} aria-current={section.index === currentPage ? 'step' : undefined}>
						<span class="step-number">{section.complete ? '✓' : `0${section.index + 1}`}</span>
						<div><strong>{section.title}</strong><small>{t.categoryProgress.replace('{done}', String(section.done)).replace('{total}', String(section.total))}</small></div>
					</div>
				{/each}
			</nav>
		</div>

		<div class="survey-workspace">
			<aside class="question-ruler" aria-label={t.questionPosition}>
				<div class="ruler-track"><span style={`height:${scrollProgress}%`}></span></div>
				<div class="ruler-label"><strong>{String(Math.round(scrollProgress)).padStart(2, '0')}</strong><span>%</span></div>
				<span class="sr-only" aria-live="polite">{t.questionPosition}: {Math.round(scrollProgress)}%</span>
			</aside>
			<div class="question-column">
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<form novalidate onsubmit={handleSurveySubmit} onkeydown={handleSurveyKeydown}>
					{#if currentPage === 0}<p class="prototype-notice question-language-notice" role="note">{t.questionsLanguageNotice}</p>{/if}
					<div class="section-intro">
					<p class="eyebrow">{t.categoryPosition.replace('{current}', String(activeSections.length === 0 ? 0 : currentPage + 1)).replace('{total}', String(activeSections.length))}</p>
					<div class="section-heading">
						<h1>{currentSection?.title ?? ''}</h1>
						{#if currentSection && categoryIsSkippable()}
							<div class="category-skip">
								{#if currentCategoryHasSkippedAnswers}<p class="skipped-notice" role="status">{t.skipStatus}</p>{/if}
								{#if currentCategoryHasOpenQuestions || !currentCategoryHasSkippedAnswers}
									<button class="category-skip-button" type="button" onclick={skipCurrentCategory}>{currentSection.skipButtonText || t.categorySkip}</button>
								{:else}
									<button class="category-skip-button" type="button" onclick={answerCurrentCategory}>{t.categoryUnskip}</button>
								{/if}
							</div>
						{/if}
					</div>
					<p>{t.questionCount.replace('{count}', String(currentSectionProgress?.total ?? currentSection?.total ?? 0))}</p>
				</div>
				{#if invalidIds.length > 0}
					<div class="validation-summary" role="alert" aria-live="assertive">
						<strong>{t.validationHeading}</strong><span>{t.validationSummary}</span>
					</div>
				{/if}
				<div class="question-list" {@attach setQuestionList} aria-label={t.questionListLabel}>
					{#each currentQuestions as question, index (question.id)}
						<article id={`question-${question.id}`} class={['question-card', { invalid: invalidIds.includes(question.id), skipped: answers[question.id]?.status === 'skipped' }]} tabindex="-1">
							<div class="question-card-head">
								<span class="question-number">{String(index + 1).padStart(2, '0')}</span>
								<div class="question-heading">
									<div class="question-tags"><span>{categoryFor(question)}</span>{#if question.showWhen}<span>{t.branchLabel}</span>{/if}</div>
									<h2 id={`prompt-${question.id}`}>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</h2>
									{#if question.description}<p>{question.description}</p>{/if}
								</div>
								<span class={['requirement-tag', { 'required-tag': question.required }]}>{question.required ? t.required : question.type === 'directions' ? t.directionsLabel : t.optional}</span>
							</div>

							{#if answers[question.id]?.status === 'skipped'}
								<div class="skipped-notice skipped-question"><span>{t.statusSkipped}</span><button class="category-skip-button" type="button" onclick={() => answerQuestion(question.id)}>{t.questionUnskip}</button></div>
							{:else if question.type === 'directions'}
								<div class="directions-box"><span aria-hidden="true">i</span><p>{question.description}</p></div>
							{:else if question.type === 'single'}
								<fieldset class="choice-list"><legend class="sr-only">{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}. {t.choiceHint}</legend>
									{#each question.options ?? [] as option (option.id)}
										<label class="choice-row" for={`${question.id}-${option.id}`}>
											<input id={`${question.id}-${option.id}`} type="radio" name={question.id} value={option.id} checked={answers[question.id]?.value === option.id} onchange={() => updateAnswer(question.id, { status: 'answered', value: option.id })} />
											<span class="custom-radio"></span><span>{option.label}</span><span class="choice-indicator" aria-hidden="true">↗</span>
										</label>
										{#if selectedOptionWithDetail(question)?.id === option.id}
											{@render detailInput(question)}
										{/if}
									{/each}
								</fieldset>
							{:else if question.type === 'dropdown'}
								<label class="sr-only" for={question.id}>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</label>
								<select class="text-input select-input" id={question.id} value={String(answers[question.id]?.value ?? '')} onchange={(event) => updateAnswer(question.id, { status: 'answered', value: event.currentTarget.value })}>
									<option value="">{t.dropdownPlaceholder}</option>
									{#each question.options ?? [] as option (option.id)}<option value={option.id}>{option.label}</option>{/each}
								</select>
								{#if selectedOptionWithDetail(question)}{@render detailInput(question)}{/if}
							{:else if question.type === 'multi'}
								<p class="control-hint">{t.multiHint.replace('{max}', String(question.max ?? 99))}</p>
								<fieldset class="choice-list"><legend class="sr-only">{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</legend>
									{#each question.options ?? [] as option (option.id)}
										<label class="choice-row" for={`${question.id}-${option.id}`}>
											<input id={`${question.id}-${option.id}`} type="checkbox" checked={selected(question, option)} onchange={(event) => toggleMulti(question, option, event.currentTarget.checked)} />
											<span class="custom-check" aria-hidden="true"></span><span>{option.label}</span><span class="choice-indicator" aria-hidden="true">+</span>
										</label>
										{#if option.hasDetail && selected(question, option)}
											{@render detailInput(question)}
										{/if}
									{/each}
								</fieldset>
								{#if selectionMessage}<p class="inline-message" role="status">{selectionMessage}</p>{/if}
							{:else if question.type === 'scale'}
								<p class="control-hint">{t.scaleHint.replace('{min}', String(question.min ?? 1)).replace('{max}', String(question.max ?? 5))}</p>
								<fieldset class="scale-fieldset"><legend class="sr-only">{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</legend>
									<div class="scale-labels">
										<span>{question.minLabel}</span>
										<span>{question.maxLabel}</span>
									</div>
									<div class="scale-options">
										{#each scaleValues(question) as value (value)}
											<label class="scale-choice" for={`${question.id}-${value}`}><input id={`${question.id}-${value}`} type="radio" name={question.id} value={value} checked={String(answers[question.id]?.value) === String(value)} onchange={() => updateAnswer(question.id, { status: 'answered', value: String(value) })} /><span>{value}</span></label>
										{/each}
									</div>
								</fieldset>
							{:else if question.type === 'familiarity'}
								<p class="control-hint">{t.familiarityHint}</p>
								<fieldset class="familiarity-list"><legend class="sr-only">{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</legend>
									{#each familiarityOptions as option (option.id)}
										<div class="familiarity-option">
											<label class="choice-row" for={`${question.id}-${option.id}`}><input id={`${question.id}-${option.id}`} type="radio" name={question.id} checked={answers[question.id]?.value === option.id} onchange={() => updateFamiliarity(question, option.id)} /><span class="custom-radio"></span><span>{option.label}</span></label>
											{#if answers[question.id]?.value === option.id}
												<div class="sub-answer-list" aria-label={`${option.label} follow-up`}>
													{#each option.subOptions ?? [] as subOption (subOption.id)}
														<div class="sub-answer-option">
															<label class="sub-answer" for={`${question.id}-${option.id}-${subOption.id}`}><input id={`${question.id}-${option.id}-${subOption.id}`} type="radio" name={`${question.id}-sub`} aria-describedby={`${question.id}-${option.id}-${subOption.id}-description`} checked={answers[question.id]?.subValue === subOption.id} onchange={() => updateFamiliaritySub(question, option.id, subOption.id)} /><span>{subOption.label}</span></label>
															<p class="sub-answer-description" id={`${question.id}-${option.id}-${subOption.id}-description`}>{familiaritySubDescription(option.id, subOption.id)}</p>
														</div>
													{/each}
												</div>
											{/if}
										</div>
									{/each}
								</fieldset>
							{:else if question.type === 'essay'}
								<label class="sr-only" for={question.id}>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</label>
								<textarea class="text-input essay-input" id={question.id} maxlength={question.maxLength} placeholder={t.textPlaceholder} value={String(answers[question.id]?.value ?? '')} oninput={(event) => updateAnswer(question.id, { status: 'answered', value: event.currentTarget.value })}></textarea>
								<div class="input-footer">{t.textLength.replace('{max}', String(question.maxLength ?? 1000))}</div>
							{:else if question.type === 'currency'}
								<p class="control-hint">{t.currencyHint}</p>
								<div class="currency-row">
									<CurrencySelect id={`${question.id}-currency`} value={String(answers[question.id]?.value ?? '')} locale={surveyContentLocale} labels={{ placeholder: t.currencyPlaceholder, noMatches: t.currencyNoMatches, clear: t.currencyClear }} onselect={(code) => changeCurrency(question, { code })} />
									<label class="sr-only" for={`${question.id}-amount`}>{t.currencyAmountLabel}</label>
									<input class="text-input currency-amount" id={`${question.id}-amount`} type="number" inputmode="decimal" autocomplete="off" maxlength={currencyAmountMaxLength} placeholder={t.currencyAmountPlaceholder} value={answers[question.id]?.amount ?? ''} oninput={(event) => changeCurrency(question, { amount: event.currentTarget.value })} />
								</div>
							{:else if question.type === 'numeric'}
								{@const numericError = numericValidationMessage(question)}
								<label class="sr-only" for={question.id}>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</label>
								<input class="text-input number-input" id={question.id} type="number" min={question.min} max={question.max} step="1" placeholder={t.numericPlaceholder} value={String(answers[question.id]?.value ?? '')} aria-invalid={numericError ? 'true' : undefined} aria-describedby={numericError ? `${question.id}-numeric-error` : undefined} oninput={(event) => updateAnswer(question.id, { status: 'answered', value: event.currentTarget.value })} />
								{#if numericError}<p id={`${question.id}-numeric-error`} class="inline-message" role="alert">{numericError}</p>{/if}
							{:else}
								<label class="sr-only" for={question.id}>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</label>
								<input class="text-input" id={question.id} type="text" maxlength={question.maxLength} placeholder={t.textPlaceholder} value={String(answers[question.id]?.value ?? '')} oninput={(event) => updateAnswer(question.id, { status: 'answered', value: event.currentTarget.value })} />
								{#if question.maxLength}<div class="input-footer">{t.textLength.replace('{max}', String(question.maxLength))}</div>{/if}
							{/if}

							<div class="question-card-footer">
								<span class="answer-state">{answers[question.id]?.status === 'answered' ? t.statusComplete : answers[question.id]?.status === 'skipped' ? t.statusSkipped : ''}</span>
							</div>
						</article>
					{/each}
				</div>
				<div class="survey-controls">
					<button class="quiet-button" type="button" onclick={goBack}>← {t.back}</button>
					{#if routeMode === 'preview'}<a class="quiet-button" href={previewSource === 'admin' ? '/admin' : '/'}>← {previewSource === 'admin' ? t.backToAdministration : t.returnToPublicSite}</a>{/if}
					<span>{t.sectionProgress.replace('{done}', String(currentSectionProgress?.done ?? 0)).replace('{total}', String(currentSectionProgress?.total ?? 0))}</span>
					<button class="button primary" type="submit">{currentPage === activeSections.length - 1 ? t.review : t.continue} <span aria-hidden="true">→</span></button>
				</div>
				</form>
			</div>
		</div>
	{:else if stage === 'review'}
		<section class="review-screen" aria-labelledby="review-title">
			<p class="eyebrow">{t.reviewEyebrow}</p>
			<h1 id="review-title">{t.reviewTitle}</h1>
			<p class="review-intro">{routeMode === 'preview' ? t.previewReviewSummary : t.reviewSummary}</p>
		{#if routeMode === 'participant' && !data.isAuthenticated}
			<p class="prototype-notice">{t.signInRequired}</p>
			<a class="button secondary" href={participantLoginPath}>{t.signInToSubmit}</a>
		{/if}
			{#each activeSections as section, index (section.id)}
				<section class="review-section" aria-label={`${section.title} ${t.reviewSectionLabel}`}>
					<div class="review-section-head"><div><span class="eyebrow">{t.categoryPosition.replace('{current}', String(index + 1)).replace('{total}', String(activeSections.length))}</span><h2>{section.title}</h2></div><button class="text-action" type="button" onclick={() => editSection(index)}>{t.editSection} →</button></div>
					{#each visibleQuestions.filter((question) => categoryFor(question) === section.categoryKey && question.type !== 'directions') as question (question.id)}
						<div class="review-answer"><p>{resolvePrompt(question.prompt, activeQuestions, answers, question.id)}</p><strong>{answerLabel(question)}</strong></div>
					{/each}
				</section>
			{/each}
			{#if submissionError}<div class="validation-summary" role="alert">{t.submissionFailure}</div>{/if}
			<div class="review-actions"><button class="quiet-button" type="button" disabled={submitting} onclick={() => editSection(activeSections.length - 1)}>← {t.back}</button>{#if routeMode === 'preview'}<button class="button primary" type="button" onclick={exitPreview}>{t.exitPreviewAction} <span aria-hidden="true">→</span></button>{:else}<button class="button primary" type="button" disabled={submitting} aria-busy={submitting} onclick={submitSurvey}>{#if submitting}<BusyIcon busy={true} icon={Check} />{t.submittingResponse}{:else}{t.submitResponse} <span aria-hidden="true">→</span>{/if}</button>{/if}</div>
			<p class="prototype-notice">{routeMode === 'preview' ? t.draftPreviewNotice : t.participantNotice}</p>
		</section>
	{:else}
		<section class="completion-screen" aria-labelledby="complete-title">
			<div class="completion-check" aria-hidden="true">✓</div>
			<p class="eyebrow">{t.confirmationLabel}</p>
			<h1 id="complete-title">{t.completeTitle}</h1>
			<p>{alreadySubmitted ? t.submissionAlreadyRecorded : t.completeSummary}</p>
			{#if !alreadySubmitted}<div class="completion-id"><span>{t.participantId}</span><strong>{participantId}</strong></div>{/if}
			<div class="completion-id"><span>{t.responseStatus}</span><strong>{alreadySubmitted ? t.submissionAlreadyRecordedStatus : t.resultSaved}</strong></div>
			{#if alreadySubmitted && existingSubmissionId}<a class="text-action" href={`/profile/results/${encodeURIComponent(existingSubmissionId)}`}>{t.viewSavedResponse}</a>{/if}
			<div class="completion-actions"><a class="button secondary" href="/">{t.returnToPublicSite}</a><button class="quiet-button" type="button" onclick={resetSurvey}>{t.startOver}</button></div>
		</section>
	{/if}
	{/if}
</section>

<style>
	.survey-shell { min-height: 78vh; background: #0b0c10; color: #c5c6c7; padding: 0 5vw 88px; }
	.survey-topline { min-height: 74px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; border-bottom: 1px solid rgba(197,198,199,.16); gap: 20px; }
	.survey-back-link { font-size: 12px; color: #c5c6c7; }.survey-back-link:hover { color: #66fcf1; }
	.survey-product-label { display: flex; align-items: center; gap: 10px; text-transform: uppercase; letter-spacing: .08em; font-weight: 800; font-size: 10px; color: #fff; }
	.brand-mark { display: grid; grid-template-columns: repeat(3, 5px); gap: 2px; height: 18px; align-items: end; }.brand-mark i { width: 5px; background: #66fcf1; }.brand-mark i:nth-child(1) { height: 10px; }.brand-mark i:nth-child(2) { height: 18px; }.brand-mark i:nth-child(3) { height: 14px; }
	.demo-chip { justify-self: end; color: #66fcf1; border: 1px solid rgba(102,252,241,.45); padding: 5px 9px; text-transform: uppercase; font-size: 9px; letter-spacing: .12em; }
	.survey-intro { max-width: 1180px; margin: 0 auto; padding: clamp(56px, 9vw, 124px) 0; display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(260px, .7fr); gap: 10vw; align-items: end; }
	.intro-copy h1, .review-screen h1, .completion-screen h1 { color: #fff; font-size: clamp(46px, 6vw, 78px); line-height: 1.02; letter-spacing: -.04em; margin: 16px 0 22px; max-width: 780px; }
	.intro-summary { max-width: 640px; font-size: 18px; }.intro-facts { display: flex; gap: 24px; color: #66fcf1; font-size: 12px; text-transform: uppercase; letter-spacing: .1em; margin: 32px 0; }
	.intro-privacy { border-left: 1px solid #45a29e; padding: 8px 0 8px 24px; max-width: 390px; }.intro-privacy p { font-size: 13px; }.privacy-rule { border-top: 1px solid rgba(197,198,199,.16); margin: 24px 0; }.prototype-notice { color: #c5c6c7; font-size: 12px; }
	.button { min-height: 48px; }.quiet-button { background: none; border: 0; color: #c5c6c7; cursor: pointer; font-weight: 700; padding: 10px 0; }.quiet-button:hover { color: #66fcf1; }.category-skip-button { min-height: 42px; background: rgba(102,252,241,.08); border: 1px solid #66fcf1; color: #66fcf1; cursor: pointer; font-size: 12px; font-weight: 700; padding: 9px 16px; }.category-skip-button:hover { background: rgba(102,252,241,.16); }.category-skip-button:focus-visible { outline: 2px solid #66fcf1; outline-offset: 3px; }.survey-intro .button { min-width: 210px; }
	.survey-progress-header { max-width: 1180px; margin: 0 auto; padding: 32px 0 24px; border-bottom: 1px solid rgba(197,198,199,.16); }.progress-copy { display: flex; justify-content: space-between; font-size: 11px; text-transform: uppercase; letter-spacing: .1em; }.progress-copy strong { color: #66fcf1; font-size: 13px; }.overall-progress { height: 3px; background: rgba(197,198,199,.18); margin: 12px 0 28px; }.overall-progress span { height: 100%; background: #66fcf1; display: block; transition: width .2s ease; }
	.section-progress { display: flex; flex-wrap: wrap; gap: 12px 28px; }.section-step { display: flex; flex: 1 1 220px; min-width: 180px; align-items: center; gap: 12px; opacity: .48; }.section-step.active, .section-step.complete { opacity: 1; }.step-number { color: #66fcf1; font-size: 11px; }.section-step strong, .section-step small { display: block; }.section-step strong { color: #fff; font-size: 13px; }.section-step small { font-size: 10px; }
	.survey-workspace { max-width: 1180px; margin: 0 auto; display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 36px; padding-top: 56px; }.question-ruler { position: sticky; top: 20px; align-self: start; height: 240px; display: flex; gap: 12px; align-items: center; }.ruler-track { height: 180px; width: 2px; background: rgba(197,198,199,.18); position: relative; }.ruler-track span { position: absolute; top: 0; left: 0; right: 0; background: #66fcf1; }.ruler-label { color: #66fcf1; font-size: 11px; writing-mode: vertical-rl; }.question-column { min-width: 0; }.section-intro { padding-bottom: 30px; }.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }.section-intro h1 { color: #fff; font-size: clamp(38px, 5vw, 58px); margin: 12px 0; letter-spacing: -.04em; }.section-intro > p:nth-of-type(2) { margin: 0; }.category-skip { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 18px; text-align: right; }.category-skip .skipped-notice { margin: 0; }.skipped-question { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }.question-list { display: grid; gap: 18px; }
	.question-card { background: #1f2833; border: 1px solid rgba(197,198,199,.15); padding: clamp(22px, 4vw, 38px); scroll-margin-top: 28px; }.question-card.invalid { border-color: #ef9b8d; }.question-card.skipped { border-style: dashed; }.question-card:focus { outline: 2px solid #66fcf1; outline-offset: 3px; }
	.question-card-head { display: grid; grid-template-columns: 42px minmax(0,1fr) auto auto; gap: 16px; align-items: start; }.question-number { color: #66fcf1; font-size: 12px; padding-top: 4px; }.question-heading h2 { color: #fff; font-size: clamp(19px, 2vw, 25px); margin: 6px 0 10px; line-height: 1.2; letter-spacing: 0; }.question-heading p { font-size: 13px; margin: 0; max-width: 680px; }.question-tags { display: flex; flex-wrap: wrap; gap: 8px; }.question-tags span { color: #66fcf1; text-transform: uppercase; letter-spacing: .12em; font-size: 9px; }.question-tags span + span { color: #c5c6c7; }.requirement-tag { border: 1px solid rgba(197,198,199,.24); padding: 4px 7px; color: #c5c6c7; white-space: nowrap; text-transform: uppercase; font-size: 9px; letter-spacing: .1em; }.requirement-tag.required-tag { color: #66fcf1; border-color: rgba(102,252,241,.35); }
	.choice-list, .familiarity-list, .scale-fieldset { border: 0; margin: 28px 0 0; padding: 0; min-width: 0; }.choice-row { min-height: 56px; display: flex; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid rgba(197,198,199,.16); cursor: pointer; margin-top: 8px; position: relative; }.choice-row:hover { border-color: #45a29e; background: rgba(69,162,158,.08); }.choice-row input, .scale-choice input, .sub-answer input { position: absolute; opacity: 0; }.custom-radio, .custom-check { width: 18px; height: 18px; border: 1px solid #c5c6c7; flex: 0 0 auto; display: grid; place-items: center; }.custom-radio { border-radius: 50%; }.choice-row input:checked + .custom-radio { border-color: #66fcf1; }.choice-row input:checked + .custom-radio::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #66fcf1; }.choice-row input:checked + .custom-check { border-color: #66fcf1; background: #66fcf1; }.choice-row input:checked + .custom-check::after { content: '✓'; color: #0b0c10; font-size: 12px; font-weight: 900; }.choice-row input:focus-visible + span { outline: 2px solid #66fcf1; outline-offset: 4px; }.choice-indicator { color: #66fcf1; margin-left: auto; opacity: 0; }.choice-row:hover .choice-indicator, .choice-row input:checked ~ .choice-indicator { opacity: 1; }
	.control-hint { color: #c5c6c7; font-size: 12px; margin: 24px 0 10px; }.inline-message { color: #66fcf1; font-size: 12px; }.detail-label { display: block; margin: 12px 0 6px 48px; font-size: 12px; }.detail-input { margin-left: 48px; width: calc(100% - 48px) !important; }
	.scale-fieldset { margin-top: 32px; }.scale-labels { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 12px; }.scale-options { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }.scale-choice { cursor: pointer; }.scale-choice span { border: 1px solid rgba(197,198,199,.2); min-height: 54px; display: grid; place-items: center; color: #fff; }.scale-choice input:checked + span { background: #66fcf1; color: #0b0c10; border-color: #66fcf1; }.scale-choice input:focus-visible + span { outline: 2px solid #66fcf1; outline-offset: 3px; }
	.familiarity-option { border-bottom: 1px solid rgba(197,198,199,.15); padding-bottom: 10px; }.familiarity-option .choice-row { border: 0; }.sub-answer-list { display: flex; gap: 10px; flex-wrap: wrap; margin: 4px 0 8px 47px; }.sub-answer-option { flex: 1 1 180px; }.sub-answer { position: relative; display: inline-flex; cursor: pointer; border: 1px solid rgba(197,198,199,.22); padding: 7px 12px; font-size: 12px; }.sub-answer input:checked + span { color: #66fcf1; }.sub-answer:has(input:checked) { border-color: #45a29e; }.sub-answer input:focus-visible + span { outline: 2px solid #66fcf1; }.sub-answer-description { margin: 5px 4px 0; color: #aeb8bd; font-size: 11px; line-height: 1.45; }
	.text-input { display: block; width: 100%; min-height: 52px; border: 1px solid rgba(197,198,199,.24); background: #0b0c10; color: #fff; padding: 13px 15px; margin-top: 26px; }.text-input:focus { border-color: #66fcf1; outline: 2px solid rgba(102,252,241,.22); }.essay-input { min-height: 160px; resize: vertical; }.number-input { max-width: 220px; }.select-input { max-width: 460px; }.currency-row { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 26px; align-items: flex-start; }.currency-amount { flex: 0 1 220px; margin-top: 0; }.input-footer { text-align: right; font-size: 10px; margin-top: 7px; }.directions-box { display: flex; gap: 14px; align-items: flex-start; margin-top: 26px; border-left: 2px solid #66fcf1; padding: 14px 18px; background: rgba(11,12,16,.45); }.directions-box > span { border: 1px solid #66fcf1; width: 20px; height: 20px; text-align: center; color: #66fcf1; font-size: 12px; }.directions-box p { margin: 0; font-size: 13px; }.skipped-notice { padding: 18px; margin-top: 24px; border: 1px dashed rgba(197,198,199,.32); font-size: 13px; }
	.question-card-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 24px; padding-top: 14px; border-top: 1px solid rgba(197,198,199,.12); }.answer-state { color: #66fcf1; font-size: 10px; text-transform: uppercase; letter-spacing: .1em; }.validation-summary { border-left: 3px solid #ef9b8d; background: rgba(239,155,141,.08); padding: 14px 18px; margin-bottom: 18px; display: grid; gap: 4px; }.validation-summary strong { color: #fff; }.validation-summary span { font-size: 12px; }
	.survey-controls { position: sticky; bottom: 0; display: grid; grid-template-columns: 1fr 1fr 1fr; align-items: center; gap: 16px; margin-top: 24px; padding: 16px 20px; background: rgba(11,12,16,.96); border: 1px solid rgba(197,198,199,.16); z-index: 4; }.survey-controls > span { text-align: center; font-size: 11px; }.survey-controls .button { justify-self: end; min-width: 150px; }.survey-controls .quiet-button { justify-self: start; }
	.review-screen, .completion-screen { max-width: 920px; margin: 0 auto; padding: clamp(48px, 8vw, 100px) 0; }.review-intro { max-width: 620px; font-size: 16px; margin-bottom: 40px; }.review-section { border-top: 1px solid rgba(197,198,199,.2); padding: 24px 0; }.review-section-head { display: flex; justify-content: space-between; align-items: center; }.review-section-head h2 { color: #fff; font-size: 27px; margin: 7px 0 18px; }.text-action { background: none; border: 0; color: #66fcf1; cursor: pointer; font-weight: 700; }.review-answer { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; border-top: 1px solid rgba(197,198,199,.1); padding: 16px 0; }.review-answer p { margin: 0; font-size: 13px; }.review-answer strong { color: #fff; font-size: 13px; font-weight: 600; }.review-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 36px; }.review-screen > .prototype-notice { border-top: 1px solid rgba(197,198,199,.16); margin-top: 36px; padding-top: 18px; }
	.completion-screen { max-width: 660px; text-align: center; }.completion-check { width: 62px; height: 62px; display: grid; place-items: center; border: 1px solid #66fcf1; border-radius: 50%; color: #66fcf1; font-size: 28px; margin: 0 auto 28px; }.completion-screen h1 { font-size: clamp(42px, 5vw, 64px); }.completion-screen > p:not(.eyebrow) { max-width: 520px; margin: 0 auto 32px; }.completion-id { display: flex; justify-content: space-between; gap: 18px; border-top: 1px solid rgba(197,198,199,.16); padding: 14px 4px; text-align: left; font-size: 12px; }.completion-id strong { color: #66fcf1; overflow-wrap: anywhere; }.completion-actions { display: flex; justify-content: center; align-items: center; gap: 26px; margin-top: 30px; }
	@media (max-width: 800px) { .survey-shell { padding-left: 20px; padding-right: 20px; }.survey-intro { grid-template-columns: 1fr; gap: 40px; }.intro-privacy { max-width: none; }.survey-workspace { grid-template-columns: 34px minmax(0,1fr); gap: 14px; }.question-ruler { height: 180px; }.ruler-track { height: 130px; }.section-step { gap: 7px; }.section-step small { display: none; }.survey-controls { grid-template-columns: auto 1fr auto; padding: 12px; }.survey-controls .button { min-width: auto; padding: 0 14px; }.survey-controls > span { font-size: 9px; } }
	@media (max-width: 520px) { .survey-topline { grid-template-columns: 1fr auto; }.survey-product-label { display: none; }.survey-intro { padding-top: 64px; }.intro-copy h1 { font-size: 48px; }.section-progress { gap: 8px; }.section-step { align-items: flex-start; flex-direction: column; }.section-step strong { font-size: 11px; }.section-heading { align-items: flex-start; gap: 12px; }.category-skip { align-items: flex-end; flex-direction: column; max-width: 46%; }.question-card-head { grid-template-columns: 26px minmax(0,1fr) auto; gap: 8px; }.category-skip-button { grid-column: 3; justify-self: end; }.requirement-tag { grid-column: 2; justify-self: start; }.question-heading h2 { font-size: 19px; }.question-card { padding: 20px 16px; }.survey-workspace { grid-template-columns: 20px minmax(0,1fr); gap: 10px; }.question-ruler { gap: 6px; }.ruler-track { width: 1px; }.ruler-label { font-size: 9px; }.scale-options { gap: 4px; }.scale-choice span { min-height: 46px; }.review-answer { grid-template-columns: 1fr; gap: 6px; }.review-section-head { align-items: flex-start; gap: 12px; }.completion-actions { flex-direction: column; }.survey-controls > span { display: none; }.survey-controls { grid-template-columns: 1fr 1fr; }.survey-controls .button { grid-column: 2; }.survey-controls .quiet-button { grid-column: 1; grid-row: 1; } }
	.waiting-screen { max-width:860px; min-height:56vh; margin:0 auto; padding:clamp(54px,9vw,112px) 0; }.waiting-screen h1 { max-width:760px; margin:16px 0 18px; color:#fff; font-size:clamp(42px,6vw,68px); line-height:1.04; }.waiting-summary { max-width:620px; color:#c5c6c7; font-size:16px; line-height:1.65; }.launch-date-block { display:grid; gap:7px; width:max-content; max-width:100%; margin:34px 0 28px; padding:16px 20px; border-left:2px solid #66fcf1; background:#151d24; }.launch-date-block span { color:#9ca8ac; font-size:10px; text-transform:uppercase; }.launch-date-block strong { color:#fff; font-size:18px; }.waiting-screen .button { display:inline-flex; align-items:center; min-height:42px; padding:0 14px; border:1px solid rgba(197,198,199,.24); color:#c5c6c7; text-decoration:none; }.waiting-screen .button:hover { border-color:#66fcf1; color:#66fcf1; }.preview-mode-banner { max-width:1180px; margin:18px auto 0; padding:10px 14px; border-left:2px solid #e4d8a4; background:rgba(228,216,164,.07); color:#e4d8a4; font-size:11px; }
	@media (prefers-reduced-motion: reduce) { .overall-progress span { transition: none; } }
</style>