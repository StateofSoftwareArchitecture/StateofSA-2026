import { describe, expect, it } from 'vitest';
import { adminUi as enAdminUi, commonUi as enCommonUi, homeUi as enHomeUi, pageUi as enPageUi, surveyQuestions as enQuestions, surveyUi as enSurveyUi } from './en';
import { adminUi as esAdminUi, commonUi as esCommonUi, homeUi as esHomeUi, pageUi as esPageUi, surveyQuestions as esQuestions, surveyUi as esSurveyUi } from './es';
import { adminUi as ptAdminUi, commonUi as ptCommonUi, homeUi as ptHomeUi, pageUi as ptPageUi, surveyQuestions as ptQuestions, surveyUi as ptSurveyUi } from './pt-br';
import { adminUi as ukAdminUi, commonUi as ukCommonUi, homeUi as ukHomeUi, pageUi as ukPageUi, surveyQuestions as ukQuestions, surveyUi as ukSurveyUi } from './uk-UA';
import { parseLocale, supportedLocales, translationsFor } from './index';

function shapeOf(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(shapeOf);
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, shapeOf(child)]));
	}
	return typeof value;
}

describe('locale registry', () => {
	it('supports exactly English, Brazilian Portuguese, Spanish, and Ukrainian', () => {
		expect(supportedLocales).toEqual(['en', 'pt-BR', 'es', 'uk-UA']);
	});

	it('falls back to English for missing or unknown cookie values', () => {
		expect(parseLocale(undefined)).toBe('en');
		expect(parseLocale('')).toBe('en');
		expect(parseLocale('xx')).toBe('en');
		expect(parseLocale('PT-br')).toBe('en');
		expect(parseLocale('es')).toBe('es');
		expect(parseLocale('uk-UA')).toBe('uk-UA');
	});

	it('keeps every locale dictionary structurally aligned with English', () => {
		const catalogs = [
			{ locale: 'pt-BR' as const, surveyUi: ptSurveyUi, questions: ptQuestions, adminUi: ptAdminUi, commonUi: ptCommonUi, homeUi: ptHomeUi, pageUi: ptPageUi },
			{ locale: 'es' as const, surveyUi: esSurveyUi, questions: esQuestions, adminUi: esAdminUi, commonUi: esCommonUi, homeUi: esHomeUi, pageUi: esPageUi },
			{ locale: 'uk-UA' as const, surveyUi: ukSurveyUi, questions: ukQuestions, adminUi: ukAdminUi, commonUi: ukCommonUi, homeUi: ukHomeUi, pageUi: ukPageUi }
		];
		for (const catalog of catalogs) {
			expect(Object.keys(catalog.surveyUi)).toEqual(Object.keys(enSurveyUi));
			expect(catalog.questions).toHaveLength(enQuestions.length);
			expect(catalog.questions.map(({ id }) => id)).toEqual(enQuestions.map(({ id }) => id));
			expect(shapeOf(catalog.questions)).toEqual(shapeOf(enQuestions));
			expect(Object.keys(catalog.adminUi)).toEqual(Object.keys(enAdminUi));
			expect(Object.keys(catalog.commonUi)).toEqual(Object.keys(enCommonUi));
			expect(Object.keys(catalog.homeUi)).toEqual(Object.keys(enHomeUi));
			expect(shapeOf(catalog.pageUi)).toEqual(shapeOf(enPageUi));
			expect(translationsFor(catalog.locale)).toMatchObject({
				surveyUi: catalog.surveyUi,
				surveyQuestions: catalog.questions,
				adminUi: catalog.adminUi,
				commonUi: catalog.commonUi,
				homeUi: catalog.homeUi,
				pageUi: catalog.pageUi
			});
		}
	});
});

