<script lang="ts">
	import Papa from 'papaparse';
	import mainLogo from '#lib/assets/main logo transparency-01.png';
	import { untrack } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import BusyIcon from '#lib/components/BusyIcon.svelte';
	import { createBusyTracker } from '../../lib/admin/busy';
	import { summarizePublication, type PublicationState, type QuestionPublication } from '../../lib/admin/publication-state';
	import type { PageProps } from './$types';
	import {
		Archive,
		ArrowDown,
		ArrowUp,
		BookOpenCheck,
		ChartColumn,
		Check,
		Copy,
		Download,
		Eye,
		GitBranch,
		LayoutDashboard,
		ListChecks,
		LockKeyhole,
		LockKeyholeOpen,
		Plus,
		RotateCcw,
		Search,
		ShieldCheck,
		Sparkles,
		TriangleAlert,
		Upload,
		Users,
		UsersRound,
		X
	} from '@lucide/svelte';
	import { adminPublish, adminSave } from '../../lib/analytics';
	import { getLocaleContext } from '../../lib/locales/context.svelte';
	import { translationsFor } from '../../lib/locales';
	import {
		assignCentralAnswer,
		canDeleteCategory,
		categoryHasReferences,
		cloneQuestion as cloneQuestionModel,
		collectQuestionValidationIssues,
		countQuestionsInCategory,
		createCloneIdFactory,
		createDraftQuestion,
		createSampleQuestions,
		filterQuestions,
		getDisplayRuleRoots,
		getQuestionCategorySelection,
		moveQuestion,
		moveQuestionToRetiredCategory,
		normalizeQuestionCategory,
		questionCategoryName,
		questionCsvColumns,
		questionsToExportRows,
		reconcileCentralAnswerUsage,
		renameQuestionCategory,
		setQuestionCategory,
		restoreQuestionCategory,
		type AdminCategory,
		type QuestionValidationIssue,
		updateQuestion,
		validateImportedPipedPrompts,
		validateQuestion
	} from '../../lib/admin/admin-model';
	import { isRetiredCategory } from '../../lib/admin/category-model';
