import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	assertMatchingVersion,
	parseReleaseBranch,
	prepareVersionedChangelog
} from './release-utils.mjs';

describe('parseReleaseBranch', () => {
	it('parses a strict semver release branch', () => {
		assert.deepEqual(parseReleaseBranch('release/v1.2.3'), { version: '1.2.3', tag: 'v1.2.3' });
	});

	it('rejects non-release and non-semver branch names', () => {
		assert.equal(parseReleaseBranch('feature/v1.2.3'), null);
		assert.equal(parseReleaseBranch('release/v1.2'), null);
		assert.equal(parseReleaseBranch('release/v1.2.3-rc.1'), null);
	});
});

describe('assertMatchingVersion', () => {
	it('accepts a package version matching the release branch', () => {
		assert.doesNotThrow(() => assertMatchingVersion('release/v1.2.3', '1.2.3'));
	});

	it('rejects a package version that differs from the release branch', () => {
		assert.throws(
			() => assertMatchingVersion('release/v1.2.3', '1.2.4'),
			/package\.json version 1\.2\.4 does not match release branch version 1\.2\.3/
		);
	});
});

describe('prepareVersionedChangelog', () => {
	it('moves the unreleased section to the released version and starts a new unreleased section', () => {
		const changelog = '# Changelog\n\n## [Unreleased]\n\n### Features\n\n- Add release automation\n\n## [0.9.0]\n\n- Previous release\n';

		assert.equal(
			prepareVersionedChangelog(changelog, '0.10.0'),
			'# Changelog\n\n## [Unreleased]\n\n## [0.10.0]\n\n### Features\n\n- Add release automation\n\n## [0.9.0]\n\n- Previous release\n'
		);
	});

	it('fails when no unreleased section exists', () => {
		assert.throws(
			() => prepareVersionedChangelog('# Changelog\n\n## [0.9.0]\n', '0.10.0'),
			/CHANGELOG\.md does not contain an Unreleased section/
		);
	});
});