describe('locale content', () => {
	it('contains human-facing Portuguese values', () => {
		expect(ptSurveyUi.startSurvey).toBe('Iniciar pesquisa');
		expect(ptAdminUi.pageTitle).toBe('Área de administração');
		expect(ptHomeUi.pageTitle).toBe('State of Software Architecture Survey');
		expect(ptHomeUi.takeSurvey).toBe('Responder à pesquisa');
		expect(ptSurveyUi.startSurvey).not.toBe(enSurveyUi.startSurvey);
		expect(ptHomeUi.takeSurvey).not.toBe(enHomeUi.takeSurvey);
		expect(ptPageUi.about.lead).not.toBe(enPageUi.about.lead);
		expect(ptPageUi.contact.lead).not.toBe(enPageUi.contact.lead);
		expect(ptHomeUi.heroTitleLine1).toBe(enHomeUi.heroTitleLine1);
		expect(ptHomeUi.heroTitleLine2).toBe(enHomeUi.heroTitleLine2);
		expect(ptHomeUi.heroTitleLine3).toBe(enHomeUi.heroTitleLine3);
		expect(ptPageUi.about.title).toContain('arquitetura');
		expect(ptPageUi.auth.privacyNote).not.toBe(enPageUi.auth.privacyNote);
		expect(ptPageUi.about.pageDescription).toContain('State of Software Architecture');
		expect(ptPageUi.notFound.title).not.toBe(enPageUi.notFound.title);
		expect(ptPageUi.notFound.returnHome).not.toBe(enPageUi.notFound.returnHome);
	});

	it('provides the survey language notice in every active locale', () => {
		for (const notice of [enSurveyUi.questionsLanguageNotice, ptSurveyUi.questionsLanguageNotice, esSurveyUi.questionsLanguageNotice, ukSurveyUi.questionsLanguageNotice]) {
			expect(notice).toEqual(expect.any(String));
			expect(notice.trim()).not.toBe('');
		}
		expect(ptSurveyUi.questionsLanguageNotice).not.toBe(enSurveyUi.questionsLanguageNotice);
		expect(esSurveyUi.questionsLanguageNotice).not.toBe(enSurveyUi.questionsLanguageNotice);
		expect(ukSurveyUi.questionsLanguageNotice).not.toBe(enSurveyUi.questionsLanguageNotice);
	});

	it('keeps preview invite controls available in every locale', () => {
		const inviteKeys = [
			'inviteEmailsLabel',
			'inviteEmailsDescription',
			'inviteEmailsRequired',
			'inviteEmailsInvalid',
			'inviteExpiryLabel',
			'inviteGenerate',
			'inviteGenerating',
			'inviteGeneratedSummary',
			'inviteResultsTitle',
			'inviteExpiresAt',
			'inviteStatusSent',
			'inviteStatusFailed',
			'inviteStatusUnavailable',
			'inviteCopy',
			'inviteCopied',
			'inviteCopyFailure',
			'inviteDeliveryFailure'
		] as const;
		for (const catalog of [ptAdminUi, esAdminUi, ukAdminUi]) {
			for (const key of inviteKeys) {
				expect(catalog[key]).toEqual(expect.any(String));
				expect(catalog[key].trim()).not.toBe('');
			}
		}
	});

	it('contains human-facing Spanish and Ukrainian values while preserving the survey title', () => {
		expect(esSurveyUi.startSurvey).not.toBe(enSurveyUi.startSurvey);
		expect(esHomeUi.pageTitle).toBe('State of Software Architecture Survey');
		expect(esHomeUi.takeSurvey).not.toBe(enHomeUi.takeSurvey);
		expect(esHomeUi.heroTitleLine1).toBe(enHomeUi.heroTitleLine1);
		expect(esHomeUi.heroTitleLine2).toBe(enHomeUi.heroTitleLine2);
		expect(esHomeUi.heroTitleLine3).toBe(enHomeUi.heroTitleLine3);
		expect(ukSurveyUi.startSurvey).not.toBe(enSurveyUi.startSurvey);
		expect(ukHomeUi.pageTitle).toBe('State of Software Architecture Survey');
		expect(ukHomeUi.takeSurvey).not.toBe(enHomeUi.takeSurvey);
		expect(ukHomeUi.heroTitleLine1).toBe(enHomeUi.heroTitleLine1);
		expect(ukHomeUi.heroTitleLine2).toBe(enHomeUi.heroTitleLine2);
		expect(ukHomeUi.heroTitleLine3).toBe(enHomeUi.heroTitleLine3);

		for (const catalog of [
			{ surveyUi: ptSurveyUi, adminUi: ptAdminUi, commonUi: ptCommonUi },
			{ surveyUi: esSurveyUi, adminUi: esAdminUi, commonUi: esCommonUi },
			{ surveyUi: ukSurveyUi, adminUi: ukAdminUi, commonUi: ukCommonUi }
		]) {
			expect(catalog.surveyUi.brand).toBe(enSurveyUi.brand);
			expect(catalog.adminUi.productName).toBe(enAdminUi.productName);
			expect(catalog.commonUi.brandName).toBe(enCommonUi.brandName);
			expect(catalog.commonUi.brandHomeLabel).toContain(enCommonUi.brandName);
			expect(catalog.commonUi.privacyDescription).toContain(enCommonUi.brandName);
		}
	});
});
