import { describe, expect, it } from 'vitest';
import { adminUi as enAdminUi, commonUi as enCommonUi, homeUi as enHomeUi, surveyQuestions as enQuestions, surveyUi as enSurveyUi } from './en';
import { adminUi as esAdminUi, commonUi as esCommonUi, homeUi as esHomeUi, surveyQuestions as esQuestions, surveyUi as esSurveyUi } from './es';
import { adminUi as ptAdminUi, commonUi as ptCommonUi, homeUi as ptHomeUi, surveyQuestions as ptQuestions, surveyUi as ptSurveyUi } from './pt-br';
import { adminUi as ukAdminUi, commonUi as ukCommonUi, homeUi as ukHomeUi, surveyQuestions as ukQuestions, surveyUi as ukSurveyUi } from './uk-UA';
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
		expect(Object.keys(ptSurveyUi)).toEqual(Object.keys(enSurveyUi));
		expect(ptQuestions).toHaveLength(enQuestions.length);
		expect(ptQuestions.map(({ id }) => id)).toEqual(enQuestions.map(({ id }) => id));
		expect(shapeOf(ptQuestions)).toEqual(shapeOf(enQuestions));
		expect(Object.keys(ptAdminUi)).toEqual(Object.keys(enAdminUi));
		expect(Object.keys(ptCommonUi)).toEqual(Object.keys(enCommonUi));
		expect(Object.keys(ptHomeUi)).toEqual(Object.keys(enHomeUi));
		expect(translationsFor('pt-BR')).toMatchObject({ surveyUi: ptSurveyUi, surveyQuestions: ptQuestions, adminUi: ptAdminUi, commonUi: ptCommonUi, homeUi: ptHomeUi });
	});
		expect(Object.keys(esSurveyUi)).toEqual(Object.keys(enSurveyUi));
		expect(esQuestions).toHaveLength(enQuestions.length);
		expect(shapeOf(esQuestions)).toEqual(shapeOf(enQuestions));
		expect(Object.keys(esAdminUi)).toEqual(Object.keys(enAdminUi));
		expect(Object.keys(esCommonUi)).toEqual(Object.keys(enCommonUi));
		expect(Object.keys(esHomeUi)).toEqual(Object.keys(enHomeUi));
		expect(translationsFor('es')).toMatchObject({ surveyUi: esSurveyUi, surveyQuestions: esQuestions, adminUi: esAdminUi, commonUi: esCommonUi, homeUi: esHomeUi });

		expect(Object.keys(ukSurveyUi)).toEqual(Object.keys(enSurveyUi));
		expect(ukQuestions).toHaveLength(enQuestions.length);
		expect(shapeOf(ukQuestions)).toEqual(shapeOf(enQuestions));
		expect(Object.keys(ukAdminUi)).toEqual(Object.keys(enAdminUi));
		expect(Object.keys(ukCommonUi)).toEqual(Object.keys(enCommonUi));
		expect(Object.keys(ukHomeUi)).toEqual(Object.keys(enHomeUi));
		expect(translationsFor('uk-UA')).toMatchObject({ surveyUi: ukSurveyUi, surveyQuestions: ukQuestions, adminUi: ukAdminUi, commonUi: ukCommonUi, homeUi: ukHomeUi });

	it('contains human-facing Portuguese values', () => {
		expect(ptSurveyUi.startSurvey).toBe('Iniciar pesquisa');
		expect(ptAdminUi.pageTitle).toBe('Área de administração');
		expect(ptHomeUi.pageTitle).toBe('State of Software Architecture Survey');
		expect(ptHomeUi.takeSurvey).toBe('Responder à pesquisa');
		expect(ptSurveyUi.startSurvey).not.toBe(enSurveyUi.startSurvey);
		expect(ptHomeUi.takeSurvey).not.toBe(enHomeUi.takeSurvey);
		expect(ptHomeUi.heroTitleLine1).toBe(enHomeUi.heroTitleLine1);
		expect(ptHomeUi.heroTitleLine2).toBe(enHomeUi.heroTitleLine2);
		expect(ptHomeUi.heroTitleLine3).toBe(enHomeUi.heroTitleLine3);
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