import { createSaveQueue } from '../../lib/admin/save-queue';
import { saveDraftBeforePreview } from '../../lib/admin/preview';
import type { SurveyPreviewInviteExpiry, SurveyPreviewInviteResult } from '../../lib/server/survey-preview-invites';
import {
	getFamiliarityOptions,
	normalizeShowWhen,
	type FlatShowWhenRule,
	type GroupedShowWhenRule,
	type QuestionType,
	type ShowWhenBlock,
	type ShowWhenCondition,
	type ShowWhenOperator,
	type SurveyOption,
	type SurveyQuestion
} from '../../lib/survey/model';

	type View = 'overview' | 'users' | 'questions' | 'categories' | 'answers' | 'results';
	type QuestionStatus = 'draft' | 'published' | 'retired';
	type AdminQuestion = SurveyQuestion & { status: QuestionStatus };
	type RuleEffect = 'display' | 'skip';
	type AdminUser = { id: string; name: string; email: string; role: 'participant' | 'admin'; active: boolean };
	type CentralAnswer = { id: string; text: string; active: boolean; usedBy: string[] };
	type AdminState = {
		questions: AdminQuestion[];
		users: AdminUser[];
		answers: CentralAnswer[];
		locked: boolean;
		surveyPublished: boolean;
		surveyClosed: boolean;
		expectedLaunchDate: string;
		publishedQuestions: AdminQuestion[];
	};
	type ImportRow = { id?: string; category?: string; type?: string; prompt?: string; required?: string; options?: string; max?: string };
	class CategoryRequestError extends Error {
		readonly status: number;

		constructor(message: string, status: number) {
			super(message);
			this.status = status;
		}
	}

	function mutationLockError(): Error {
		feedback = t.lockedMessage;
		return new Error(t.lockedMessage);
	}

	let { data }: PageProps = $props();
	const initialAdminData = untrack(() => data);
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const translations = $derived(translationsFor(localeContext.locale));
	const t = $derived(translations.adminUi);
	const surveyT = $derived(translations.surveyUi);

	const questionTypes: QuestionType[] = ['directions', 'scale', 'multi', 'single', 'essay', 'shortText', 'numeric', 'familiarity', 'dropdown', 'currency'];
	const familiarityRuleOptions = $derived(getFamiliarityOptions({
		neverHeard: surveyT.familiarityNeverHeard,
		heard: surveyT.familiarityHeard,
		used: surveyT.familiarityUsed,
		notInterested: surveyT.familiarityNotInterested,
		interested: surveyT.familiarityInterested,
		positive: surveyT.familiarityPositive,
		negative: surveyT.familiarityNegative
	}));
	const navItems = $derived([
		{ id: 'overview' as View, label: t.navOverview },
		{ id: 'users' as View, label: t.navUsers },
		{ id: 'questions' as View, label: t.navQuestions },
		{ id: 'categories' as View, label: t.navCategories },
		{ id: 'answers' as View, label: t.navAnswers },
		{ id: 'results' as View, label: t.navResults }
	]);

	let adminState = $state<AdminState>(initialAdminData.adminState as unknown as AdminState);
	let categories = $state<AdminCategory[]>(initialAdminData.categories as AdminCategory[]);
	let activeView = $state<View>('overview');
	let questionMode = $state<'list' | 'flow'>('list');
	let questionSearch = $state('');
	let questionCategory = $state('');
	let userSearch = $state('');
	let answerSearch = $state('');
	let selectedQuestionId = $state('');
	let draft = $state<AdminQuestion | null>(null);
	let ruleEffect = $state<RuleEffect>('display');
	let newAnswerText = $state('');
	let feedback = $state('');
	let validationIssues = $state<QuestionValidationIssue[]>([]);
	let importReport = $state('');
	let localChanges = $state(false);
	let newCategoryName = $state('');
	let categoryNameEdits = $state<Record<string, string>>({});
	let categorySkipButtonEdits = $state<Record<string, string>>({});
	let categoryBusy = $state('');
	let categoryMutationPending = $state(false);
	let categoryMutationQueued = $state(false);
	let questionMutationPending = $state(false);
	let busyKeys = $state<string[]>([]);
	let loadedLocale = $state(initialAdminData.locale);

	$effect(() => {
		if (data.locale === loadedLocale) return;
		loadedLocale = data.locale;
		const currentDraft = draft;
		const currentSelectedQuestionId = selectedQuestionId;
		adminState = data.adminState as unknown as AdminState;
		categories = data.categories as AdminCategory[];
		if (currentDraft) {
			const refreshedDraft = adminState.questions.find((question) => question.id === currentDraft.id);
			draft = refreshedDraft ? { ...refreshedDraft } : null;
		}
		selectedQuestionId = currentSelectedQuestionId;
	});
	let inviteEmails = $state('');
	let inviteExpiry = $state<SurveyPreviewInviteExpiry>('1d');
	let generatedInvites = $state<SurveyPreviewInviteResult[]>([]);

	const sectionTitle = $derived({
		overview: t.overviewTitle,
		users: t.usersTitle,
		questions: t.questionsTitle,
		categories: t.categoriesTitle,
		answers: t.answersTitle,
		results: t.resultsTitle
	}[activeView]);
	const sectionDescription = $derived({
		overview: t.overviewDescription,
		users: t.usersDescription,
		questions: t.questionsDescription,
		categories: t.categoriesDescription,
		answers: t.answersDescription,
		results: t.resultsDescription
	}[activeView]);
	const activeQuestions = $derived(adminState.questions.filter((question) => question.status !== 'retired'));
	const publication = $derived(summarizePublication(adminState.questions, adminState.publishedQuestions, adminState.surveyPublished));
	let publicationFilter = $state<'' | 'pending'>('');
	const mutationInFlight = $derived(categoryMutationPending || categoryMutationQueued || questionMutationPending);
	const questionMutationLocked = $derived(adminState.locked || mutationInFlight);
	const questionCategories = $derived([...categories].sort((left, right) =>
		left.displayPosition - right.displayPosition || left.name.localeCompare(right.name)
	));
	const editableQuestionCategories = $derived(questionCategories.filter((category) => !isRetiredCategory(category)));
	const categoryRows = $derived(categories
		.map((category) => {
			const questionCount = countQuestionsInCategory(adminState.questions, category, categories);
			return { ...category, questionCount };
		})
		.sort((left, right) => left.displayPosition - right.displayPosition || left.name.localeCompare(right.name)));
	const filteredQuestions = $derived(filterQuestions(adminState.questions, questionSearch, questionCategory, categories)
		.filter((question) => publicationFilter !== 'pending' || !['live', 'retired'].includes(publicationOf(question).state)));
	const filteredUsers = $derived(adminState.users.filter((user) =>
		`${user.name} ${user.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())
	));
	const filteredAnswers = $derived(adminState.answers.filter((answer) =>
		`${answer.text} ${answer.id}`.toLowerCase().includes(answerSearch.trim().toLowerCase())
	));
	const selectedQuestion = $derived(adminState.questions.find((question) => question.id === selectedQuestionId));
	const draftDisplayRule = $derived(draft ? (ruleEffect === 'skip' ? draft.skipWhen : draft.showWhen) ? normalizeShowWhen(ruleEffect === 'skip' ? draft.skipWhen : draft.showWhen) : undefined : undefined);

	const persist = createSaveQueue(async () => {
		try {
			const response = await fetch('/api/admin/state', {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ...adminState, locale: localeContext.locale })
			});
			if (!response.ok) {
				let message: string = t.saveFailure;
				try {
					const body = await response.json() as { error?: unknown };
					if (typeof body.error === 'string' && body.error.trim()) message = body.error;
				} catch {
					// Preserve the generic save message when the response is not JSON.
				}
				throw new Error(message);
			}
			localChanges = true;
			feedback = t.savedToDatabase;
			adminSave('success');
			return true;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.saveFailure;
			adminSave('failure');
			return false;
		}
	});

	const busy = createBusyTracker(() => busyKeys, (keys) => busyKeys = keys);
	// Keeps a control busy until its own work and every save queued behind it have settled.
	function withBusy(key: string, handler: () => unknown): Promise<void> {
		return busy.run(key, handler, () => persist.idle?.() ?? Promise.resolve());
	}
	const savingToDatabase = $derived(busy.any || Boolean(categoryBusy));

	function navigate(view: View) {
		activeView = view;
		feedback = '';
		importReport = '';
	}

	const typeLabels = $derived<Record<QuestionType, string>>({
		directions: t.typeDirections,
		scale: t.typeScale,
		multi: t.typeMulti,
		single: t.typeSingle,
		essay: t.typeEssay,
		shortText: t.typeShortText,
		numeric: t.typeNumeric,
		familiarity: t.typeFamiliarity,
		dropdown: t.typeDropdown,
		currency: t.typeCurrency
	});

	function typeLabel(type: QuestionType): string {
		return typeLabels[type];
	}

	const publicationLabels = $derived<Record<PublicationState, string>>({
		live: t.publicationLive,
		new: t.publicationNew,
		changed: t.publicationChanged,
		removing: t.publicationRemoving,
		draft: t.publicationDraft,
		retired: t.publicationRetired
	});
	const publicationHints = $derived<Record<PublicationState, string>>({
		live: t.publicationLiveHint,
		new: t.publicationNewHint,
		changed: t.publicationChangedHint,
		removing: t.publicationRemovingHint,
		draft: t.publicationDraftHint,
		retired: t.publicationRetiredHint
	});
	const publicationFieldLabels = $derived<Record<string, string>>({
		category: t.publicationFieldCategory, type: t.publicationFieldType, prompt: t.publicationFieldPrompt,
		description: t.publicationFieldDescription, required: t.publicationFieldRequired, skippable: t.publicationFieldSkippable,
		options: t.publicationFieldOptions, min: t.publicationFieldMin, max: t.publicationFieldMax,
		minLabel: t.publicationFieldMinLabel, maxLabel: t.publicationFieldMaxLabel, maxLength: t.publicationFieldMaxLength,
		numericOnly: t.publicationFieldNumericOnly, showWhen: t.publicationFieldShowWhen, skipWhen: t.publicationFieldSkipWhen,
		order: t.publicationFieldOrder
	});

	function publicationOf(question: AdminQuestion): QuestionPublication {
		return publication.byQuestion.get(question.id) ?? { state: 'draft', changes: [] };
	}

	function publicationLabel(question: AdminQuestion): string {
		return publicationLabels[publicationOf(question).state];
	}

	function publicationHint(question: AdminQuestion): string {
		const { state, changes } = publicationOf(question);
		const fields = changes.map((field) => publicationFieldLabels[field] ?? field).join(', ');
		return publicationHints[state].replace('{fields}', fields);
	}

	function pendingNoun(count: number): string {
		return count === 1 ? t.publicationNounSingular : t.publicationNounPlural;
	}

	function publishButtonLabel(): string {
		if (!adminState.surveyPublished) return t.publishFirst;
		return publication.pending ? t.publishPending.replace('{count}', String(publication.pending)).replace('{noun}', pendingNoun(publication.pending)) : t.publishNothing;
	}

	async function setSurveyClosed(closed: boolean) {
		const response = await fetch('/api/admin/survey/status', {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ closed })
		});
		if (!response.ok) {
			let message: string = t.surveyStatusFailure;
			try {
				const body = await response.json() as { error?: unknown };
				if (typeof body.error === 'string' && body.error.trim()) message = body.error;
			} catch {
				// Preserve the generic status message when the response is not JSON.
			}
			throw new Error(message);
		}
		adminState.surveyClosed = closed;
		feedback = closed ? t.surveyClosed : t.surveyReopened;
	}

	function categoryWithCount(category: AdminCategory, fallbackCount = 0): AdminCategory {
		const questionCount = typeof category.questionCount === 'number' && Number.isFinite(category.questionCount) ? category.questionCount : fallbackCount;
		return { ...category, questionCount };
	}

	function appendCategory(category: AdminCategory): void {
		const updated = [...categories.filter((item) => item.id !== category.id), category];
		const retired = updated.find(isRetiredCategory);
		if (retired) {
			const highestPosition = updated
				.filter((item) => item.id !== retired.id)
				.reduce((highest, item) => Math.max(highest, item.displayPosition), -1);
			categories = updated.map((item) =>
				item.id === retired.id ? { ...item, displayPosition: highestPosition + 1 } : item
			);
			return;
		}
		categories = updated;
	}

	async function categoryRequest<T>(url: string, init?: RequestInit): Promise<T> {
		const response = await fetch(url, init);
		if (!response.ok) {
			let message: string = t.categorySaveFailure;
			try {
				const body = await response.json() as { error?: unknown };
				if (typeof body.error === 'string' && body.error.trim()) message = body.error;
			} catch {
				// Preserve the generic category message when the response is not JSON.
			}
			throw new CategoryRequestError(message, response.status);
		}
		if (response.status === 204) return undefined as T;
		return await response.json() as T;
	}

	async function createCategory() {
		if (adminState.locked || categoryMutationPending || questionMutationPending) {
			feedback = t.lockedMessage;
			return;
		}
		const name = newCategoryName.trim();
		if (!name) {
			feedback = t.categoryNameRequired;
			return;
		}
		categoryBusy = 'create';
		try {
			const result = await categoryRequest<{ category: AdminCategory }>('/api/admin/categories', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name })
			});
			appendCategory(categoryWithCount(result.category));
			newCategoryName = '';
			feedback = t.categoryCreated;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryBusy = '';
		}
	}

	function categoryEditName(category: AdminCategory): string {
		return categoryNameEdits[category.id] ?? category.name;
	}

	function categorySkipButtonText(category: AdminCategory): string {
		return categorySkipButtonEdits[category.id] ?? category.skipButtonText ?? '';
	}

	async function saveCategorySkipButtonText(category: AdminCategory, text: string) {
		const skipButtonText = text.trim();
		if (skipButtonText === (category.skipButtonText ?? '')) {
			categorySkipButtonEdits[category.id] = skipButtonText;
			return;
		}
		if (adminState.locked || categoryMutationPending || categoryMutationQueued || questionMutationPending) {
			categorySkipButtonEdits[category.id] = category.skipButtonText ?? '';
			feedback = t.lockedMessage;
			return;
		}
		categoryBusy = `skip-label-${category.id}`;
		try {
			await persist.enqueue(async () => {
				categoryMutationPending = true;
				try {
					const result = await categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
						method: 'PATCH',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ skipButtonText })
					});
					const updatedCategory = categoryWithCount(result.category, category.questionCount ?? 0);
					categories = categories.map((item) => item.id === category.id ? updatedCategory : item);
					categorySkipButtonEdits[category.id] = updatedCategory.skipButtonText ?? '';
				} finally {
					categoryMutationPending = false;
				}
			});
			feedback = t.categoryUpdated;
		} catch (cause) {
			categorySkipButtonEdits[category.id] = category.skipButtonText ?? '';
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryBusy = '';
		}
	}

	function categoryIsProtected(category: AdminCategory): boolean {
		return !canDeleteCategory({ ...category, questionCount: 0 });
	}

	function categoryReservedHint(category: AdminCategory): string {
		return isRetiredCategory(category) ? t.categoryRetiredHint : t.categoryUncategorizedHint;
	}

	function canMoveCategory(categoryId: string, direction: -1 | 1): boolean {
		const index = categoryRows.findIndex((category) => category.id === categoryId);
		const category = categoryRows[index];
		const target = categoryRows[index + direction];
		return Boolean(category && target && !categoryIsProtected(category) && !categoryIsProtected(target));
	}

	function categoryUsageMessage(category: AdminCategory): string | undefined {
		if (categoryHasReferences(category, adminState.questions, draft, categories)) return t.categoryInUse;
		if (categoryHasReferences({ ...category, questionCount: 0 }, adminState.publishedQuestions, null, categories)) return t.categoryInPublishedSurvey;
		return undefined;
	}

	async function refreshCategories() {
		const result = await categoryRequest<{ categories: AdminCategory[] }>('/api/admin/categories');
		const currentCounts = new Map(categories.map((item) => [item.id, item.questionCount ?? 0]));
		categories = result.categories.map((category) => categoryWithCount(category, currentCounts.get(category.id) ?? 0));
	}

	function categoryNameKey(name: string): string {
		return normalizeQuestionCategory(name).toLowerCase();
	}

	function findManagedCategory(name: string): AdminCategory | undefined {
		const key = categoryNameKey(name);
		return categories.find((category) => categoryNameKey(category.name) === key);
	}

	async function ensureManagedCategory(name: string, createdCategories?: AdminCategory[]): Promise<AdminCategory> {
		const existing = findManagedCategory(name);
		if (existing) return existing;
		try {
			const result = await categoryRequest<{ category: AdminCategory }>('/api/admin/categories', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name: name.trim() })
			});
			const created = categoryWithCount(result.category);
			const duplicate = findManagedCategory(created.name);
			if (duplicate) return duplicate;
			createdCategories?.push(created);
			appendCategory(created);
			return created;
		} catch (cause) {
			if (cause instanceof CategoryRequestError && cause.status === 409) {
				await refreshCategories();
				const refreshed = findManagedCategory(name);
				if (refreshed) return refreshed;
			}
			throw cause;
		}
	}

	async function rollbackManagedCategories(createdCategories: readonly AdminCategory[]): Promise<void> {
		const unique = [...new Map(createdCategories.map((category) => [category.id, category])).values()];
		if (!unique.length) return;
		const results = await Promise.allSettled(unique.map((category) =>
			categoryRequest<void>(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: 'DELETE' })
		));
		const cleanupSucceeded = results.every((result) => result.status === 'fulfilled');
		let refreshSucceeded = false;
		try {
			await refreshCategories();
			refreshSucceeded = true;
		} catch {
			// Preserve locally created categories when cleanup recovery cannot refresh.
		}
		if (!cleanupSucceeded || !refreshSucceeded) {
			const existing = new SvelteMap(categories.map((category) => [category.id, category]));
			for (const category of unique) existing.set(category.id, category);
			categories = [...existing.values()];
		}
	}

	async function assignManagedCategories(questions: AdminQuestion[], createdCategories: AdminCategory[] = []): Promise<AdminQuestion[]> {
		const managed = new SvelteMap<string, AdminCategory>();
		const assigned: AdminQuestion[] = [];
		for (const question of questions) {
			const name = question.category.trim() || 'Uncategorized';
			const key = categoryNameKey(name);
			const category = managed.get(key) ?? await ensureManagedCategory(name, createdCategories);
			if (adminState.locked || categoryMutationPending) throw mutationLockError();
			managed.set(key, category);
			assigned.push({ ...question, categoryId: category.id, category: category.name, skippable: category.skippable === true });
		}
		return assigned;
	}

	async function renameCategory(category: AdminCategory) {
		if (categoryIsProtected(category)) {
			feedback = t.categoryProtected;
			return;
		}
		if (adminState.locked || categoryMutationPending || questionMutationPending) {
			feedback = t.lockedMessage;
			return;
		}
		const name = (categoryNameEdits[category.id] ?? category.name).trim();
		if (!name) {
			feedback = t.categoryNameRequired;
			return;
		}
		if (name === category.name) {
			delete categoryNameEdits[category.id];
			return;
		}
		categoryBusy = `rename-${category.id}`;
		try {
			const saved = await persist.enqueue(async (save) => {
				const result = await categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ name })
				});
				const currentCategory = categories.find((item) => item.id === category.id) ?? category;
				const updatedCategory = categoryWithCount(result.category, currentCategory.questionCount ?? 0);
				categories = categories.map((item) => item.id === category.id ? updatedCategory : item);
				adminState.questions = adminState.questions.map((question) =>
					renameQuestionCategory(question, updatedCategory, category.name, categories)
				);
				adminState.publishedQuestions = adminState.publishedQuestions.map((question) =>
					renameQuestionCategory(question, updatedCategory, category.name, categories)
				);
				if (draft) draft = renameQuestionCategory(draft, updatedCategory, category.name, categories);
				delete categoryNameEdits[category.id];
				return await save();
			});
			feedback = saved ? t.categoryUpdated : t.saveFailure;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryBusy = '';
		}
	}

	async function toggleCategorySkippable(category: AdminCategory, skippable: boolean) {
		if (categoryIsProtected(category)) {
			feedback = t.categoryProtected;
			return;
		}
		if (adminState.locked || categoryMutationPending || categoryMutationQueued || questionMutationPending) {
			feedback = t.lockedMessage;
			return;
		}
		categoryBusy = `skippable-${category.id}`;
		try {
			await persist.enqueue(async () => {
				categoryMutationPending = true;
				try {
					const result = await categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
						method: 'PATCH',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ skippable })
					});
					const updatedCategory = categoryWithCount(result.category, category.questionCount ?? 0);
					categories = categories.map((item) => item.id === category.id ? updatedCategory : item);
					adminState.questions = adminState.questions.map((question) =>
						getQuestionCategorySelection(question, categories).categoryId === category.id ? { ...question, skippable } : question
					);
					adminState.publishedQuestions = adminState.publishedQuestions.map((question) =>
						getQuestionCategorySelection(question, categories).categoryId === category.id ? { ...question, skippable } : question
					);
					if (draft && getQuestionCategorySelection(draft, categories).categoryId === category.id) draft = { ...draft, skippable };
				} finally {
					categoryMutationPending = false;
				}
			});
			feedback = t.categoryUpdated;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryBusy = '';
		}
	}

	async function moveCategory(categoryId: string, direction: -1 | 1) {
		if (adminState.locked || categoryMutationPending || questionMutationPending) {
			feedback = t.lockedMessage;
			return;
		}
		const index = categoryRows.findIndex((category) => category.id === categoryId);
		const category = categoryRows[index];
		const target = categoryRows[index + direction];
		if (!category || !target) return;
		if (categoryIsProtected(category) || categoryIsProtected(target)) {
			feedback = t.categoryProtected;
			return;
		}
		const originalPositions = new Map([
			[category.id, category.displayPosition],
			[target.id, target.displayPosition]
		]);
		categoryBusy = `move-${categoryId}`;
		try {
			const [updatedResult, movedResult] = await Promise.allSettled([
				categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ displayPosition: target.displayPosition })
				}),
				categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(target.id)}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ displayPosition: category.displayPosition })
				})
			]);
			if (updatedResult.status === 'rejected' || movedResult.status === 'rejected') {
				const successfulUpdates = [
					{ id: category.id, originalPosition: originalPositions.get(category.id), result: updatedResult },
					{ id: target.id, originalPosition: originalPositions.get(target.id), result: movedResult }
				].filter((update): update is { id: string; originalPosition: number; result: PromiseFulfilledResult<{ category: AdminCategory }> } =>
					update.result.status === 'fulfilled' && update.originalPosition !== undefined
				);
				await Promise.allSettled(successfulUpdates.map(({ id, originalPosition }) =>
					categoryRequest<{ category: AdminCategory }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
						method: 'PATCH',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ displayPosition: originalPosition })
					})
				));
				try {
					await refreshCategories();
				} catch {
					// Preserve the original PATCH failure when the recovery request also fails.
				}
				if (updatedResult.status === 'rejected') throw updatedResult.reason;
				if (movedResult.status === 'rejected') throw movedResult.reason;
			}
			categories = categories.map((item) => {
				if (item.id === category.id) return categoryWithCount(updatedResult.value.category, category.questionCount ?? 0);
				if (item.id === target.id) return categoryWithCount(movedResult.value.category, target.questionCount ?? 0);
				return item;
			});
			feedback = t.categoryUpdated;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryBusy = '';
		}
	}

	async function deleteCategory(category: AdminCategory) {
		if (adminState.locked || categoryMutationPending || categoryMutationQueued) {
			feedback = t.lockedMessage;
			return;
		}
		if (categoryIsProtected(category)) {
			feedback = t.categoryProtected;
			return;
		}
		const usageMessage = categoryUsageMessage(category);
		if (usageMessage) {
			feedback = usageMessage;
			return;
		}
		categoryMutationQueued = true;
		categoryBusy = `delete-${category.id}`;
		try {
			await persist.enqueue(async () => {
				categoryMutationPending = true;
				try {
					await categoryRequest<void>(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: 'DELETE' });
					categories = categories.filter((item) => item.id !== category.id);
					if (questionCategory === category.id) questionCategory = '';
				} finally {
					categoryMutationPending = false;
				}
			});
			feedback = t.categoryDeleted;
		} catch (cause) {
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			categoryMutationQueued = false;
			categoryBusy = '';
		}
	}

	function questionMutationBlocked(): boolean {
		if (!questionMutationLocked) return false;
		feedback = t.lockedMessage;
		return true;
	}

	function chooseQuestion(question: AdminQuestion) {
		selectedQuestionId = question.id;
		const selectedCategory = getQuestionCategorySelection(question, categories);
		draft = { ...JSON.parse(JSON.stringify(question)) as AdminQuestion, ...selectedCategory };
		ruleEffect = question.skipWhen ? 'skip' : 'display';
		feedback = '';
	}

	function changeDraftCategory(categoryId: string) {
		if (!draft || questionMutationBlocked()) return;
		draft = setQuestionCategory(draft, categoryId, categories);
	}

	function createQuestion() {
		if (questionMutationBlocked()) return;
		const nextPage = Math.max(-1, ...adminState.questions.map((question) => question.page ?? -1)) + 1;
		const draftQuestion = createDraftQuestion(`item-${crypto.randomUUID().slice(0, 8)}`, nextPage);
		const question: AdminQuestion = { ...draftQuestion, ...getQuestionCategorySelection(draftQuestion, categories) };
		adminState.questions = [...adminState.questions, question];
		chooseQuestion(question);
		activeView = 'questions';
		persist();
	}

	async function addSampleQuestions() {
		if (questionMutationBlocked()) return;
		questionMutationPending = true;
		const createdCategories: AdminCategory[] = [];
		try {
			await persist.enqueue(async (save) => {
				const firstPage = Math.max(-1, ...adminState.questions.map((question) => question.page ?? -1)) + 1;
				const samples = createSampleQuestions(crypto.randomUUID(), firstPage).map((question) => ({
					...question,
					status: 'draft' as const
				}));
				const managedSamples = await assignManagedCategories(samples, createdCategories);
				if (adminState.locked || categoryMutationPending) throw mutationLockError();
				const currentQuestions = adminState.questions;
				const existingIds = new Set(currentQuestions.map((question) => question.id));
				const added = managedSamples.filter((question) => !existingIds.has(question.id));
				adminState.questions = [...currentQuestions, ...added];
				if (added[0]) chooseQuestion(added[0]);
				activeView = 'questions';
				questionMode = 'list';
				if (!(await save())) {
					adminState.questions = adminState.questions.filter((question) => !added.some((item) => item.id === question.id));
					draft = null;
					return false;
				}
				return true;
			}).then(async (saved) => {
				if (!saved) {
					const message = feedback || t.saveFailure;
					await rollbackManagedCategories(createdCategories);
					feedback = message;
				}
			});
		} catch (cause) {
			await rollbackManagedCategories(createdCategories);
			feedback = cause instanceof Error ? cause.message : t.categorySaveFailure;
		} finally {
			questionMutationPending = false;
		}
	}

	function saveQuestionDraft(): Promise<boolean> {
		if (questionMutationBlocked()) return Promise.resolve(false);
		if (!draft) return Promise.resolve(false);
		const questionToSave = draft.status === 'retired' ? restoreQuestionCategory(draft, categories) : draft;
		const result = updateQuestion(questionToSave, {}, questionMutationLocked);
		if (result.error) {
			feedback = t.lockedMessage;
			return Promise.resolve(false);
		}
		const issues = validateQuestion(questionToSave);
		if (issues.length) {
			validationIssues = collectQuestionValidationIssues(adminState.questions);
			feedback = t.validationFailed;
			return Promise.resolve(false);
		}
		const updated: AdminQuestion = { ...result.question, status: 'draft' };
		adminState.questions = adminState.questions.map((question) => question.id === updated.id ? updated : question);
		adminState.answers = reconcileCentralAnswerUsage(adminState.answers, adminState.questions);
		draft = JSON.parse(JSON.stringify(updated)) as AdminQuestion;
		feedback = t.questionSaved;
		return persist();
	}

	function changeDraftType(type: QuestionType) {
		if (!draft || questionMutationBlocked()) return;
		draft = { ...draft, type, ...(type === 'familiarity' ? { options: undefined } : {}) };
	}

	function addOption() {
		if (!draft || questionMutationBlocked()) return;
		const options = draft.options ?? [];
		draft.options = [...options, { id: `option-${crypto.randomUUID().slice(0, 8)}`, label: 'New option' }];
	}

	function updateOption(index: number, patch: Partial<SurveyOption>) {
		if (!draft?.options || questionMutationBlocked()) return;
		draft.options = draft.options.map((option, optionIndex) => optionIndex === index ? { ...option, ...patch, id: option.id } : option);
	}

	function chooseCentralAnswer(index: number, answerId: string) {
		if (!draft?.options || questionMutationBlocked()) return;
		const option = draft.options[index];
		if (!option) return;
		if (!answerId) {
			draft = { ...draft, options: draft.options.map((item, itemIndex) => itemIndex === index ? { ...item, answerId: undefined } : item) };
			return;
		}
		const matching = adminState.answers.find((answer) => answer.active && answer.text.trim().toLowerCase() === option.label.trim().toLowerCase());
		let answer = answerId === '__create__' ? matching : adminState.answers.find((item) => item.id === answerId);
		if (answerId === '__create__' && !answer) {
			answer = { id: `answer-${crypto.randomUUID().slice(0, 8)}`, text: option.label.trim(), active: true, usedBy: [] };
			adminState.answers = [...adminState.answers, answer];
		}
		if (!answer) return;
		draft = assignCentralAnswer(draft, option.id, answer.id, answer.text) as AdminQuestion;
	}

	function removeOption(index: number) {
		if (!draft?.options || questionMutationBlocked()) return;
		draft.options = draft.options.filter((_, optionIndex) => optionIndex !== index);
	}

	function displayRuleRoots(): AdminQuestion[] {
		return getDisplayRuleRoots(adminState.questions, draft?.id);
	}

	function displayRuleOptions(question: AdminQuestion | undefined): SurveyOption[] {
		if (question?.type === 'familiarity') return familiarityRuleOptions;
		return question?.options ?? [];
	}

	function newDisplayCondition(): ShowWhenCondition {
		const root = displayRuleRoots()[0];
		return { questionId: root?.id ?? '', optionId: displayRuleOptions(root)[0]?.id, operator: 'selected' };
	}

	function ruleFor(effect: RuleEffect): SurveyQuestion['showWhen'] | undefined {
		return effect === 'skip' ? draft?.skipWhen : draft?.showWhen;
	}

	function setRule(effect: RuleEffect, rule: SurveyQuestion['showWhen'] | undefined) {
		if (!draft || questionMutationBlocked()) return;
		if (effect === 'skip') draft.skipWhen = rule;
		else draft.showWhen = rule;
	}

	function setRuleEffect(effect: RuleEffect) {
		ruleEffect = effect;
		if (draft && !ruleFor(effect)) ensureDisplayRule();
	}

	function newDisplayBlock(): ShowWhenBlock {
		return { mode: 'all', conditions: [newDisplayCondition()] };
	}

	function groupedRuleFor(effect: RuleEffect): GroupedShowWhenRule | undefined {
		return normalizeShowWhen(ruleFor(effect));
	}

	function serializeDisplayRule(rule: GroupedShowWhenRule, original: SurveyQuestion['showWhen']): SurveyQuestion['showWhen'] {
		if (original && 'conditions' in original && rule.blocks.length === 1 && rule.blocks[0]?.mode === rule.mode) {
			return { mode: rule.mode, conditions: rule.blocks[0]?.conditions ?? [] } satisfies FlatShowWhenRule;
		}
		return rule;
	}

	function setGroupedRule(effect: RuleEffect, rule: GroupedShowWhenRule | undefined) {
		if (!draft) return;
		setRule(effect, rule ? serializeDisplayRule(rule, ruleFor(effect)) : undefined);
	}

	function ensureDisplayRule(): ShowWhenBlock[] {
		if (!draft) return [];
		const rule = groupedRuleFor(ruleEffect) ?? { mode: 'all' as const, blocks: [newDisplayBlock()] };
		if (!ruleFor(ruleEffect)) setGroupedRule(ruleEffect, rule);
		return rule.blocks;
	}

	function setDisplayRuleMode(mode: 'all' | 'any') {
		const blocks = ensureDisplayRule();
		setGroupedRule(ruleEffect, { mode, blocks });
	}

	function setDisplayCondition(blockIndex: number, conditionIndex: number, patch: Partial<ShowWhenCondition>) {
		const blocks = ensureDisplayRule();
		const block = blocks[blockIndex];
		if (!draft || !block?.conditions[conditionIndex]) return;
		setGroupedRule(ruleEffect, {
			mode: groupedRuleFor(ruleEffect)?.mode ?? 'all',
			blocks: blocks.map((item, currentBlockIndex) => currentBlockIndex === blockIndex
				? { ...item, conditions: item.conditions.map((condition, currentConditionIndex) => currentConditionIndex === conditionIndex ? { ...condition, ...patch } : condition) }
				: item)
		});
	}

	function setDisplayConditionQuestion(blockIndex: number, conditionIndex: number, questionId: string) {
		const root = displayRuleRoots().find((question) => question.id === questionId);
		setDisplayCondition(blockIndex, conditionIndex, { questionId, optionId: displayRuleOptions(root)[0]?.id, operator: 'selected', count: undefined });
	}

	function setDisplayConditionOperator(blockIndex: number, conditionIndex: number, operator: ShowWhenOperator) {
		setDisplayCondition(blockIndex, conditionIndex, operator.startsWith('count-') ? { operator, optionId: undefined } : { operator, count: undefined });
	}

	function setDisplayBlockMode(blockIndex: number, mode: 'all' | 'any') {
		const blocks = ensureDisplayRule();
		setGroupedRule(ruleEffect, {
			mode: groupedRuleFor(ruleEffect)?.mode ?? 'all',
			blocks: blocks.map((block, currentBlockIndex) => currentBlockIndex === blockIndex ? { ...block, mode } : block)
		});
	}

	function addDisplayCondition(blockIndex: number) {
		const blocks = ensureDisplayRule();
		setGroupedRule(ruleEffect, {
			mode: groupedRuleFor(ruleEffect)?.mode ?? 'all',
			blocks: blocks.map((block, currentBlockIndex) => currentBlockIndex === blockIndex
				? { ...block, conditions: [...block.conditions, newDisplayCondition()] }
				: block)
		});
	}

	function removeDisplayCondition(blockIndex: number, conditionIndex: number) {
		const blocks = ensureDisplayRule();
		const block = blocks[blockIndex];
		if (!block) return;
		const conditions = block.conditions.filter((_, currentConditionIndex) => currentConditionIndex !== conditionIndex);
		if (conditions.length > 0) {
			setGroupedRule(ruleEffect, {
				mode: groupedRuleFor(ruleEffect)?.mode ?? 'all',
				blocks: blocks.map((item, currentBlockIndex) => currentBlockIndex === blockIndex ? { ...item, conditions } : item)
			});
		} else if (blocks.length > 1) {
			removeDisplayBlock(blockIndex);
		}
	}

	function addDisplayBlock() {
		const blocks = ensureDisplayRule();
		setGroupedRule(ruleEffect, { mode: groupedRuleFor(ruleEffect)?.mode ?? 'all', blocks: [...blocks, newDisplayBlock()] });
	}

	function removeDisplayBlock(blockIndex: number) {
		const blocks = ensureDisplayRule();
		if (blocks.length <= 1) return;
		setGroupedRule(ruleEffect, { mode: groupedRuleFor(ruleEffect)?.mode ?? 'all', blocks: blocks.filter((_, index) => index !== blockIndex) });
	}

	function clearDisplayRule() {
		setRule(ruleEffect, undefined);
	}

	function duplicateQuestion() {
		if (questionMutationBlocked()) return;
		const source = draft ?? selectedQuestion;
		if (!source) return;
		const cloneSource = source.status === 'retired' ? restoreQuestionCategory(source, categories) : source;
		const clone = cloneQuestionModel(cloneSource, createCloneIdFactory(adminState.questions)) as AdminQuestion;
		const sourceIndex = adminState.questions.findIndex((question) => question.id === source.id);
		adminState.questions = [...adminState.questions.slice(0, sourceIndex + 1), clone, ...adminState.questions.slice(sourceIndex + 1)];
		adminState.answers = reconcileCentralAnswerUsage(adminState.answers, adminState.questions);
		chooseQuestion(clone);
		activeView = 'questions';
		questionMode = 'list';
		persist();
	}

	function move(questionId: string, direction: -1 | 1) {
		const result = moveQuestion(adminState.questions, questionId, direction, questionMutationLocked);
		if (result.error === 'locked') {
			feedback = t.lockedMessage;
			return;
		}
		if (result.error === 'branch-order') {
			feedback = t.branchConflict;
			return;
		}
		adminState.questions = result.questions as AdminQuestion[];
		persist();
	}

	function setQuestionStatus(questionId: string, status: QuestionStatus) {
		if (questionMutationBlocked()) return;
		adminState.questions = adminState.questions.map((question) => {
			if (question.id !== questionId) return question;
			const categorized = status === 'retired'
				? moveQuestionToRetiredCategory(question, categories)
				: question.status === 'retired'
					? restoreQuestionCategory(question, categories)
					: question;
			return { ...categorized, status };
		});
		if (selectedQuestionId === questionId) {
			const updated = adminState.questions.find((question) => question.id === questionId);
			if (updated) draft = JSON.parse(JSON.stringify(updated)) as AdminQuestion;
		}
		persist();
	}

	function selectValidationIssue(issue: QuestionValidationIssue) {
		const question = adminState.questions.find((item) => item.id === issue.questionId);
		if (!question) return;
		activeView = 'questions';
		questionMode = 'list';
		chooseQuestion(question);
	}

	function validateAll() {
		validationIssues = collectQuestionValidationIssues(adminState.questions);
		feedback = validationIssues.length ? t.validationFailed : t.validationPassed;
		return validationIssues.length === 0;
	}

	async function publishSurvey() {
		if (questionMutationBlocked()) return;
		if (draft) {
			const issues = validateQuestion(draft, adminState.questions);
			if (issues.length) {
				validationIssues = collectQuestionValidationIssues(adminState.questions);
				feedback = t.validationFailed;
				return;
			}
			saveQuestionDraft();
		}
		if (!validateAll()) return;
		adminState.questions = adminState.questions.map((question) => question.status === 'retired' ? question : { ...question, status: 'published' });
		adminState.publishedQuestions = adminState.questions
			.filter((question) => question.status !== 'retired')
			.map((question) => ({ ...question }));
		adminState.surveyPublished = true;
		if (draft) draft = { ...draft, status: 'published' };
		const saved = await persist();
		adminPublish(saved ? 'success' : 'failure');
		if (saved) {
			validationIssues = [];
			feedback = t.surveyPublished;
		}
	}

	async function previewSurvey() {
		if (questionMutationBlocked()) return;
		if (!validateAll()) return;
		if (draft) {
			const issues = validateQuestion(draft, adminState.questions);
			if (issues.length) {
				validationIssues = collectQuestionValidationIssues(adminState.questions);
				feedback = t.validationFailed;
				return;
			}
		}
		await saveDraftBeforePreview(
			draft ? () => saveQuestionDraft() : persist,
			() => window.location.assign('/survey?preview=1')
		);
	}

	async function copyInviteUrl(url: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(url);
			feedback = t.inviteCopied;
		} catch {
			feedback = t.inviteCopyFailure;
		}
	}

	async function generatePreviewInvites(): Promise<void> {
		if (questionMutationBlocked()) return;
		if (!validateAll()) return;
		if (draft) {
			const issues = validateQuestion(draft, adminState.questions);
			if (issues.length) {
				validationIssues = collectQuestionValidationIssues(adminState.questions);
				feedback = t.validationFailed;
				return;
			}
		}

		const emails = [...new Set(inviteEmails.split(/[\n,]/).map((email) => email.trim().toLowerCase()).filter(Boolean))];
		if (emails.length === 0) {
			feedback = t.inviteEmailsRequired;
			return;
		}
		if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
			feedback = t.inviteEmailsInvalid;
			return;
		}

		const saved = await saveDraftBeforePreview(draft ? () => saveQuestionDraft() : persist, () => {});
		if (!saved) return;
		try {
			const response = await fetch('/api/admin/survey/invites', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ emails, expiry: inviteExpiry })
			});
			let body: { invites?: unknown; error?: unknown } = {};
			try {
				body = await response.json() as { invites?: unknown; error?: unknown };
			} catch {
				// Keep the generic delivery error for non-JSON responses.
			}
			if (!response.ok) {
				feedback = typeof body.error === 'string' && body.error.trim() ? body.error : t.inviteDeliveryFailure;
				return;
			}
			generatedInvites = Array.isArray(body.invites) ? body.invites as SurveyPreviewInviteResult[] : [];
			feedback = t.inviteGeneratedSummary.replace('{count}', String(generatedInvites.length));
		} catch {
			feedback = t.inviteDeliveryFailure;
		}
	}

	function saveLaunchDate() {
		if (questionMutationBlocked()) return;
		persist();
	}

	function exportQuestionsCsv() {
		const rows = questionsToExportRows(adminState.questions, categories);
		const csv = Papa.unparse(rows, { columns: questionCsvColumns as string[] });
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'question-configuration.csv';
		link.click();
		URL.revokeObjectURL(url);
	}

	async function importCsv(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || questionMutationBlocked()) return;
		questionMutationPending = true;
		const createdCategories: AdminCategory[] = [];
		try {
			const saved = await persist.enqueue(async (save) => {
				const csvText = await file.text();
				if (adminState.locked || categoryMutationPending) throw mutationLockError();
				const parsed = Papa.parse<ImportRow>(csvText, { header: true, skipEmptyLines: 'greedy', transformHeader: (header) => header.trim().toLowerCase() });
				const issues: string[] = parsed.errors.map((error) => `row ${(error.row ?? 0) + 1}: ${error.message}`);
					const existingById = new SvelteMap(adminState.questions.map((question) => [question.id, question]));
				const staged: AdminQuestion[] = [];
					const seenIds = new SvelteSet<string>();
				const lastPage = Math.max(-1, ...adminState.questions.map((question) => question.page ?? -1)) + 1;
				for (const [index, row] of parsed.data.entries()) {
					const id = row.id?.trim() ?? '';
					const type = row.type?.trim() as QuestionType;
					const rawMax = row.max?.trim();
					const max = type === 'multi' && rawMax ? Number(rawMax) : undefined;
						if (!id) { issues.push(`row ${index + 2}: missing id`); continue; }
						if (seenIds.has(id)) { issues.push(`row ${index + 2}: duplicate id ${id}`); continue; }
						seenIds.add(id);
					if (!questionTypes.includes(type)) issues.push(`row ${index + 2}: ${t.unsupportedType} ${row.type ?? ''}`);
						const existing = existingById.get(id);
						const existingOptions = existing?.options ?? [];
						const rawLabels = (row.options ?? '').split('|').map((label) => label.trim()).filter(Boolean);
						const options = type === 'familiarity' ? [] : rawLabels.map((label, optionIndex) => {
							const match = existingOptions.find((option) => option.label === label);
							return match ? { ...match } : { id: `import-${id}-${optionIndex + 1}`, label };
						});
					const question: AdminQuestion = {
							...(existing ?? {}),
						id,
							category: row.category?.trim() || existing?.category || 'Imported',
						type: questionTypes.includes(type) ? type : 'shortText',
						prompt: row.prompt?.trim() ?? '',
						required: row.required?.trim().toLowerCase() === 'true',
						...(type === 'familiarity' ? {} : { options }),
						...(max === undefined ? {} : { max }),
							page: existing?.page ?? lastPage,
							status: existing?.status ?? 'draft'
					};
					issues.push(...validateQuestion(question).map((issue) => `row ${index + 2}: ${issue}`));
					staged.push(question);
				}
					const pipedIssues = validateImportedPipedPrompts(staged, adminState.questions.filter((question) => !seenIds.has(question.id)));
				for (const [index, rowIssues] of pipedIssues.entries()) {
					issues.push(...rowIssues.map((issue) => `row ${index + 2}: ${issue}`));
				}
				if (issues.length || staged.length === 0) {
					return { saved: false as const, invalid: true as const, message: `${t.importFailure} ${issues.join(' · ') || t.importRows + ': 0'}` };
				}
				const managedStaged = await assignManagedCategories(staged, createdCategories);
				if (adminState.locked || categoryMutationPending) throw mutationLockError();
					const beforeQuestions = adminState.questions;
					let addedCount = 0;
					let updatedCount = 0;
					const merged = beforeQuestions.map((question) => {
						const replacement = managedStaged.find((item) => item.id === question.id);
						if (replacement) { updatedCount++; return replacement; }
						return question;
					});
					const added = managedStaged.filter((question) => !existingById.has(question.id));
					addedCount = added.length;
					adminState.questions = [...merged, ...added];
				if (!(await save())) {
						adminState.questions = beforeQuestions;
						return { saved: false as const, invalid: false as const, addedCount, updatedCount };
				}
					return { saved: true as const, addedCount, updatedCount };
			});
			if (!saved.saved) {
				if (saved.invalid) {
					importReport = saved.message;
					return;
				}
				const message = feedback || t.saveFailure;
				await rollbackManagedCategories(createdCategories);
				feedback = message;
				importReport = `${t.importFailure} ${message}`;
				return;
			}
			const parts = [];
			if (saved.addedCount) parts.push(`${t.importRows}: ${saved.addedCount}`);
			if (saved.updatedCount) parts.push(`${t.importUpdated}: ${saved.updatedCount}`);
			importReport = `${t.importSuccess} ${parts.join(' · ')}`;
		} catch (cause) {
			const message = cause instanceof Error ? cause.message : t.categorySaveFailure;
			await rollbackManagedCategories(createdCategories);
			feedback = message;
			importReport = `${t.importFailure} ${message}`;
		} finally {
			questionMutationPending = false;
		}
	}

	function toggleLock() {
		// Only pending operations block this; the lock itself must stay reversible.
		if (mutationInFlight) return;
		adminState.locked = !adminState.locked;
		persist();
		if (adminState.locked) draft = null;
	}

	function updateUserRole(userId: string, role: 'participant' | 'admin') {
		if (questionMutationBlocked()) return;
		adminState.users = adminState.users.map((user) => user.id === userId ? { ...user, role } : user);
		persist();
	}

	function toggleUser(userId: string) {
		if (questionMutationBlocked()) return;
		adminState.users = adminState.users.map((user) => user.id === userId ? { ...user, active: !user.active } : user);
		persist();
	}

	function updateCentralAnswer(answerId: string, text: string) {
		if (questionMutationBlocked()) return;
		adminState.answers = adminState.answers.map((answer) => answer.id === answerId ? { ...answer, text } : answer);
		function updateLabels(options?: SurveyOption[]): SurveyOption[] | undefined {
			return options?.map((option) => ({
				...option,
				label: option.answerId === answerId ? text : option.label,
				subOptions: updateLabels(option.subOptions)
			}));
		}
		adminState.questions = adminState.questions.map((question) => ({ ...question, options: updateLabels(question.options) }));
		if (draft) draft = { ...draft, options: updateLabels(draft.options) };
		persist();
	}

	function toggleCentralAnswer(answerId: string) {
		if (questionMutationBlocked()) return;
		adminState.answers = adminState.answers.map((answer) => answer.id === answerId ? { ...answer, active: !answer.active } : answer);
		persist();
	}

	function addCentralAnswer() {
		if (questionMutationBlocked()) return;
		const text = newAnswerText.trim();
		if (!text) return;
		adminState.answers = [...adminState.answers, { id: `answer-${crypto.randomUUID().slice(0, 8)}`, text, active: true, usedBy: [] }];
		newAnswerText = '';
		persist();
	}

	function answerUsage(answerId: string): string {
		const record = adminState.answers.find((answer) => answer.id === answerId);
		if (!record?.usedBy.length) return '—';
		return record.usedBy.map((id) => adminState.questions.find((question) => question.id === id)?.prompt ?? id).join(', ');
	}

</script>

<svelte:head>
	<title>{t.pageTitle} — {t.productName}</title>
	<meta name="description" content="Administration for question configuration, users, reusable answers, and survey results." />
</svelte:head>


{#snippet publicationBanner()}
	<div class={['publication-banner', { clean: adminState.surveyPublished && publication.pending === 0 }]} role="status">
		{#if !adminState.surveyPublished}
			<span>{t.publicationBannerDraft}</span>
		{:else if publication.pending === 0}
			<span>{t.publicationBannerClean}</span>
		{:else}
			<span>{t.publicationBannerPending.replace('{count}', String(publication.pending)).replace('{noun}', pendingNoun(publication.pending))}</span>
			<button class="text-action" type="button" onclick={() => { navigate('questions'); publicationFilter = 'pending'; }}>{t.publicationFilterPending} →</button>
		{/if}
	</div>
{/snippet}

<div class="admin-workspace">
	<aside class="admin-sidebar" aria-label={t.workspaceLabel}>
		<a class="admin-brand" href="/">
			<img class="brand-logo" src={mainLogo} alt="State of Software Architecture" />
		</a>
		<p class="sidebar-label">{t.workspaceLabel}</p>
		<nav class="admin-nav" aria-label="Admin navigation">
			{#each navItems as item (item.id)}
				<button class={{ active: activeView === item.id }} type="button" aria-current={activeView === item.id ? 'page' : undefined} onclick={() => navigate(item.id)}>
					{#if item.id === 'overview'}<LayoutDashboard size={17} aria-hidden="true" />
					{:else if item.id === 'users'}<Users size={17} aria-hidden="true" />
				{:else if item.id === 'questions'}<ListChecks size={17} aria-hidden="true" />
				{:else if item.id === 'categories'}<Archive size={17} aria-hidden="true" />
				{:else if item.id === 'answers'}<BookOpenCheck size={17} aria-hidden="true" />
				{:else}<ChartColumn size={17} aria-hidden="true" />{/if}
					<span>{item.label}</span>
				</button>
			{/each}
			<a class="team-nav-link" href="/admin/team"><UsersRound size={17} aria-hidden="true" /><span>Team members</span></a>
		</nav>
		<div class="sidebar-bottom">
			<div class="admin-identity"><span class="identity-mark"><ShieldCheck size={16} aria-hidden="true" /></span><span>			<strong>{data.user?.name ?? t.administratorFallback}</strong><small>{data.user?.email ?? ''}</small></span></div>
			<a class="return-link" href="/">← Public website</a>
		</div>
	</aside>

	<div class="admin-main">
		<header class="admin-topbar">
			<div class="breadcrumb"><span>{t.workspaceLabel}</span><span aria-hidden="true">/</span><strong>{sectionTitle}</strong></div>
			<div class="topbar-actions">
				<span class="save-state" aria-live="polite">{#if savingToDatabase}<span class="saving-indicator"><BusyIcon busy={true} icon={Check} size={12} />{t.savingToDatabase}</span>{:else}{localChanges ? t.savedToDatabase : t.databaseConnected}{/if}</span>
				<button class={['lock-toggle', { locked: adminState.locked }]} 				type="button" disabled={mutationInFlight || busy.isBusy('lock')} aria-busy={busy.isBusy('lock')} aria-pressed={adminState.locked} onclick={() => withBusy('lock', toggleLock)} title={adminState.locked ? t.locked : t.unlocked}>
									{#if busy.isBusy('lock')}<BusyIcon busy={true} icon={LockKeyhole} />{:else if adminState.locked}<LockKeyhole size={15} aria-hidden="true" />{:else}<LockKeyholeOpen size={15} aria-hidden="true" />{/if}
					<span>{adminState.locked ? t.locked : t.unlocked}</span>
				</button>
			</div>
		</header>

		<section class="admin-content">
			<div class="page-heading">
				<div><p class="eyebrow">{t.workspaceLabel}</p><h1>{sectionTitle}</h1><p>{sectionDescription}</p></div>
				{#if activeView === 'questions'}<div class="page-heading-actions"><button class="action-button secondary-action" type="button" disabled={questionMutationLocked || busy.isBusy('samples')} aria-busy={busy.isBusy('samples')} onclick={() => withBusy('samples', addSampleQuestions)}><BusyIcon busy={busy.isBusy('samples')} icon={Sparkles} size={16} />{busy.isBusy('samples') ? t.working : t.addSampleQuestions}</button><button class="action-button primary-action" type="button" disabled={questionMutationLocked || busy.isBusy('create-question')} aria-busy={busy.isBusy('create-question')} onclick={() => withBusy('create-question', createQuestion)}><BusyIcon busy={busy.isBusy('create-question')} icon={Plus} size={16} />{busy.isBusy('create-question') ? t.saving : t.newQuestion}</button></div>{/if}
			</div>

			{#if adminState.locked}
				<div class="lock-banner" role="status"><LockKeyhole size={16} aria-hidden="true" /><span>{t.lockWarning}</span></div>
			{/if}
			{#if feedback}<div class="feedback-banner" role="status"><Check size={16} aria-hidden="true" /><span>{feedback}</span></div>{/if}
			{#if validationIssues.length}
				<section class="validation-panel" role="alert" aria-labelledby="validation-panel-title">
					<div class="validation-panel-heading">
						<div><p class="eyebrow">{t.validationErrors}</p><h2 id="validation-panel-title">{t.validationFailed}</h2></div>
						<span class="validation-count">{validationIssues.length}</span>
					</div>
					<p class="validation-panel-intro">{t.validationIssueHint}</p>
					<div class="validation-issue-list">
						{#each validationIssues as issue (`${issue.questionId}-${issue.code}`)}
							<button class="validation-issue-card" type="button" onclick={() => selectValidationIssue(issue)}>
								<div class="validation-issue-topline"><strong>{issue.questionPrompt || issue.questionId}</strong><span>{issue.questionCategory}</span></div>
								<div class="validation-issue-meta"><code>{issue.questionId}</code><span>{issue.code}</span></div>
								<p>{issue.message}</p>
								<span class="validation-issue-action">{t.validationIssueAction} →</span>
							</button>
						{/each}
					</div>
				</section>
			{/if}

			{#if activeView === 'overview'}
				<section class="metric-grid" aria-label={t.overviewTitle}>
					<article class="metric-panel"><span class="metric-icon"><ChartColumn size={18} aria-hidden="true" /></span><p>{t.responsesMetric}</p><strong>0</strong><small>{t.noResponseData}</small></article>
					<article class="metric-panel"><span class="metric-icon"><ListChecks size={18} aria-hidden="true" /></span><p>{t.questionMetric}</p><strong>{activeQuestions.length}</strong><small>{adminState.surveyPublished ? `${publication.pending} ${t.publicationNoun.toLowerCase()}` : `${publication.counts.draft} ${t.publicationDraft.toLowerCase()}`}</small></article>
					<article class="metric-panel"><span class="metric-icon"><Users size={18} aria-hidden="true" /></span><p>{t.accountMetric}</p><strong>{adminState.users.length}</strong><small>{t.demoAccounts}</small></article>
					<article class="metric-panel"><span class="metric-icon"><LockKeyholeOpen size={18} aria-hidden="true" /></span><p>{t.answerLock}</p><strong class="metric-word">{adminState.locked ? t.locked : t.unlocked}</strong><small>{t.collectionState}</small></article>
				</section>
				<section class="panel survey-publication-panel" aria-labelledby="survey-publication-title">
					<div class="panel-heading"><div><p class="eyebrow">{t.surveyLifecycle}</p><h2 id="survey-publication-title">{t.surveyPublicationTitle}</h2></div>					<span class={['status-pill', { warning: !adminState.surveyPublished || adminState.surveyClosed || publication.pending > 0 }]}><i></i>{adminState.surveyPublished ? (adminState.surveyClosed ? `${t.surveyPublished} · ${t.surveyClosed}` : publication.pending ? `${t.surveyPublished} · ${publication.pending} ${t.publicationNoun.toLowerCase()}` : t.surveyPublished) : t.surveyUnpublished}</span></div>
					<p>{t.surveyPublicationDescription}</p>
										{@render publicationBanner()}
					<div class="survey-publication-controls">
						<label for="expected-launch-date">{t.expectedLaunchDate}</label>
						<input id="expected-launch-date" type="date" bind:value={adminState.expectedLaunchDate} disabled={questionMutationLocked || busy.isBusy('launch-date')} aria-busy={busy.isBusy('launch-date')} onchange={() => withBusy('launch-date', saveLaunchDate)} />
												<div class="survey-publication-actions"><button class="action-button secondary-action" type="button" disabled={questionMutationLocked || busy.isBusy('preview')} aria-busy={busy.isBusy('preview')} onclick={() => withBusy('preview', previewSurvey)}><BusyIcon busy={busy.isBusy('preview')} icon={Eye} />{busy.isBusy('preview') ? t.working : t.previewSurvey}</button><button class="action-button primary-action" type="button" disabled={questionMutationLocked || busy.isBusy('publish-survey') || (adminState.surveyPublished && publication.pending === 0)} aria-busy={busy.isBusy('publish-survey')} onclick={() => withBusy('publish-survey', publishSurvey)}><BusyIcon busy={busy.isBusy('publish-survey')} icon={ShieldCheck} />{busy.isBusy('publish-survey') ? t.publishing : publishButtonLabel()}</button>{#if adminState.surveyPublished}<button class="action-button secondary-action" type="button" disabled={busy.isBusy('survey-status')} aria-busy={busy.isBusy('survey-status')} onclick={() => withBusy('survey-status', () => setSurveyClosed(!adminState.surveyClosed))}><BusyIcon busy={busy.isBusy('survey-status')} icon={adminState.surveyClosed ? LockKeyholeOpen : LockKeyhole} />{busy.isBusy('survey-status') ? t.working : adminState.surveyClosed ? t.reopenSurvey : t.closeSurvey}</button>{/if}</div>
						<div class="survey-preview-invites">
							<label for="invite-emails">{t.inviteEmailsLabel}</label>
							<p id="invite-emails-help">{t.inviteEmailsDescription}</p>
							<textarea id="invite-emails" rows="4" aria-describedby="invite-emails-help" bind:value={inviteEmails}></textarea>
							<label for="invite-expiry">{t.inviteExpiryLabel}</label>
							<select id="invite-expiry" bind:value={inviteExpiry}>
								<option value="1h">1h</option>
								<option value="4h">4h</option>
								<option value="1d">1d</option>
								<option value="3d">3d</option>
								<option value="7d">7d</option>
							</select>
							<button class="action-button secondary-action" type="button" disabled={questionMutationLocked || busy.isBusy('preview-invites')} aria-busy={busy.isBusy('preview-invites')} onclick={() => withBusy('preview-invites', generatePreviewInvites)}><BusyIcon busy={busy.isBusy('preview-invites')} icon={Eye} />{busy.isBusy('preview-invites') ? t.inviteGenerating : t.inviteGenerate}</button>
							{#if generatedInvites.length > 0}
								<div class="invite-results" aria-labelledby="invite-results-title">
									<h3 id="invite-results-title">{t.inviteResultsTitle}</h3>
									{#each generatedInvites as invite (invite.email)}
										<article class="invite-result">
											<strong>{invite.email}</strong>
											<code>{invite.url}</code>
											<time datetime={invite.expiresAt}>{t.inviteExpiresAt}: {invite.expiresAt}</time>
											<span class={{ 'invite-status-sent': invite.delivery === 'sent', 'invite-status-failed': invite.delivery === 'failed', 'invite-status-unavailable': invite.delivery === 'unavailable' }}>
												{invite.delivery === 'sent' ? t.inviteStatusSent : invite.delivery === 'failed' ? t.inviteStatusFailed : t.inviteStatusUnavailable}
											</span>
											{#if invite.error}<small>{invite.error}</small>{/if}
											<button class="quiet-button" type="button" onclick={() => copyInviteUrl(invite.url)}>{t.inviteCopy}</button>
										</article>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				</section>
				<div class="overview-columns">
					<section class="panel connection-panel"><div class="panel-heading"><div><p class="eyebrow">Infrastructure</p><h2>{t.connectionTitle}</h2></div><span class="status-pill"><i></i>{t.connectionStatus}</span></div><p>{t.connectionDetails}</p><div class="connection-items"><span><i></i>OAuth2 provider</span><span><i></i>MongoDB repository</span></div></section>
					<section class="panel quick-panel"><div class="panel-heading"><div><p class="eyebrow">Shortcuts</p><h2>{t.quickActions}</h2></div></div><button type="button" onclick={() => navigate('questions')}><ListChecks size={16} aria-hidden="true" />{t.openQuestions}<span>→</span></button><button type="button" onclick={() => navigate('users')}><Users size={16} aria-hidden="true" />{t.openUsers}<span>→</span></button><button type="button" onclick={() => navigate('results')}><ChartColumn size={16} aria-hidden="true" />{t.openResults}<span>→</span></button></section>
				</div>
				<section class="panel activity-panel"><div class="panel-heading"><div><p class="eyebrow">Audit preview</p><h2>{t.activityTitle}</h2></div></div><div class="empty-state compact-empty"><span class="empty-mark">—</span><p>{t.noActivity}</p></div></section>

			{:else if activeView === 'users'}
				<section class="panel data-panel">
					<div class="table-toolbar"><div class="search-field"><Search size={16} aria-hidden="true" /><label class="sr-only" for="user-search">{t.searchUsers}</label><input id="user-search" type="search" placeholder={t.searchUsers} bind:value={userSearch} /></div><span class="record-count">{filteredUsers.length} / {adminState.users.length}</span></div>
					<p class="table-note"><ShieldCheck size={15} aria-hidden="true" />{t.demoAccounts}</p>
					<div class="table-scroll"><table><thead><tr><th>{t.userName}</th><th>{t.userRole}</th><th>{t.userState}</th><th>Account ID</th></tr></thead><tbody>
						{#each filteredUsers as user (user.id)}
							<tr><td><div class="user-cell"><span class="avatar">{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div></td><td><label class="sr-only" for={`role-${user.id}`}>{t.userRole}: {user.name}</label><select class="table-select" id={`role-${user.id}`} value={user.role} disabled={questionMutationLocked || busy.isBusy(`user-${user.id}`)} aria-busy={busy.isBusy(`user-${user.id}`)} onchange={(event) => withBusy(`user-${user.id}`, () => updateUserRole(user.id, event.currentTarget.value as 'participant' | 'admin'))}><option value="participant">{t.roleParticipant}</option><option value="admin">{t.roleAdmin}</option></select></td><td><button class={['access-toggle', { 'disabled-state': !user.active }]} type="button" disabled={questionMutationLocked || busy.isBusy(`user-${user.id}`)} aria-busy={busy.isBusy(`user-${user.id}`)} aria-pressed={user.active} onclick={() => withBusy(`user-${user.id}`, () => toggleUser(user.id))}>{#if busy.isBusy(`user-${user.id}`)}<BusyIcon busy={true} icon={Check} size={12} />{:else}<i></i>{/if}{user.active ? t.userStatusActive : t.userStatusDisabled}</button></td><td><code>{user.id}</code></td></tr>
						{:else}<tr><td colspan="4"><div class="empty-state"><p>{t.usersSearchEmpty}</p></div></td></tr>{/each}
					</tbody></table></div>
				</section>

			{:else if activeView === 'categories'}
				<section class="panel data-panel">
					<form class="category-create" onsubmit={(event) => { event.preventDefault(); createCategory(); }}>
						<label class="sr-only" for="new-category">{t.categoryName}</label>
						<input id="new-category" bind:value={newCategoryName} placeholder={t.categoryNamePlaceholder} disabled={adminState.locked || questionMutationPending || Boolean(categoryBusy)} />
						<button class="action-button primary-action" type="submit" disabled={adminState.locked || questionMutationPending || Boolean(categoryBusy)} aria-busy={categoryBusy === 'create'}><BusyIcon busy={categoryBusy === 'create'} icon={Plus} />{categoryBusy === 'create' ? t.saving : t.createCategory}</button>
					</form>
					<div class="table-scroll">
						<table class="category-table">
							<thead><tr><th>{t.categoryName}</th><th>{t.categoryOrder}</th><th>{t.categoryQuestionCount}</th><th>{t.categorySkippable}</th><th></th></tr></thead>
							<tbody>
								{#each categoryRows as category, index (category.id)}
									<tr class={{ 'reserved-category-row': categoryIsProtected(category) }}>
										<td>
											{#if categoryIsProtected(category)}
												<div class="category-reserved-cell">
													<strong>{category.name}</strong>
													<span class="category-reserved-badge">{t.categoryReserved}</span>
													<small>{t.categoryHiddenFromParticipants} · {categoryReservedHint(category)}</small>
												</div>
											{:else}
												<div class="category-edit-fields">
													<label class="sr-only" for={`category-name-${category.id}`}>{t.categoryName}: {category.name}</label><input class="category-inline-input" id={`category-name-${category.id}`} value={categoryEditName(category)} onchange={(event) => categoryNameEdits[category.id] = event.currentTarget.value} disabled={adminState.locked || categoryBusy === `rename-${category.id}`} />
													<label class="category-skip-label-field" for={`category-skip-label-${category.id}`}><span>{t.categorySkipButtonText}: {category.name}</span><input class="category-inline-input" id={`category-skip-label-${category.id}`} value={categorySkipButtonText(category)} placeholder={t.categorySkipButtonTextPlaceholder} maxlength="80" onchange={(event) => { categorySkipButtonEdits[category.id] = event.currentTarget.value; void saveCategorySkipButtonText(category, event.currentTarget.value); }} disabled={adminState.locked || questionMutationPending || Boolean(categoryBusy)} aria-busy={categoryBusy === `skip-label-${category.id}`} /><small>{t.categorySkipButtonTextHelp}</small></label>
												</div>
											{/if}
										</td>
										<td>{category.displayPosition + 1}</td>
										<td>{category.questionCount ?? 0}</td>
										<td><span class="checkbox-cell"><input type="checkbox" aria-label={category.name} checked={Boolean(category.skippable)} disabled={adminState.locked || questionMutationPending || Boolean(categoryBusy) || categoryIsProtected(category)} aria-busy={categoryBusy === `skippable-${category.id}`} onchange={(event) => toggleCategorySkippable(category, event.currentTarget.checked)} />{#if categoryBusy === `skippable-${category.id}`}<BusyIcon busy={true} icon={Check} size={13} />{/if}</span></td>
										<td>
											<div class="category-row-actions" role="toolbar" aria-label={`${category.name} category actions`}>
												<button class="text-action" type="button" disabled={adminState.locked || questionMutationPending || !canMoveCategory(category.id, -1) || Boolean(categoryBusy)} aria-busy={categoryBusy === `move-${category.id}`} onclick={() => moveCategory(category.id, -1)}><BusyIcon busy={categoryBusy === `move-${category.id}`} icon={ArrowUp} size={14} />{t.moveUp}</button>
												<button class="text-action" type="button" disabled={adminState.locked || questionMutationPending || !canMoveCategory(category.id, 1) || Boolean(categoryBusy)} aria-busy={categoryBusy === `move-${category.id}`} onclick={() => moveCategory(category.id, 1)}><BusyIcon busy={categoryBusy === `move-${category.id}`} icon={ArrowDown} size={14} />{t.moveDown}</button>
												<button class="text-action" type="button" disabled={adminState.locked || questionMutationPending || categoryIsProtected(category) || Boolean(categoryBusy)} aria-busy={categoryBusy === `rename-${category.id}`} onclick={() => renameCategory(category)}><BusyIcon busy={categoryBusy === `rename-${category.id}`} icon={Check} size={14} />{categoryBusy === `rename-${category.id}` ? t.saving : t.renameCategory}</button>
																								<button class="text-action danger-action" type="button" disabled={adminState.locked || Boolean(categoryBusy) || categoryIsProtected(category)} aria-busy={categoryBusy === `delete-${category.id}`} title={categoryIsProtected(category) ? t.categoryProtected : categoryUsageMessage(category)} onclick={() => deleteCategory(category)}><BusyIcon busy={categoryBusy === `delete-${category.id}`} icon={X} size={14} />{categoryBusy === `delete-${category.id}` ? t.removing : t.deleteCategory}</button>
											</div>
										</td>
									</tr>
								{:else}
									<tr><td colspan="5"><div class="empty-state"><p>{t.categoryEmpty}</p></div></td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>

			{:else if activeView === 'questions'}
				{#if adminState.locked}<div class="lock-banner" role="status"><LockKeyhole size={16} aria-hidden="true" /><span>{t.lockedMessage}</span></div>{/if}
								{@render publicationBanner()}
				<div class="question-toolbar">
					<div class="segmented" aria-label="Question view"><button class={{ active: questionMode === 'list' }} type="button" aria-pressed={questionMode === 'list'} onclick={() => questionMode = 'list'}><ListChecks size={15} aria-hidden="true" />{t.questionList}</button><button class={{ active: questionMode === 'flow' }} type="button" aria-pressed={questionMode === 'flow'} onclick={() => questionMode = 'flow'}><GitBranch size={15} aria-hidden="true" />{t.questionFlow}</button></div>
					<div class="question-toolbar-actions"><div class="search-field"><Search size={16} aria-hidden="true" /><label class="sr-only" for="question-search">{t.searchQuestions}</label><input id="question-search" type="search" placeholder={t.searchQuestions} bind:value={questionSearch} /></div>{#if adminState.surveyPublished}<label class="filter-field" for="question-publication">{t.publicationFilterAll}<select id="question-publication" value={publicationFilter} onchange={(event) => publicationFilter = event.currentTarget.value as '' | 'pending'}><option value="">{t.publicationFilterAll}</option><option value="pending">{t.publicationFilterPending}</option></select></label>{/if}<label class="filter-field" for="question-category">{t.questionCategory}<select id="question-category" value={questionCategory} onchange={(event) => questionCategory = event.currentTarget.value}><option value="">{t.allCategories}</option>{#each questionCategories as category (category.id)}<option value={category.id}>{category.name}</option>{/each}</select></label><button class="action-button secondary-action" type="button" onclick={exportQuestionsCsv} disabled={adminState.questions.length === 0}><Download size={15} aria-hidden="true" />{t.exportQuestionsCsv}</button><label class="action-button secondary-action import-button" aria-busy={busy.isBusy('import')}><BusyIcon busy={busy.isBusy('import')} icon={Upload} />{busy.isBusy('import') ? t.importing : t.importCsv}<input class="sr-only" type="file" accept=".csv,text/csv" onchange={(event) => withBusy('import', () => importCsv(event))} disabled={questionMutationLocked} /></label><button class="action-button secondary-action" type="button" disabled={questionMutationLocked || busy.isBusy('preview')} aria-busy={busy.isBusy('preview')} onclick={() => withBusy('preview', previewSurvey)}><BusyIcon busy={busy.isBusy('preview')} icon={Eye} />{busy.isBusy('preview') ? t.working : t.previewSurvey}</button><button class="action-button primary-action small-screen-create" type="button" disabled={questionMutationLocked || busy.isBusy('create-question')} aria-busy={busy.isBusy('create-question')} onclick={() => withBusy('create-question', createQuestion)}><BusyIcon busy={busy.isBusy('create-question')} icon={Plus} size={16} />{busy.isBusy('create-question') ? t.saving : t.newQuestion}</button></div>
				</div>
				<p class="import-help">{t.importHelp}</p>
				{#if importReport}<div class={['import-report', { 'import-error': importReport.startsWith(t.importFailure) }]} role="status"><span>{importReport}</span><button type="button" aria-label="Dismiss import report" onclick={() => importReport = ''}><X size={15} aria-hidden="true" /></button></div>{/if}
				{#if questionMode === 'list'}
					<div class="question-admin-layout">
						<section class="question-list-panel" aria-label={t.questionList}>
							<div class="list-heading"><span>Order / item</span><span>{t.questionCategory}</span><span>Type</span><span>Status</span><span class="sr-only">Actions</span></div>
							{#each filteredQuestions as question (question.id)}
								<div class={['question-admin-row', { chosen: selectedQuestionId === question.id, 'retired-row': question.status === 'retired' }]}>
									<button class="question-row-main" type="button" aria-current={selectedQuestionId === question.id ? 'true' : undefined} onclick={() => chooseQuestion(question)}><span class="question-order">{String(adminState.questions.findIndex((item) => item.id === question.id) + 1).padStart(2, '0')}</span><span class="question-row-text"><strong>{question.prompt || 'Untitled question'}</strong><small>{question.id}{question.required ? ` · ${t.required}` : ''}</small></span></button>
									<span class="category-cell">{questionCategoryName(question, categories)}</span><span class="type-cell">{typeLabel(question.type)}</span>									<span class={`question-status publication-${publicationOf(question).state}`} title={publicationHint(question)}>{publicationLabel(question)}</span>
									<div class="row-actions"><button type="button" title={t.moveUp} aria-label={`${t.moveUp}: ${question.prompt || question.id}`} disabled={questionMutationLocked || busy.isBusy(`move-${question.id}`) || adminState.questions[0]?.id === question.id} aria-busy={busy.isBusy(`move-${question.id}`)} onclick={() => withBusy(`move-${question.id}`, () => move(question.id, -1))}><BusyIcon busy={busy.isBusy(`move-${question.id}`)} icon={ArrowUp} /></button><button type="button" title={t.moveDown} aria-label={`${t.moveDown}: ${question.prompt || question.id}`} disabled={questionMutationLocked || busy.isBusy(`move-${question.id}`) || adminState.questions.at(-1)?.id === question.id} aria-busy={busy.isBusy(`move-${question.id}`)} onclick={() => withBusy(`move-${question.id}`, () => move(question.id, 1))}><BusyIcon busy={busy.isBusy(`move-${question.id}`)} icon={ArrowDown} /></button></div>
								</div>
							{:else}<div class="empty-state"><p>{t.noQuestions}</p></div>{/each}
						</section>
						{#if draft}
							<aside class="question-editor" aria-label={t.editQuestion}>
								<div class="editor-heading"><div><p class="eyebrow">{t.editQuestion}</p><h2>{draft.id}</h2>{#if selectedQuestion}<span class={`question-status publication-${publicationOf(selectedQuestion).state}`} title={publicationHint(selectedQuestion)}>{publicationLabel(selectedQuestion)}</span>{/if}</div><div class="editor-heading-actions"><button class="icon-button" type="button" title={t.duplicateQuestion} aria-label={t.duplicateQuestion} disabled={questionMutationLocked || busy.isBusy('duplicate')} aria-busy={busy.isBusy('duplicate')} onclick={() => withBusy('duplicate', duplicateQuestion)}><BusyIcon busy={busy.isBusy('duplicate')} icon={Copy} size={17} /></button><button class="icon-button" type="button" title={t.closeEditor} aria-label={t.closeEditor} onclick={() => { draft = null; selectedQuestionId = ''; }}><X size={17} aria-hidden="true" /></button></div></div>
								{#if questionMutationLocked}<p class="editor-lock"><LockKeyhole size={14} aria-hidden="true" />{t.lockedMessage}</p>{/if}
								<label for="draft-prompt">{t.questionText}</label><textarea id="draft-prompt" rows="3" bind:value={draft.prompt} disabled={questionMutationLocked}></textarea>
								<div class="editor-two-col"><div><label for="draft-category">{t.questionCategory}</label>{#if draft.status === 'retired'}<div class="category-reserved-question"><strong>{questionCategoryName(draft, categories)}</strong><span class="category-reserved-badge">{t.categoryReserved}</span></div>{:else}<select id="draft-category" value={draft.categoryId ?? ''} disabled={questionMutationLocked} onchange={(event) => changeDraftCategory(event.currentTarget.value)}>{#each editableQuestionCategories as category (category.id)}<option value={category.id}>{category.name}</option>{/each}</select>{/if}</div><div><label for="draft-type">{t.questionType}</label><select id="draft-type" value={draft.type} disabled={questionMutationLocked} onchange={(event) => changeDraftType(event.currentTarget.value as QuestionType)}>{#each questionTypes as type (type)}<option value={type}>{typeLabel(type)}</option>{/each}</select></div></div>
								<label for="draft-description">{t.questionDescription}</label><textarea id="draft-description" rows="2" bind:value={draft.description} disabled={questionMutationLocked}></textarea>
								<label class="check-setting"><input type="checkbox" bind:checked={draft.required} disabled={questionMutationLocked} /><span>{t.questionRequired}</span></label>
								{#if ['single', 'multi', 'dropdown'].includes(draft.type)}
									<div class="editor-label-row"><span class="field-label">{t.questionOptions}</span><button class="text-action" type="button" disabled={questionMutationLocked} onclick={addOption}><Plus size={14} aria-hidden="true" />{t.addOption}</button></div>
									<p class="editor-help">{t.questionOptionsHelp}</p>
									{#each draft.options ?? [] as option, index (option.id)}
										<div class="option-editor-row">
											<input aria-label={`${t.questionOptions} ${index + 1}`} value={option.label} disabled={questionMutationLocked} oninput={(event) => updateOption(index, { label: event.currentTarget.value, answerId: undefined })} />
											<label class="sr-only" for={`central-${option.id}`}>{t.reuseAnswer}: {option.label}</label>
											<select id={`central-${option.id}`} value={option.answerId ?? ''} disabled={questionMutationLocked} onchange={(event) => chooseCentralAnswer(index, event.currentTarget.value)}>
												<option value="">{t.customAnswer}</option>
												<option value="__create__">{t.createCentralAnswer}</option>
												{#each adminState.answers as centralAnswer (centralAnswer.id)}<option value={centralAnswer.id}>{centralAnswer.text}{centralAnswer.active ? '' : ` · ${t.answerRetired}`}</option>{/each}
											</select>
											<label class="detail-toggle" title={t.optionDetailHelp}><input type="checkbox" checked={Boolean(option.hasDetail)} disabled={questionMutationLocked} onchange={(event) => updateOption(index, { hasDetail: event.currentTarget.checked })} /><span>{t.optionDetail}</span></label>
											<code>{option.id}</code>
											<button class="icon-button danger-action" type="button" title={t.removeOption} aria-label={`${t.removeOption}: ${option.label}`} disabled={questionMutationLocked} onclick={() => removeOption(index)}><X size={15} aria-hidden="true" /></button>
										</div>
									{/each}
								{/if}
								{#if draft.type === 'scale' || draft.type === 'numeric'}<div class="editor-two-col"><div><label for="draft-min">{t.questionMin}</label><input id="draft-min" type="number" bind:value={draft.min} disabled={questionMutationLocked} /></div><div><label for="draft-max">{t.questionMax}</label><input id="draft-max" type="number" bind:value={draft.max} disabled={questionMutationLocked} /></div></div>{/if}
								{#if draft.type === 'multi'}<label for="draft-max-selections">{t.questionMaxSelections}</label><input id="draft-max-selections" type="number" min="1" step="1" bind:value={draft.max} disabled={questionMutationLocked} />{/if}
								{#if ['shortText', 'essay'].includes(draft.type)}<label for="draft-length">{t.questionMaxLength}</label><input id="draft-length" type="number" min="1" bind:value={draft.maxLength} disabled={questionMutationLocked} />{/if}
								<div class="display-rule-heading"><label for="draft-rule-effect">{t.questionRule}</label>{#if draftDisplayRule}<button class="text-action" type="button" disabled={questionMutationLocked} onclick={clearDisplayRule}>{t.noRule}</button>{:else}<button class="text-action" type="button" disabled={questionMutationLocked} onclick={() => ensureDisplayRule()}>{t.addRule}</button>{/if}</div>
								{#if draftDisplayRule}
									<div class="display-rule-editor">
										<label for="draft-rule-effect">{t.ruleEffect}</label>
										<select id="draft-rule-effect" value={ruleEffect} disabled={questionMutationLocked} onchange={(event) => setRuleEffect(event.currentTarget.value as RuleEffect)}><option value="display">{t.ruleDisplay}</option><option value="skip">{t.ruleSkip}</option></select>
										<label for="draft-rule-mode">{t.ruleMatch}</label>
										<select id="draft-rule-mode" value={draftDisplayRule.mode} disabled={questionMutationLocked} onchange={(event) => setDisplayRuleMode(event.currentTarget.value as 'all' | 'any')}><option value="all">{t.ruleAll}</option><option value="any">{t.ruleAny}</option></select>
										{#each draftDisplayRule.blocks as block, blockIndex (`block-${blockIndex}`)}
											<div class="display-rule-block">
												<label for={`draft-rule-block-mode-${blockIndex}`}>{t.ruleBlockMatch}</label>
												<select id={`draft-rule-block-mode-${blockIndex}`} value={block.mode} disabled={questionMutationLocked} onchange={(event) => setDisplayBlockMode(blockIndex, event.currentTarget.value as 'all' | 'any')}><option value="all">{t.ruleAll}</option><option value="any">{t.ruleAny}</option></select>
												{#each block.conditions as condition, conditionIndex (`${blockIndex}-${conditionIndex}-${condition.questionId}`)}
													<div class="display-rule-row">
														<select aria-label={`${t.ruleQuestion} ${blockIndex + 1}.${conditionIndex + 1}`} value={condition.questionId} disabled={questionMutationLocked} onchange={(event) => setDisplayConditionQuestion(blockIndex, conditionIndex, event.currentTarget.value)}><option value="">{t.ruleQuestion}</option>{#each displayRuleRoots() as root (root.id)}<option value={root.id}>{root.prompt || root.id}</option>{/each}</select>
														<select aria-label={`${t.ruleOperator} ${blockIndex + 1}.${conditionIndex + 1}`} value={condition.operator} disabled={questionMutationLocked} onchange={(event) => setDisplayConditionOperator(blockIndex, conditionIndex, event.currentTarget.value as ShowWhenOperator)}><option value="selected">{t.ruleSelected}</option><option value="not-selected">{t.ruleNotSelected}</option><option value="count-at-least">{t.ruleCountAtLeast}</option><option value="count-at-most">{t.ruleCountAtMost}</option><option value="count-equals">{t.ruleCountEquals}</option></select>
														{#if condition.operator === 'selected' || condition.operator === 'not-selected'}<select aria-label={`${t.ruleOption} ${blockIndex + 1}.${conditionIndex + 1}`} value={condition.optionId ?? ''} disabled={questionMutationLocked} onchange={(event) => setDisplayCondition(blockIndex, conditionIndex, { optionId: event.currentTarget.value })}><option value="">{t.ruleOption}</option>{#each displayRuleOptions(displayRuleRoots().find((root) => root.id === condition.questionId)) as option (option.id)}<option value={option.id}>{option.label}</option>{/each}</select>{:else}<input aria-label={`${t.ruleCount} ${blockIndex + 1}.${conditionIndex + 1}`} type="number" min="0" value={condition.count ?? ''} disabled={questionMutationLocked} oninput={(event) => setDisplayCondition(blockIndex, conditionIndex, { count: Number(event.currentTarget.value) })} />{/if}
														<button class="icon-button danger-action" type="button" title={t.removeRule} aria-label={`${t.removeRule} ${blockIndex + 1}.${conditionIndex + 1}`} disabled={questionMutationLocked || (draftDisplayRule.blocks.length === 1 && block.conditions.length === 1)} onclick={() => removeDisplayCondition(blockIndex, conditionIndex)}><X size={15} aria-hidden="true" /></button>
													</div>
												{/each}
												<div class="display-rule-block-actions">
													<button class="text-action" type="button" disabled={questionMutationLocked} onclick={() => addDisplayCondition(blockIndex)}><Plus size={14} aria-hidden="true" />{t.addRuleCondition}</button>
													<button class="text-action danger-action" type="button" disabled={questionMutationLocked || draftDisplayRule.blocks.length <= 1} onclick={() => removeDisplayBlock(blockIndex)}><X size={14} aria-hidden="true" />{t.removeRuleBlock}</button>
												</div>
											</div>
										{/each}
										<div class="display-rule-block-actions">
											<button class="text-action" type="button" disabled={questionMutationLocked} onclick={addDisplayBlock}><Plus size={14} aria-hidden="true" />{t.addRuleBlock}</button>
										</div>
									</div>
								{/if}
								{#if validateQuestion(draft, adminState.questions).length}<div class="validation-issues" role="status"><TriangleAlert size={14} aria-hidden="true" />{t.validationFailed} {validateQuestion(draft, adminState.questions).join(', ')}</div>{/if}
								<div class="editor-actions"><button class="action-button primary-action" type="button" disabled={questionMutationLocked || busy.isBusy('save-draft')} aria-busy={busy.isBusy('save-draft')} onclick={() => withBusy('save-draft', saveQuestionDraft)}><BusyIcon busy={busy.isBusy('save-draft')} icon={Check} />{busy.isBusy('save-draft') ? t.saving : t.questionSaved}</button>{#if draft.status === 'retired'}<button class="text-action" type="button" disabled={questionMutationLocked || busy.isBusy('status')} aria-busy={busy.isBusy('status')} onclick={() => withBusy('status', () => setQuestionStatus(draft!.id, 'draft'))}><BusyIcon busy={busy.isBusy('status')} icon={RotateCcw} size={14} />{t.restoreQuestion}</button>{:else}<button class="text-action retire-action" type="button" disabled={questionMutationLocked || busy.isBusy('status')} aria-busy={busy.isBusy('status')} onclick={() => withBusy('status', () => setQuestionStatus(draft!.id, 'retired'))}><BusyIcon busy={busy.isBusy('status')} icon={Archive} size={14} />{t.retireQuestion}</button>{/if}</div>
							</aside>
						{/if}
					</div>
				{:else}
					<section class="flow-panel" aria-label={t.questionFlow}>
						<div class="flow-start"><span>01</span><strong>{t.flowStart}</strong></div>
						{#each adminState.questions as question, index (question.id)}
							<div class="flow-item">
								<div class={['flow-connector', { 'branch-connector': Boolean(question.showWhen), 'optional-connector': !question.required }]}><span></span></div>
								<article class={['flow-node', { 'retired-row': question.status === 'retired' }]}>
									<div class="flow-node-index">{String(index + 1).padStart(2, '0')}</div><div class="flow-node-copy"><div class="flow-node-meta"><span>{questionCategoryName(question, categories)}</span><span>{typeLabel(question.type)}</span>{#if question.showWhen}<span>{t.branchLink}: {normalizeShowWhen(question.showWhen)?.blocks[0]?.conditions[0]?.questionId ?? ''}</span>{/if}{#if !question.required}<span>{t.optionalLink}</span>{/if}</div><h3>{question.prompt || 'Untitled question'}</h3><small>{question.id}</small></div><span class={`question-status publication-${publicationOf(question).state}`} title={publicationHint(question)}>{publicationLabel(question)}</span><div class="row-actions"><button type="button" title={t.moveUp} aria-label={`${t.moveUp}: ${question.prompt || question.id}`} disabled={questionMutationLocked || busy.isBusy(`move-${question.id}`) || index === 0} aria-busy={busy.isBusy(`move-${question.id}`)} onclick={() => withBusy(`move-${question.id}`, () => move(question.id, -1))}><BusyIcon busy={busy.isBusy(`move-${question.id}`)} icon={ArrowUp} /></button><button type="button" title={t.moveDown} aria-label={`${t.moveDown}: ${question.prompt || question.id}`} disabled={questionMutationLocked || busy.isBusy(`move-${question.id}`) || index === adminState.questions.length - 1} aria-busy={busy.isBusy(`move-${question.id}`)} onclick={() => withBusy(`move-${question.id}`, () => move(question.id, 1))}><BusyIcon busy={busy.isBusy(`move-${question.id}`)} icon={ArrowDown} /></button></div>
								</article>
							</div>
						{/each}
						<div class="flow-end">End of survey flow</div>
						<div class="flow-legend"><span><i class="solid-line"></i>Required sequence</span><span><i class="dotted-line"></i>{t.optionalLink}</span><span><i class="branch-line"></i>{t.branchLink}</span></div>
					</section>
				{/if}
				<div class="question-footer"><span>{t.questionMetric}: {activeQuestions.length}{#if adminState.surveyPublished} · {t.publicationBreakdown.replace('{live}', String(publication.counts.live)).replace('{new}', String(publication.counts.new)).replace('{changed}', String(publication.counts.changed)).replace('{removing}', String(publication.counts.removing))}{:else} · {publication.counts.draft} {t.publicationDraft.toLowerCase()}{/if}</span><div><button class="action-button secondary-action" type="button" disabled={questionMutationLocked} onclick={validateAll}><Check size={15} aria-hidden="true" />{t.validate}</button></div></div>

			{:else if activeView === 'answers'}
				<section class="panel data-panel">
					<form class="answer-create" onsubmit={(event) => { event.preventDefault(); withBusy('add-answer', addCentralAnswer); }}><label class="sr-only" for="new-answer">{t.answerPlaceholder}</label><input id="new-answer" bind:value={newAnswerText} disabled={questionMutationLocked || busy.isBusy('add-answer')} placeholder={t.answerPlaceholder} /><button class="action-button primary-action" type="submit" disabled={questionMutationLocked || busy.isBusy('add-answer')} aria-busy={busy.isBusy('add-answer')}><BusyIcon busy={busy.isBusy('add-answer')} icon={Plus} />{busy.isBusy('add-answer') ? t.saving : t.addAnswer}</button></form>
					<div class="table-toolbar"><div class="search-field"><Search size={16} aria-hidden="true" /><label class="sr-only" for="answer-search">{t.searchAnswers}</label><input id="answer-search" type="search" placeholder={t.searchAnswers} bind:value={answerSearch} /></div><span class="record-count">{filteredAnswers.length} answers</span></div>
					<div class="table-scroll"><table><thead><tr><th>{t.centralAnswer}</th><th>Answer ID</th><th>{t.answerUsage}</th><th>{t.answerState}</th><th></th></tr></thead><tbody>
						{#each filteredAnswers as answer (answer.id)}<tr class={{ 'retired-row': !answer.active }}><td><label class="sr-only" for={`answer-${answer.id}`}>{t.centralAnswer}: {answer.id}</label><input class="answer-inline-input" id={`answer-${answer.id}`} value={answer.text} disabled={questionMutationLocked || busy.isBusy(`answer-${answer.id}`)} aria-busy={busy.isBusy(`answer-${answer.id}`)} onchange={(event) => withBusy(`answer-${answer.id}`, () => updateCentralAnswer(answer.id, event.currentTarget.value))} /></td><td><code>{answer.id}</code></td><td class="usage-cell">{answerUsage(answer.id)}</td><td><span class={['status-pill', { 'inactive-pill': !answer.active }]}>{answer.active ? t.answerActive : t.answerRetired}</span></td><td><button class="icon-button" type="button" title={answer.active ? t.retireAnswer : t.restoreAnswer} aria-label={`${answer.active ? t.retireAnswer : t.restoreAnswer}: ${answer.text}`} disabled={questionMutationLocked || busy.isBusy(`answer-${answer.id}`)} aria-busy={busy.isBusy(`answer-${answer.id}`)} onclick={() => withBusy(`answer-${answer.id}`, () => toggleCentralAnswer(answer.id))}><BusyIcon busy={busy.isBusy(`answer-${answer.id}`)} icon={answer.active ? Archive : RotateCcw} /></button></td></tr>
						{:else}<tr><td colspan="5"><div class="empty-state"><p>{t.noAnswers}</p></div></td></tr>{/each}
					</tbody></table></div>
				</section>

			{:else}
				<section class="results-overview">
					<div class="result-context panel"><p class="eyebrow">Reporting</p><h2>{t.collectionContext}</h2><p>{t.collectionState}</p><div class="result-meta"><span>{t.responsesMetric}</span><strong>0</strong></div><div class="result-meta"><span>Publication</span><strong>Not published</strong></div></div>
					<div class="result-empty panel"><div class="result-chart" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div><h2>{t.noResultsTitle}</h2><p>{t.noResultsBody}</p><span class="status-pill warning"><i></i>{t.resultsStatus}</span></div>
				</section>
				<div class="export-actions"><div><h2>Authorized exports</h2><p>{t.exportDisabled}</p></div><div><button class="action-button secondary-action" type="button" disabled title={t.exportDisabled}><Download size={15} aria-hidden="true" />{t.exportCsv}</button><button class="action-button secondary-action" type="button" disabled title={t.exportDisabled}><Download size={15} aria-hidden="true" />{t.exportExcel}</button></div></div>
			{/if}
		</section>
	</div>
</div>

<style>
	.admin-workspace { min-height:82vh; display:grid; grid-template-columns:244px minmax(0,1fr); background:#0b0c10; color:#c5c6c7; }
	.admin-sidebar { display:flex; flex-direction:column; padding:24px 16px 18px; border-right:1px solid rgba(197,198,199,.15); background:#11171d; }
	.admin-brand { display:flex; align-items:center; gap:10px; padding:8px 10px 24px; color:#c5c6c7; font-size:9px; line-height:1.3; letter-spacing:.1em; }
	.admin-brand :global(.brand-logo) { height:24px; width:auto; object-fit:contain; flex-shrink:0; }
	.sidebar-label { margin:18px 10px 8px; color:#78858b; font-size:9px; text-transform:uppercase; letter-spacing:.16em; font-weight:800; }.admin-nav { display:grid; gap:4px; }.admin-nav button, .admin-nav a { display:flex; align-items:center; gap:12px; width:100%; min-height:42px; padding:0 12px; border:1px solid transparent; background:none; color:#aeb7ba; text-align:left; font-size:12px; cursor:pointer; text-decoration:none; }.admin-nav button:hover, .admin-nav a:hover { color:#fff; background:rgba(197,198,199,.05); }.admin-nav button.active { background:rgba(102,252,241,.08); color:#66fcf1; border-color:rgba(102,252,241,.17); }
	.sidebar-bottom { margin-top:auto; padding-top:24px; }.admin-identity { display:flex; align-items:center; gap:10px; border-top:1px solid rgba(197,198,199,.12); padding:16px 5px; }.identity-mark { width:30px; height:30px; display:grid; place-items:center; border:1px solid rgba(102,252,241,.3); color:#66fcf1; }.admin-identity strong,.admin-identity small { display:block; }.admin-identity strong { color:#fff; font-size:10px; }.admin-identity small { font-size:9px; }.return-link { display:flex; align-items:center; gap:8px; width:100%; padding:10px 6px; border:0; background:none; color:#9ea9ad; font-size:10px; cursor:pointer; }.return-link:hover { color:#66fcf1; }
	.admin-main { min-width:0; }.admin-topbar { height:62px; display:flex; align-items:center; justify-content:space-between; padding:0 34px; border-bottom:1px solid rgba(197,198,199,.13); }.breadcrumb { display:flex; gap:10px; align-items:center; font-size:11px; color:#869196; }.breadcrumb strong { color:#fff; font-weight:700; }.topbar-actions { display:flex; align-items:center; gap:16px; }.save-state { color:#7f8e93; font-size:10px; }.saving-indicator { display:inline-flex; align-items:center; gap:6px; color:#66fcf1; }.checkbox-cell { display:inline-flex; align-items:center; gap:6px; color:#66fcf1; }.lock-toggle { display:inline-flex; align-items:center; gap:7px; padding:7px 10px; border:1px solid rgba(102,252,241,.25); background:rgba(102,252,241,.05); color:#66fcf1; font-size:10px; cursor:pointer; }.lock-toggle.locked { color:#f0b7a7; border-color:rgba(240,183,167,.3); background:rgba(240,183,167,.06); }
	.admin-content { max-width:1540px; margin:0 auto; padding:34px clamp(20px,3vw,48px) 72px; }.page-heading { display:flex; align-items:end; justify-content:space-between; gap:20px; margin-bottom:28px; }.page-heading-actions { display:flex; gap:8px; flex-wrap:wrap; }.page-heading h1 { margin:8px 0 7px; color:#fff; font-size:32px; letter-spacing:0; line-height:1.1; }.page-heading p:last-child { margin:0; font-size:12px; color:#aeb7ba; }.eyebrow { color:#66fcf1; text-transform:uppercase; letter-spacing:.15em; font-size:9px; font-weight:800; margin:0; }
	.action-button { min-height:36px; display:inline-flex; justify-content:center; align-items:center; gap:8px; padding:0 12px; font-size:10px; font-weight:800; border:1px solid transparent; cursor:pointer; white-space:nowrap; }.action-button:disabled { opacity:.4; cursor:not-allowed; }.action-button[aria-busy='true']:disabled,.lock-toggle[aria-busy='true']:disabled,.text-action[aria-busy='true']:disabled,.icon-button[aria-busy='true']:disabled,.row-actions button[aria-busy='true']:disabled { opacity:1; cursor:progress; }.primary-action { color:#0b0c10; background:#66fcf1; }.primary-action:hover:not(:disabled) { background:#45a29e; }.secondary-action { color:#c5c6c7; background:transparent; border-color:rgba(197,198,199,.24); }.secondary-action:hover:not(:disabled) { border-color:#66fcf1; color:#66fcf1; }
	.lock-banner,.feedback-banner { display:flex; align-items:center; gap:10px; padding:12px 14px; margin:0 0 18px; border:1px solid rgba(240,183,167,.24); background:rgba(240,183,167,.06); color:#e7c2b8; font-size:11px; }.feedback-banner { border-color:rgba(102,252,241,.2); background:rgba(102,252,241,.05); color:#66fcf1; }
	.metric-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; }.metric-panel,.panel { background:#11171d; border:1px solid rgba(197,198,199,.13); }.metric-panel { min-height:164px; padding:18px; position:relative; }.metric-icon { width:32px; height:32px; display:grid; place-items:center; color:#66fcf1; border:1px solid rgba(102,252,241,.2); }.metric-panel p { margin:14px 0 2px; font-size:10px; text-transform:uppercase; letter-spacing:.1em; }.metric-panel > strong { color:#fff; display:block; font-size:29px; line-height:1.25; }.metric-panel > strong.metric-word { color:#66fcf1; font-size:20px; }.metric-panel small { font-size:9px; color:#849197; }
	.overview-columns { display:grid; grid-template-columns:1.1fr .9fr; gap:12px; margin-top:14px; }.panel { padding:20px; }.panel-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; }.panel-heading h2,.result-context h2,.result-empty h2,.export-actions h2 { color:#fff; font-size:16px; margin:7px 0 0; line-height:1.25; }.connection-panel > p { max-width:600px; font-size:12px; color:#aeb7ba; margin:20px 0; }.status-pill { display:inline-flex; align-items:center; gap:6px; font-size:9px; padding:5px 8px; border:1px solid rgba(102,252,241,.19); color:#66fcf1; white-space:nowrap; }.status-pill i { width:6px; height:6px; border-radius:50%; background:currentColor; }.status-pill.warning { color:#e4d8a4; border-color:rgba(228,216,164,.23); }.status-pill.inactive-pill { color:#9ca4a7; border-color:rgba(197,198,199,.2); }.connection-items { display:flex; gap:18px; border-top:1px solid rgba(197,198,199,.12); padding-top:14px; }.connection-items span { display:flex; align-items:center; gap:7px; font-size:10px; }.connection-items i { width:6px; height:6px; border:1px solid #e4d8a4; border-radius:50%; }.quick-panel { padding-bottom:10px; }.quick-panel > button { display:flex; align-items:center; gap:10px; width:100%; min-height:37px; border:0; border-top:1px solid rgba(197,198,199,.1); background:none; color:#c5c6c7; text-align:left; font-size:11px; cursor:pointer; }.quick-panel > button:first-of-type { margin-top:12px; }.quick-panel > button span { margin-left:auto; color:#66fcf1; }.quick-panel > button:hover { color:#66fcf1; }.activity-panel { margin-top:14px; }.compact-empty { padding:14px 0 0 !important; }.empty-state { min-height:120px; display:grid; place-items:center; color:#8d999e; text-align:center; font-size:11px; }.empty-state p { margin:0; }.empty-mark { color:#66fcf1; font-size:24px; }
	.data-panel { padding:0; }.table-toolbar { display:flex; justify-content:space-between; align-items:center; gap:14px; padding:14px 16px; border-bottom:1px solid rgba(197,198,199,.13); }.search-field { display:flex; align-items:center; gap:9px; min-width:230px; padding:0 10px; border:1px solid rgba(197,198,199,.18); color:#8b989d; }.search-field input { border:0; outline:0; background:transparent; color:#fff; width:100%; height:34px; font-size:11px; }.search-field:focus-within { border-color:#45a29e; }.record-count { font-size:10px; color:#849197; }.table-note { display:flex; align-items:center; gap:8px; padding:0 16px; font-size:10px; color:#b5c3c4; }.table-note :global(svg) { color:#66fcf1; }.table-scroll { overflow-x:auto; }table { width:100%; border-collapse:collapse; text-align:left; font-size:11px; }th { color:#819096; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:.1em; background:rgba(197,198,199,.025); }th,td { padding:12px 16px; border-top:1px solid rgba(197,198,199,.1); vertical-align:middle; }td { color:#c5c6c7; }tbody tr:hover { background:rgba(102,252,241,.025); }.user-cell { display:flex; align-items:center; gap:10px; min-width:220px; }.user-cell strong,.user-cell small { display:block; }.user-cell strong { color:#fff; font-size:11px; }.user-cell small { color:#849197; font-size:9px; }.avatar { width:29px; height:29px; display:grid; place-items:center; border:1px solid rgba(102,252,241,.25); color:#66fcf1; font-size:9px; }.table-select,.admin-content select,.admin-content input:not([type=checkbox]):not([type=file]),.admin-content textarea { min-height:34px; padding:7px 9px; border:1px solid rgba(197,198,199,.2); background:#0b0c10; color:#c5c6c7; font-size:10px; }.table-select { width:132px; }.access-toggle { display:inline-flex; align-items:center; gap:7px; padding:6px 8px; border:1px solid rgba(102,252,241,.2); background:rgba(102,252,241,.04); color:#66fcf1; cursor:pointer; font-size:9px; }.access-toggle i { width:6px; height:6px; background:currentColor; border-radius:50%; }.access-toggle.disabled-state { color:#c4988e; border-color:rgba(196,152,142,.22); background:rgba(196,152,142,.04); }.table-scroll code,.option-editor-row code { color:#8b989d; font-size:9px; }.answer-inline-input { width:100%; min-width:150px; }.usage-cell { max-width:300px; color:#9ca8ac; font-size:10px; }
	.filter-field { display:flex; align-items:center; gap:6px; color:#9ca8ac; font-size:9px; text-transform:uppercase; letter-spacing:.08em; }.filter-field select { min-height:34px; }.display-rule-heading { display:flex; justify-content:space-between; align-items:center; }.display-rule-editor { display:grid; gap:7px; padding:10px; border:1px solid rgba(197,198,199,.12); background:rgba(197,198,199,.025); }.display-rule-block { display:grid; gap:7px; padding:8px; border:1px solid rgba(197,198,199,.1); background:rgba(0,0,0,.08); }.display-rule-block-actions { display:flex; justify-content:space-between; gap:8px; }.display-rule-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 28px; gap:5px; }.editor-heading-actions { display:flex; gap:4px; }
	.question-toolbar { display:flex; justify-content:space-between; align-items:center; gap:16px; }.segmented { display:flex; border:1px solid rgba(197,198,199,.2); }.segmented button { min-height:34px; display:flex; align-items:center; gap:7px; padding:0 12px; border:0; background:none; color:#9ba6aa; font-size:10px; cursor:pointer; }.segmented button.active { background:rgba(102,252,241,.1); color:#66fcf1; }.question-toolbar-actions { display:flex; align-items:center; gap:8px; }.question-toolbar-actions .search-field { min-width:180px; }.import-button { position:relative; overflow:hidden; cursor:pointer; }.import-button input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }.small-screen-create { display:none; }.import-help { margin:9px 0 12px; color:#879398; font-size:9px; }.import-report { display:flex; justify-content:space-between; gap:10px; padding:10px 12px; margin-bottom:12px; border:1px solid rgba(102,252,241,.2); color:#66fcf1; background:rgba(102,252,241,.04); font-size:10px; }.import-report.import-error { color:#f0b7a7; border-color:rgba(240,183,167,.25); background:rgba(240,183,167,.05); }.import-report button { border:0; background:none; color:inherit; cursor:pointer; }
	.question-admin-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(330px,.82fr); align-items:start; gap:12px; }.question-list-panel,.question-editor,.flow-panel { background:#11171d; border:1px solid rgba(197,198,199,.13); min-width:0; }.list-heading,.question-admin-row { display:grid; grid-template-columns:minmax(0,1fr) 120px 108px 90px 70px; align-items:center; }.list-heading { min-height:34px; padding:0 12px; color:#829096; text-transform:uppercase; letter-spacing:.1em; font-size:8px; border-bottom:1px solid rgba(197,198,199,.12); }.question-admin-row { min-height:66px; padding:7px 10px; border-bottom:1px solid rgba(197,198,199,.1); gap:8px; }.question-admin-row:last-child { border-bottom:0; }.question-admin-row.chosen { background:rgba(102,252,241,.045); box-shadow:inset 2px 0 #66fcf1; }.question-admin-row:hover { background:rgba(197,198,199,.025); }.question-row-main { display:flex; align-items:center; gap:10px; min-width:0; padding:5px 0; border:0; background:none; color:inherit; text-align:left; cursor:pointer; }.question-order { color:#66fcf1; font-size:10px; }.question-row-text { min-width:0; }.question-row-text strong,.question-row-text small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }.question-row-text strong { color:#fff; font-size:10px; font-weight:600; }.question-row-text small { color:#829096; font-size:8px; margin-top:4px; }.category-cell,.type-cell { color:#aab4b7; font-size:9px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }.question-status { display:inline-flex; align-items:center; width:max-content; padding:4px 6px; border:1px solid rgba(197,198,199,.16); color:#adb7ba; font-size:8px; }.question-status.published { color:#66fcf1; border-color:rgba(102,252,241,.2); }.question-status.draft { color:#e4d8a4; border-color:rgba(228,216,164,.22); }.question-status.retired { color:#9ca4a7; }.question-status.publication-live { color:#66fcf1; border-color:rgba(102,252,241,.25); background:rgba(102,252,241,.05); }.question-status.publication-new { color:#a6e3a1; border-color:rgba(166,227,161,.3); background:rgba(166,227,161,.06); }.question-status.publication-changed { color:#e4d8a4; border-color:rgba(228,216,164,.32); background:rgba(228,216,164,.06); }.question-status.publication-removing { color:#e1a89b; border-color:rgba(225,168,155,.32); background:rgba(225,168,155,.06); }.question-status.publication-draft { color:#aab4b7; border-style:dashed; }.question-status.publication-retired { color:#9ca4a7; opacity:.7; }.publication-banner { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin:12px 0; padding:10px 12px; border:1px solid rgba(228,216,164,.28); background:rgba(228,216,164,.06); color:#e4d8a4; font-size:11px; }.publication-banner.clean { border-color:rgba(102,252,241,.22); background:rgba(102,252,241,.04); color:#9fe7e2; }.editor-heading .question-status { margin-top:6px; }	.row-actions { display:flex; justify-content:flex-end; gap:2px; }.row-actions button,.icon-button { width:28px; height:28px; display:grid; place-items:center; border:1px solid transparent; background:none; color:#9aa6aa; cursor:pointer; }.row-actions button:hover:not(:disabled),.icon-button:hover:not(:disabled) { color:#66fcf1; border-color:rgba(102,252,241,.25); }.row-actions button:disabled,.icon-button:disabled { opacity:.3; cursor:not-allowed; }.category-row-actions { display:flex; flex-wrap:wrap; align-items:stretch; gap:8px; width:100%; }.category-row-actions button { width:auto; min-height:36px; height:auto; display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:6px 10px; white-space:normal; text-align:left; }.retired-row { opacity:.56; }.question-editor { padding:16px; display:grid; gap:8px; }.editor-heading { display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; border-bottom:1px solid rgba(197,198,199,.13); margin-bottom:4px; }.editor-heading h2 { color:#fff; font-size:14px; margin:5px 0 0; }.question-editor > label,.editor-two-col label,.editor-label-row .field-label { display:block; color:#b8c2c5; font-size:9px; text-transform:uppercase; letter-spacing:.08em; }.question-editor textarea,.question-editor input:not([type=checkbox]),.question-editor select { width:100%; }.question-editor textarea { resize:vertical; }.editor-two-col { display:grid; grid-template-columns:1fr 1fr; gap:9px; }.editor-two-col > div { min-width:0; }.check-setting { display:flex !important; align-items:center; gap:8px; min-height:34px; padding:5px 0; cursor:pointer; }.check-setting input { accent-color:#66fcf1; }.check-setting span { color:#c5c6c7; text-transform:none; letter-spacing:0; }.editor-label-row { display:flex; justify-content:space-between; align-items:center; margin-top:4px; }.text-action { display:inline-flex; align-items:center; gap:5px; border:0; background:none; color:#66fcf1; font-size:9px; cursor:pointer; }.text-action:disabled { opacity:.4; cursor:not-allowed; }.editor-help { color:#829096; font-size:9px; margin:0; }.option-editor-row { display:grid; grid-template-columns:minmax(0, 1fr) minmax(110px, .7fr) auto 75px 28px; align-items:center; gap:5px; }.detail-toggle { display:flex; align-items:center; gap:4px; font-size:9px; color:#b8c2c5; white-space:nowrap; cursor:pointer; }.detail-toggle input { accent-color:#66fcf1; }.option-editor-row input { min-width:0; }.danger-action:hover:not(:disabled),.retire-action { color:#e1a89b; }.editor-lock { display:flex; align-items:center; gap:7px; color:#e1a89b; font-size:9px; margin:0; }.validation-issues { display:flex; align-items:flex-start; gap:7px; color:#e1a89b; font-size:9px; }.validation-issues :global(svg) { flex:none; }.editor-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding-top:12px; border-top:1px solid rgba(197,198,199,.12); }.editor-actions .action-button { white-space:normal; text-align:center; }
	.flow-panel { padding:20px; }.flow-start,.flow-end { display:flex; align-items:center; justify-content:center; gap:10px; width:max-content; margin:0 auto; padding:10px 15px; border:1px solid rgba(102,252,241,.32); color:#66fcf1; font-size:10px; }.flow-start span { font-size:9px; }.flow-end { border-color:rgba(197,198,199,.2); color:#9aa4a7; margin-top:0; }.flow-item { max-width:760px; margin:0 auto; }.flow-connector { height:30px; display:flex; justify-content:center; }.flow-connector span { border-left:1px solid #45a29e; height:100%; }.flow-connector.optional-connector span { border-left-style:dotted; }.flow-connector.branch-connector span { border-left:2px dashed #66fcf1; }.flow-node { display:grid; grid-template-columns:34px minmax(0,1fr) auto 58px; gap:12px; align-items:center; padding:14px; border:1px solid rgba(197,198,199,.16); background:#151d24; }.flow-node-index { color:#66fcf1; font-size:10px; }.flow-node-copy { min-width:0; }.flow-node-meta { display:flex; flex-wrap:wrap; gap:8px; color:#66fcf1; text-transform:uppercase; letter-spacing:.08em; font-size:8px; }.flow-node-meta span + span { color:#9ca8ac; }.flow-node h3 { color:#fff; font-size:12px; line-height:1.3; margin:7px 0 4px; }.flow-node small { color:#829096; font-size:8px; }.flow-legend { display:flex; justify-content:center; flex-wrap:wrap; gap:20px; margin-top:20px; color:#9aa6aa; font-size:9px; }.flow-legend span { display:flex; align-items:center; gap:7px; }.flow-legend i { width:20px; border-top:1px solid #45a29e; }.flow-legend i.dotted-line { border-top-style:dotted; }.flow-legend i.branch-line { border-top:2px dashed #66fcf1; }.question-footer { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-top:14px; color:#849197; font-size:9px; }.question-footer > div { display:flex; gap:8px; }
	.answer-create { display:flex; gap:8px; padding:14px 16px 0; }.answer-create input { flex:1; min-width:0; }.answer-create .action-button { flex:none; }.answer-create + .table-toolbar { border-top:1px solid rgba(197,198,199,.13); margin-top:14px; }.answer-inline-input { min-width:160px; }
	.category-create { display:flex; gap:8px; padding:14px 16px; border-bottom:1px solid rgba(197,198,199,.13); }.category-create input { flex:1; min-width:0; }.category-create .action-button { flex:none; }.category-inline-input { width:min(360px,100%); }.category-edit-fields { display:grid; justify-items:start; gap:7px; }.category-skip-label-field { display:grid; gap:3px; color:#9ca8ac; font-size:9px; }.category-skip-label-field small { font-size:8px; }
	.results-overview { display:grid; grid-template-columns:minmax(240px,.75fr) minmax(0,1.25fr); gap:12px; }.result-context h2,.result-empty h2 { margin:8px 0 12px; }.result-context > p:not(.eyebrow),.result-empty > p { color:#9ca8ac; font-size:11px; line-height:1.6; }.result-meta { display:flex; justify-content:space-between; border-top:1px solid rgba(197,198,199,.13); padding:12px 0; font-size:10px; }.result-meta strong { color:#fff; }.result-empty { display:flex; flex-direction:column; align-items:flex-start; justify-content:center; min-height:250px; }.result-chart { width:100%; height:85px; display:flex; align-items:end; gap:10px; border-bottom:1px solid rgba(197,198,199,.14); margin-bottom:22px; }.result-chart span { flex:1; height:6%; background:rgba(102,252,241,.25); }.result-chart span:nth-child(2) { height:12%; }.result-chart span:nth-child(3) { height:9%; }.result-chart span:nth-child(4) { height:18%; }.result-chart span:nth-child(5) { height:4%; }.export-actions { display:flex; align-items:center; justify-content:space-between; gap:20px; margin-top:14px; padding:20px; background:#11171d; border:1px solid rgba(197,198,199,.13); }.export-actions h2 { margin:0 0 7px; }.export-actions p { color:#89969b; font-size:10px; margin:0; }.export-actions > div:last-child { display:flex; flex-wrap:wrap; gap:8px; }
	:global(.admin-content :focus-visible),:global(.admin-workspace button:focus-visible),:global(.admin-workspace a:focus-visible),:global(.admin-workspace input:focus-visible),:global(.admin-workspace select:focus-visible),:global(.admin-workspace textarea:focus-visible) { outline:2px solid #66fcf1; outline-offset:2px; }
	.survey-publication-panel { margin-top:14px; }.survey-publication-panel > p { max-width:760px; margin:14px 0; color:#9ca8ac; font-size:11px; line-height:1.6; }.survey-publication-controls { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:end; gap:8px 14px; padding-top:14px; border-top:1px solid rgba(197,198,199,.13); }.survey-publication-controls > label { grid-column:1 / -1; color:#aeb7ba; font-size:10px; }.survey-publication-controls > input { width:min(260px,100%); color-scheme:dark; }.survey-publication-actions { grid-column:2; grid-row:2 / span 2; display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
	.survey-preview-invites { display:grid; grid-column:1 / -1; gap:8px; margin-top:12px; padding-top:14px; border-top:1px solid rgba(197,198,199,.13); }.survey-preview-invites label { color:#aeb7ba; font-size:10px; }.survey-preview-invites p { margin:0; color:#8f999d; font-size:12px; }.survey-preview-invites textarea { min-height:88px; resize:vertical; }.survey-preview-invites select { width:min(160px,100%); }.invite-results { display:grid; gap:10px; margin-top:8px; }.invite-results h3 { margin:0; font-size:14px; }.invite-result { display:grid; gap:5px; padding:12px; border:1px solid rgba(197,198,199,.13); border-radius:8px; }.invite-result code { overflow-wrap:anywhere; color:#66fcf1; }.invite-result time, .invite-result small { color:#8f999d; font-size:11px; }.invite-status-sent { color:#6ee7b7; }.invite-status-failed { color:#fda4af; }.invite-status-unavailable { color:#fcd34d; }
	@media (max-width:760px) { .survey-publication-controls { grid-template-columns:1fr; }.survey-publication-actions { grid-column:1; grid-row:auto; justify-content:stretch; }.survey-publication-actions button { flex:1; } }
	@media (max-width:1100px) { .admin-workspace { grid-template-columns:205px minmax(0,1fr); }.metric-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.question-admin-layout { grid-template-columns:1fr; }.question-editor { max-width:none; }.question-toolbar { align-items:flex-start; flex-direction:column; }.question-toolbar-actions { width:100%; }.question-toolbar-actions .search-field { flex:1; }.small-screen-create { display:inline-flex; } }
	@media (max-width:760px) { .admin-workspace { display:block; }.admin-sidebar { padding:12px 14px; border-right:0; border-bottom:1px solid rgba(197,198,199,.15); }.admin-brand { padding:4px 2px 12px; }.sidebar-label,.sidebar-bottom,.team-management-link { display:none; }.admin-nav { display:flex; gap:4px; overflow-x:auto; }.admin-nav button { width:auto; flex:none; padding:0 10px; font-size:9px; }.admin-topbar { height:52px; padding:0 16px; }.admin-content { padding:25px 16px 50px; }.page-heading { align-items:flex-start; flex-direction:column; }.page-heading h1 { font-size:28px; }.page-heading p:last-child { max-width:100%; }.page-heading-actions { width:100%; }.page-heading-actions .action-button { flex:1; }.overview-columns,.results-overview { grid-template-columns:1fr; }.question-toolbar-actions { flex-wrap:wrap; }.question-toolbar-actions .search-field { min-width:100%; }.question-admin-row { grid-template-columns:minmax(0,1fr) 82px 62px 52px 46px; gap:4px; padding:6px; }.question-row-main { gap:6px; }.question-row-text strong { white-space:normal; display:-webkit-box; -webkit-line-clamp:2; line-clamp:2; -webkit-box-orient:vertical; }.type-cell { font-size:8px; }.question-status { font-size:7px; padding:3px 4px; }.row-actions button { width:23px; }.category-table { display:block; width:100%; }.category-table thead,.category-table tbody,.category-table tr { display:block; }.category-table thead tr,.category-table tbody tr { display:grid; grid-template-columns:minmax(0,1fr) minmax(52px,auto) minmax(64px,auto); gap:0 8px; }.category-table thead th:last-child { display:none; }.category-table tbody td { min-width:0; }.category-table tbody td:last-child { grid-column:1 / -1; }.category-table .category-inline-input { width:100%; min-width:0; }.category-row-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }.category-row-actions button { width:100%; min-width:0; min-height:36px; justify-content:center; text-align:center; }.flow-node { grid-template-columns:24px minmax(0,1fr) 48px; gap:8px; padding:10px; }.flow-node > .question-status { grid-column:2; grid-row:2; }.flow-node > .row-actions { grid-column:3; grid-row:1 / span 2; }.flow-node-meta { gap:5px; }.export-actions { align-items:flex-start; flex-direction:column; }.question-footer { align-items:flex-start; flex-direction:column; }.question-footer > div { width:100%; }.question-footer > div button { flex:1; } }
	@media (max-width:480px) { .breadcrumb { font-size:9px; }.topbar-actions { gap:8px; }.save-state { display:none; }.lock-toggle { font-size:9px; }.metric-grid { grid-template-columns:1fr 1fr; gap:7px; }.metric-panel { min-height:140px; padding:12px; }.metric-panel > strong { font-size:24px; }.metric-panel > strong.metric-word { font-size:16px; }.metric-panel small { font-size:7px; }.metric-panel p { font-size:8px; }.table-toolbar { padding:10px; }.search-field { min-width:0; width:100%; }.table-note { align-items:flex-start; padding:0 10px; }.table-scroll table:not(.category-table) { min-width:620px; }.question-toolbar-actions .action-button { flex:1; }.segmented { width:100%; }.segmented button { flex:1; justify-content:center; }.list-heading { grid-template-columns:minmax(0,1fr) 64px 56px 48px 42px; padding:0 6px; font-size:7px; }.question-admin-row { grid-template-columns:minmax(0,1fr) 64px 56px 48px 42px; }.question-order { font-size:8px; }.question-row-text strong { font-size:9px; }.question-row-text small { font-size:7px; }.question-editor { padding:12px; }.editor-two-col { gap:6px; }.flow-panel { padding:12px 8px; }.flow-node { grid-template-columns:20px minmax(0,1fr) 42px; gap:6px; }.flow-node h3 { font-size:10px; }.flow-legend { justify-content:flex-start; gap:10px; font-size:8px; }.answer-create { padding:10px; flex-wrap:wrap; }.answer-create .action-button { width:100%; }.question-footer > div { flex-direction:column; }.question-footer > div button { width:100%; } }
	.validation-panel { margin:0 0 16px; padding:16px; background:linear-gradient(135deg, rgba(225,168,155,.1), rgba(17,23,29,.98)); border:1px solid rgba(225,168,155,.35); border-left:3px solid #e1a89b; }.validation-panel-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }.validation-panel-heading h2 { margin:4px 0 0; color:#fff; font-size:16px; line-height:1.2; }.validation-count { display:grid; place-items:center; min-width:32px; height:32px; padding:0 8px; border:1px solid rgba(225,168,155,.45); border-radius:999px; color:#f0c0b5; font-size:12px; font-weight:700; }.validation-panel-intro { max-width:720px; margin:10px 0 14px; color:#c5c6c7; font-size:11px; line-height:1.55; }.validation-issue-list { display:grid; gap:8px; }.validation-issue-card { display:grid; gap:6px; width:100%; padding:11px 12px; border:1px solid rgba(197,198,199,.14); background:rgba(8,12,15,.52); color:inherit; text-align:left; cursor:pointer; transition:border-color .15s ease, background .15s ease, transform .15s ease; }.validation-issue-card:hover,.validation-issue-card:focus-visible { border-color:rgba(102,252,241,.45); background:rgba(102,252,241,.06); transform:translateX(2px); outline:none; }.validation-issue-topline { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }.validation-issue-topline strong { min-width:0; overflow:hidden; color:#fff; font-size:11px; text-overflow:ellipsis; white-space:nowrap; }.validation-issue-topline span { flex:none; color:#9daaae; font-size:9px; }.validation-issue-meta { display:flex; flex-wrap:wrap; gap:8px; color:#e1a89b; font-size:9px; }.validation-issue-meta code { color:#8f9a9e; }.validation-issue-card p { margin:0; color:#c5c6c7; font-size:10px; line-height:1.45; }.validation-issue-action { color:#66fcf1; font-size:9px; font-weight:600; }
	.category-reserved-cell { display:grid; justify-items:start; gap:4px; }.category-reserved-cell strong,.category-reserved-question strong { color:#fff; font-size:11px; }.category-reserved-cell small { color:#9ca8ac; font-size:8px; line-height:1.4; }.category-reserved-badge { display:inline-flex; width:max-content; padding:3px 5px; border:1px solid rgba(228,216,164,.28); background:rgba(228,216,164,.07); color:#e4d8a4; font-size:7px; font-weight:800; letter-spacing:.08em; }.reserved-category-row { background:linear-gradient(90deg,rgba(228,216,164,.035),transparent 65%); }.category-reserved-question { display:grid; justify-items:start; gap:5px; min-height:34px; align-content:center; }
</style>