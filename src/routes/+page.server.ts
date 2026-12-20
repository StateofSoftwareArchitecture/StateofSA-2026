import type { PageServerLoad } from './$types';
import { getDatabase } from '../lib/server/mongodb';
import { defaultSurveyId } from '../lib/server/admin-documents';
import { normalizeSponsors } from '../lib/sponsors';
import { publishedSurveyStatuses, resolveSurveyAvailability } from '../lib/server/survey-availability';

const forthcomingSurveyStatuses = ['draft', 'forthcoming'] as const;
const latestRecordSortDirection = -1;

export const prerender = false;

export const load: PageServerLoad = async () => {
	try {
		const database = await getDatabase();
		const published = await database.collection('surveys').findOne(
			{ id: defaultSurveyId, status: { $in: publishedSurveyStatuses } },
			{ sort: { updatedAt: latestRecordSortDirection } }
		);
		if (published) {
			return {
				surveyStatus: resolveSurveyAvailability({
					status: published.status,
					expectedLaunchDate: published.expectedLaunchDate
				}),
				sponsors: normalizeSponsors(published.sponsors)
			};
		}

		const forthcoming = await database.collection('surveys').findOne(
			{ id: defaultSurveyId, status: { $in: forthcomingSurveyStatuses } },
			{ sort: { updatedAt: latestRecordSortDirection } }
		);
		return {
			surveyStatus: resolveSurveyAvailability(forthcoming ? {
				status: forthcoming.status,
				expectedLaunchDate: forthcoming.expectedLaunchDate
			} : null),
			sponsors: normalizeSponsors(forthcoming?.sponsors)
		};
	} catch {
		return { surveyStatus: 'unavailable' as const, sponsors: normalizeSponsors(undefined) };
	}
};
