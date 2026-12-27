import { sentrySvelteKit } from '@sentry/sveltekit/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sentrySvelteKit({ autoUploadSourceMaps: Boolean(process.env.SENTRY_AUTH_TOKEN) }),
		sveltekit({
			adapter: adapter(),
			tracing: { server: true },
			version: { pollInterval: 60_000 },
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		})
	],
	test: {
		projects: [
			{
				extends: true,
				plugins: [svelteTesting({ resolveBrowser: false })],
				test: {
					name: 'server',
					include: ['src/**/*.test.ts'],
					exclude: ['src/lib/components/**/*.test.ts']
				}
			},
			{
				extends: true,
				plugins: [svelteTesting({ resolveBrowser: true })],
				test: {
					name: 'component',
					include: ['src/lib/components/**/*.test.ts']
				}
			}
		]
	}
});
