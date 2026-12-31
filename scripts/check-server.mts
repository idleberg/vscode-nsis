#!/usr/bin/env node

/**
 * Guards against packaging a stale language server: `server/` is not tracked,
 * so bumping `nsisLspVersion` leaves the previously fetched binary in place.
 *
 * A missing binary is fine, that is the server-less build. CI is exempt: it
 * fetches the pinned version right before packaging, and mostly for platforms
 * it cannot execute.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.CI) {
	console.log('SKIP: CI packages the server version it has just fetched');
	process.exit(0);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { nsisLspVersion } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const binaries = ['nsis-lsp', 'nsis-lsp.exe'].map((name) => join(root, 'server', name)).filter(existsSync);

if (!binaries.length) {
	console.log('SKIP: no language server in server/, packaging without one');
}

for (const binary of binaries) {
	let version: string | undefined;

	try {
		// Prints "nsis-lsp x.y.z"
		version = execFileSync(binary, ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
			.trim()
			.split(' ')
			.pop();
	} catch (error) {
		// Only a failure to spawn means a foreign binary, one that ran and then
		// failed is broken.
		// ponytail: holds on macOS. Linux hands a foreign binary to
		// `/bin/sh` instead, so cross-packaging on a Linux desktop fails here. Have
		// fetch-server record the version it fetched if that is ever needed.
		if (!(error as NodeJS.ErrnoException).syscall?.startsWith('spawn')) {
			throw error;
		}

		console.warn(`SKIP: ${binary} cannot be executed on this machine, so its version was not checked`);
		continue;
	}

	if (version !== nsisLspVersion) {
		console.error(`FAIL: ${binary} is v${version}, but package.json pins nsisLspVersion to v${nsisLspVersion}.`);
		console.error('Run `pnpm run fetch:server` to update it.');
		process.exit(1);
	}

	console.log(`OK: bundling nsis-lsp v${version}`);
}
