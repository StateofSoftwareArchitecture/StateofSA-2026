import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertMatchingVersion, prepareVersionedChangelog } from './release-utils.mjs';

const root = resolve(import.meta.dirname, '../..');
const packagePath = resolve(root, 'package.json');
const changelogPath = resolve(root, 'CHANGELOG.md');
const branchName =
	process.env.GITHUB_HEAD_REF ||
	execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim();
const packageVersion = JSON.parse(readFileSync(packagePath, 'utf8')).version;
const release = assertMatchingVersion(branchName, packageVersion);
const generated = execFileSync('git-cliff', ['--config', 'cliff.toml', '--output', '-'], {
	cwd: root,
	encoding: 'utf8'
});
const changelog = prepareVersionedChangelog(generated, release.version);
writeFileSync(changelogPath, changelog);

process.stdout.write(`${release.tag}\n`);
