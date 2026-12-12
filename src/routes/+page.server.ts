import type { PageServerLoad } from './$types';
import { getDatabase } from '../lib/server/mongodb';
import { resolveSurveyAvailability } from '../lib/server/survey-availability';

export const prerender = false;

export const load: PageServerLoad = async () => {
	try {
		const database = await getDatabase();
		const published = await database.collection('surveys').findOne(
			{ status: { $in: ['published', 'active'] } },
			{ sort: { updatedAt: -1 } }
		);
		if (published) {
			return {
				surveyStatus: resolveSurveyAvailability({
					status: published.status,
					expectedLaunchDate: published.expectedLaunchDate
				})
			};
		}

		const forthcoming = await database.collection('surveys').findOne(
			{ status: { $in: ['draft', 'forthcoming'] } },
			{ sort: { updatedAt: -1 } }
		);
		return {
			surveyStatus: resolveSurveyAvailability(forthcoming ? {
				status: forthcoming.status,
				expectedLaunchDate: forthcoming.expectedLaunchDate
			} : null)
		};
	} catch {
		return { surveyStatus: 'unavailable' as const };
	}
};
