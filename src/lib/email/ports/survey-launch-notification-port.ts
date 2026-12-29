import type { LaunchNotificationResult } from '../types';

export interface SurveyLaunchNotificationPort {
	dispatch(surveyId: string, publicationVersion: number, surveyTitle: string): Promise<LaunchNotificationResult>;
}
