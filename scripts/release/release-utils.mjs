const RELEASE_BRANCH_PATTERN = /^release\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseReleaseBranch(branchName) {
	const match = RELEASE_BRANCH_PATTERN.exec(branchName);
	if (!match) return null;

	const version = `${match[1]}.${match[2]}.${match[3]}`;
	return { version, tag: `v${version}` };
}

export function assertMatchingVersion(branchName, packageVersion) {
	const release = parseReleaseBranch(branchName);
	if (!release) {
		throw new Error(`Release branch must match release/vX.Y.Z; received ${branchName}`);
	}

	if (packageVersion !== release.version) {
		throw new Error(
			`package.json version ${packageVersion} does not match release branch version ${release.version}`
		);
	}

	return release;
}

export function prepareVersionedChangelog(changelog, version) {
	const heading = '## [Unreleased]';
	const headingIndex = changelog.indexOf(heading);
	if (headingIndex === -1) {
		throw new Error('CHANGELOG.md does not contain an Unreleased section');
	}

	const contentStart = headingIndex + heading.length;
	const contentAfterHeading = changelog.slice(contentStart);
	const nextSection = /\r?\n## \[[^\]]+\]/.exec(contentAfterHeading);
	const unreleasedBody = (nextSection ? contentAfterHeading.slice(0, nextSection.index) : contentAfterHeading).trim();
	const publishedSections = nextSection ? contentAfterHeading.slice(nextSection.index).trimStart() : '';
	const prefix = changelog.slice(0, headingIndex).trimEnd();
	const releasedBody = unreleasedBody ? `${unreleasedBody}\n\n` : '';

	return `${prefix}\n\n## [Unreleased]\n\n## [${version}]\n\n${releasedBody}${publishedSections}`.replace(/\s*$/, '\n');
}
