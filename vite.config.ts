import { readFileSync, statSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { parseChangelog } from './src/lib/changelog.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const version = pkg.version + (process.env.SMOKE_VERSION_SUFFIX ?? '');

/** PUBLIC_* settings from the environment (CI), else from .env / .env.local (local dev). */
const env = { ...loadEnv('', process.cwd(), 'PUBLIC_'), ...process.env };

/**
 * Sub-path the app is served from: "" locally, "/SPZky" on GitHub Pages
 * (set by CI from the repository name). Must start with "/" and have no trailing slash.
 */
const base = (process.env.BASE_PATH ?? '').replace(/\/+$/, '');
if (base && !base.startsWith('/')) throw new Error(`BASE_PATH must start with "/": ${base}`);
const scope = `${base}/`;

/**
 * Dev server only: the plate scanner spike (/lab/scanner, phase 11) loads onnxruntime-web's
 * WASM files from <base>/lab/ort/ and the OCR models (npm run lab:models) from
 * <base>/lab/models/. Production builds contain neither.
 */
function labFiles(): Plugin {
	const roots: Record<string, URL> = {
		ort: new URL('./node_modules/onnxruntime-web/dist/', import.meta.url),
		models: new URL('./.ocr-models/', import.meta.url)
	};
	const types: Record<string, string> = { '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
	return {
		name: 'lab-files',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use(`${base}/lab`, (req, res, next) => {
				const [, root, name] = /^\/(ort|models)\/([\w.-]+)$/.exec((req.url ?? '').split('?')[0]) ?? [];
				if (!root) return next();
				try {
					const body = readFileSync(new URL(name, roots[root]));
					res.setHeader('Content-Type', types[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream');
					res.end(body);
				} catch {
					res.statusCode = 404;
					res.end(`Not found: ${name}${root === 'models' ? ' (run npm run lab:models)' : ''}`);
				}
			});
		}
	};
}

/**
 * Plate scanner (phase 11): the OCR model and onnxruntime-web's WASM, served from our own
 * site at <base>/scanner/… (dev server and build). Not precached (.onnx/.wasm aren't in
 * the precache patterns): the scanner downloads them on first use into Cache Storage
 * (src/lib/scanner/assets.ts). Names carry a version, so an update is a new file.
 */
const ortVersion = JSON.parse(
	readFileSync(new URL('./node_modules/onnxruntime-web/package.json', import.meta.url), 'utf-8')
).version as string;
/** The pinned model (models/models.json; switch with npm run model:update). */
const scannerModel = JSON.parse(readFileSync(new URL('./models/models.json', import.meta.url), 'utf-8')).model
	.file as string;
const scannerSources: Record<string, URL> = {
	[`scanner/${scannerModel}`]: new URL(`./models/${scannerModel}`, import.meta.url),
	[`scanner/ort-${ortVersion}.wasm`]: new URL(
		'./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
		import.meta.url
	)
};
const scannerManifest = Object.entries(scannerSources).map(([path, src]) => ({
	path,
	bytes: statSync(src).size
}));

function scannerFiles(): Plugin {
	return {
		name: 'scanner-files',
		configureServer(server) {
			server.middlewares.use(`${base}/scanner`, (req, res, next) => {
				const src = scannerSources[`scanner${(req.url ?? '').split('?')[0]}`];
				if (!src) return next();
				res.setHeader('Content-Type', src.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
				res.end(readFileSync(src));
			});
		},
		generateBundle(_options, bundle) {
			if (this.environment?.name !== 'client') return;
			const sources = Object.entries(scannerSources).map(([fileName, src]) => ({ fileName, bytes: readFileSync(src) }));
			for (const { fileName, bytes } of sources) this.emitFile({ type: 'asset', fileName, source: bytes });
			// onnxruntime-web refers to its WASM via new URL(…, import.meta.url), so Vite copies
			// it next to the worker too. The worker always passes the cached file as
			// `wasmBinary`, so that 15 MB copy is never loaded: drop it (only if identical).
			const wasm = sources.find((s) => s.fileName.endsWith('.wasm'))!.bytes;
			for (const [name, out] of Object.entries(bundle)) {
				if (out.type === 'asset' && name.endsWith('.wasm') && !name.startsWith('scanner/')) {
					if (Buffer.from(out.source as Uint8Array).equals(wasm)) delete bundle[name];
				}
			}
		}
	};
}

/**
 * Serves CHANGELOG.md as changelog.json (last 20 versions) for the update dialog's
 * "What's new". Not precached (only js/css/html/images are), so an installed app always
 * fetches the newly deployed one. The smoke test's fake release gets a fake entry.
 */
function changelogJson(): Plugin {
	const json = () => {
		const entries = parseChangelog(readFileSync(new URL('./CHANGELOG.md', import.meta.url), 'utf-8'));
		if (version !== pkg.version) entries.unshift({ version, date: '', items: ['Smoke test release'] });
		return JSON.stringify(entries.slice(0, 20));
	};
	return {
		name: 'changelog-json',
		configureServer(server) {
			server.middlewares.use(`${base}/changelog.json`, (_req, res) => {
				res.setHeader('Content-Type', 'application/json');
				res.end(json());
			});
		},
		generateBundle() {
			// Client build only (SvelteKit copies its output to build/).
			if (this.environment?.name !== 'client') return;
			this.emitFile({ type: 'asset', fileName: 'changelog.json', source: json() });
		}
	};
}

export default defineConfig({
	define: {
		// SMOKE_VERSION_SUFFIX: the smoke test rebuilds with a suffix to simulate a new release.
		__APP_VERSION__: JSON.stringify(version),
		// For generated files outside static/ (changelog.json), which asset() can't type.
		__BASE_PATH__: JSON.stringify(base),
		// Sync backend (public values; row-level security protects the data). Empty
		// in local dev and forks: the app then works offline-only, without accounts.
		__SUPABASE_URL__: JSON.stringify(env.PUBLIC_SUPABASE_URL ?? ''),
		__SUPABASE_KEY__: JSON.stringify(env.PUBLIC_SUPABASE_KEY ?? ''),
		// Plate scanner files to download on first use: [{ path, bytes }].
		__SCANNER_FILES__: JSON.stringify(scannerManifest)
	},
	// Module workers: the scanner's OCR worker loads onnxruntime-web (code-split).
	worker: { format: 'es' },
	// Dev server: pre-bundle it at start, else the first scan makes Vite reload the page.
	optimizeDeps: { include: ['onnxruntime-web/wasm'] },
	plugins: [
		changelogJson(),
		scannerFiles(),
		labFiles(),
		withPwa(
			{
				// Every route is prerendered (ssr=false shells), so the build is a plain
				// static site that works on any host, and every page can be precached.
				adapter: adapter(),
				paths: { base: base as '' | `/${string}` }
			},
			{
				strategies: 'generateSW',
				registerType: 'prompt',
				injectRegister: false,
				manifest: {
					id: scope,
					name: 'ŠPZ-ky',
					short_name: 'ŠPZ-ky',
					description: 'Hunt license plates from every region.',
					lang: 'sk',
					start_url: scope,
					scope,
					display: 'standalone',
					orientation: 'portrait',
					theme_color: '#003399',
					background_color: '#f4f5f8',
					icons: [
						{ src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
						{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
						{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
						{
							src: 'maskable-icon-512x512.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						}
					]
				},
				// Static files, built assets and prerendered pages are precached by
				// the SvelteKit integration's defaults.
				generateSW: {
					// /sighting?id=… must hit the precached /sighting shell.
					ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^id$/]
				},
				devOptions: {
					enabled: false
				}
			}
		)
	]
});
