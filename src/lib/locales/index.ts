import { adminUi as enAdminUi, commonUi as enCommonUi, homeUi as enHomeUi, pageUi as enPageUi, surveyQuestions as enSurveyQuestions, surveyUi as enSurveyUi } from './en';
import { adminUi as esAdminUi, commonUi as esCommonUi, homeUi as esHomeUi, pageUi as esPageUi, surveyQuestions as esSurveyQuestions, surveyUi as esSurveyUi } from './es';
import { adminUi as ptAdminUi, commonUi as ptCommonUi, homeUi as ptHomeUi, pageUi as ptPageUi, surveyQuestions as ptSurveyQuestions, surveyUi as ptSurveyUi } from './pt-br';
import { adminUi as ukAdminUi, commonUi as ukCommonUi, homeUi as ukHomeUi, pageUi as ukPageUi, surveyQuestions as ukSurveyQuestions, surveyUi as ukSurveyUi } from './uk-UA';

export type Locale = 'en' | 'pt-BR' | 'es' | 'uk-UA';

export const supportedLocales = ['en', 'pt-BR', 'es', 'uk-UA'] as const satisfies readonly Locale[];
export const localeLabels: Record<Locale, string> = {
	en: 'EN',
	'pt-BR': 'PT-BR',
	es: 'ES',
	'uk-UA': 'UK-UA'
};
export const localeCookieName = 'stateofsa-locale';

export function parseLocale(value: string | undefined): Locale {
	if (value === 'pt-BR' || value === 'es' || value === 'uk-UA') return value;
	return 'en';
}

export function translationsFor(locale: Locale) {
	if (locale === 'pt-BR') return { surveyUi: ptSurveyUi, surveyQuestions: ptSurveyQuestions, adminUi: ptAdminUi, commonUi: ptCommonUi, homeUi: ptHomeUi, pageUi: ptPageUi };
if (locale === 'es') return { surveyUi: esSurveyUi, surveyQuestions: esSurveyQuestions, adminUi: esAdminUi, commonUi: esCommonUi, homeUi: esHomeUi, pageUi: esPageUi };
if (locale === 'uk-UA') return { surveyUi: ukSurveyUi, surveyQuestions: ukSurveyQuestions, adminUi: ukAdminUi, commonUi: ukCommonUi, homeUi: ukHomeUi, pageUi: ukPageUi };
return { surveyUi: enSurveyUi, surveyQuestions: enSurveyQuestions, adminUi: enAdminUi, commonUi: enCommonUi, homeUi: enHomeUi, pageUi: enPageUi };
}
