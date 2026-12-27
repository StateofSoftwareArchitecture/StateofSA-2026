import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const changelogPath = resolve(root, 'CHANGELOG.md');
const generated = execFileSync('git-cliff', ['--config', 'cliff.toml', '--output', '-'], {
	cwd: root,
	encoding: 'utf8'
});

if (!/^# Changelog[\s\S]*^## \[Unreleased\]/m.test(generated)) {
	throw new Error('git-cliff did not generate an Unreleased section at the top of CHANGELOG.md');
}

const current = readFileSync(changelogPath, 'utf8');
if (current !== generated) writeFileSync(changelogPath, generated);
