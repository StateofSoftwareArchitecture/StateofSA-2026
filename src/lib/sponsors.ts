export type Sponsor = {
	id: string;
	name: string;
	href: string;
	imageUrl?: string;
	imageAlt: string;
};

export const defaultSponsors: Sponsor[] = [
	{
		id: 'icepanel',
		name: 'IcePanel',
		href: 'https://icepanel.io/',
		imageUrl: '/icepanel_logo.png',
		imageAlt: 'Icepanel sponsorship'
	}
];

function isSafeHref(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === 'https:' || url.protocol === 'http:';
	} catch {
		return false;
	}
}

function isSafeImageUrl(value: string): boolean {
	return (value.startsWith('/') && !value.startsWith('//')) || isSafeHref(value);
}

function stringField(record: Record<string, unknown>, key: string): string {
	const value = record[key];
	return typeof value === 'string' ? value.trim() : '';
}

function sponsorFromRecord(record: Record<string, unknown>, index: number): Sponsor | null {
	const name = stringField(record, 'name');
	const href = stringField(record, 'href');
	const imageUrl = stringField(record, 'imageUrl');
	const imageAlt = stringField(record, 'imageAlt');
	const idValue = stringField(record, 'id');
	if (!name || !isSafeHref(href) || (imageUrl && !isSafeImageUrl(imageUrl))) return null;
	return {
		id: idValue || `sponsor-${index + 1}`,
		name,
		href,
		...(imageUrl ? { imageUrl } : {}),
		imageAlt: imageAlt || `${name} sponsorship`
	};
}

export function parseSponsors(value: unknown): { sponsors: Sponsor[] } | { error: string } {
	if (!Array.isArray(value)) return { error: 'Sponsors must be an array' };
	if (value.length > 12) return { error: 'A maximum of 12 sponsors is supported' };
	const sponsors: Sponsor[] = [];
	const ids = new Set<string>();
	for (const [index, item] of value.entries()) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return { error: `Sponsor ${index + 1} is invalid` };
		const sponsor = sponsorFromRecord(item as Record<string, unknown>, index);
		if (!sponsor) return { error: `Sponsor ${index + 1} must have a valid name, HTTP(S) link, and image URL` };
		if (ids.has(sponsor.id)) return { error: `Sponsor IDs must be unique: ${sponsor.id}` };
		ids.add(sponsor.id);
		sponsors.push(sponsor);
	}
	return { sponsors };
}

export function normalizeSponsors(value: unknown): Sponsor[] {
	if (value === undefined) return defaultSponsors.map((sponsor) => ({ ...sponsor }));
	const parsed = parseSponsors(value);
	return 'sponsors' in parsed ? parsed.sponsors : [];
}
