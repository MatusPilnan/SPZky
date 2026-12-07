<script lang="ts">
	// Plate scanner spike (phase 11, step 1 in docs/PLAN.md): measures how well and how fast the
	// on-device OCR models read real plates on a phone. Dev server only; English only.
	import { dev } from '$app/env';
	import { onDestroy } from 'svelte';
	import { ocrModels, type OcrModel } from '#lib/scanner/models.js';
	import { charAccuracy, type OcrReading, type Rect } from '#lib/scanner/ocr.js';
	import type { OcrSession } from '#lib/scanner/runtime.js';
	import { detectPlate, type Detection } from '#lib/plates/detect.js';

	interface ModelResult {
		reading: OcrReading;
		firstMs: number;
		/** Median of the warm runs after the first. */
		warmMs: number;
		detections: Detection[];
	}
	interface LogEntry {
		photo: string;
		expected: string;
		model: string;
		read: string;
		exact: boolean;
		charAcc: number;
		minProb: number;
		region: string;
		firstMs: number;
		warmMs: number;
		detected: string;
	}

	const WARM_RUNS = 5;
	const LOG_KEY = 'lab.scanner.log';

	let sessions = $state.raw<OcrSession[]>([]);
	let loading = $state(false);
	let error = $state('');

	let photos = $state.raw<File[]>([]);
	let index = $state(0);
	let bitmap = $state.raw<ImageBitmap | null>(null);
	let canvas = $state<HTMLCanvasElement>();
	let crop = $state<Rect | null>(null);
	let results = $state.raw<Record<string, ModelResult>>({});
	let expected = $state('');
	let running = $state(false);
	let log = $state<LogEntry[]>(readLog());

	function readLog(): LogEntry[] {
		try {
			return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
		} catch {
			return [];
		}
	}
	$effect(() => {
		try {
			localStorage.setItem(LOG_KEY, JSON.stringify(log));
		} catch {
			// Private mode: the log just isn't kept.
		}
	});

	async function loadModels() {
		loading = true;
		error = '';
		try {
			// import.meta.env.DEV is a build-time constant, so production builds drop this import
			// and onnxruntime-web (with its ~10 MB .wasm) never lands in build/.
			if (!import.meta.env.DEV) throw new Error('Development server only');
			const { loadOcr } = import.meta.env.DEV
				? await import('#lib/scanner/runtime.js')
				: (undefined as never);
			const loaded: OcrSession[] = [];
			for (const m of ocrModels) loaded.push(await loadOcr(m));
			sessions = loaded;
		} catch (e) {
			error = String(e);
		} finally {
			loading = false;
		}
	}

	onDestroy(() => {
		for (const s of sessions) void s.dispose();
		bitmap?.close();
	});

	function pickPhotos(e: Event) {
		const files = [...((e.currentTarget as HTMLInputElement).files ?? [])];
		if (!files.length) return;
		photos = files;
		void showPhoto(0);
	}

	async function showPhoto(i: number) {
		index = i;
		results = {};
		expected = '';
		bitmap?.close();
		bitmap = await createImageBitmap(photos[i], { imageOrientation: 'from-image' });
		// Default frame: a plate-shaped box in the middle; drag on the photo to replace it.
		const w = bitmap.width * 0.5;
		const h = Math.min(w / 4.5, bitmap.height * 0.3);
		crop = { x: (bitmap.width - w) / 2, y: (bitmap.height - h) / 2, width: w, height: h };
	}

	$effect(() => {
		if (!canvas || !bitmap) return;
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
	});

	// Dragging a new crop rectangle (in image pixels).
	let dragFrom: { x: number; y: number } | null = null;
	function toImage(e: PointerEvent) {
		const box = canvas!.getBoundingClientRect();
		const sx = bitmap!.width / box.width;
		const sy = bitmap!.height / box.height;
		return {
			x: Math.max(0, Math.min(bitmap!.width, (e.clientX - box.left) * sx)),
			y: Math.max(0, Math.min(bitmap!.height, (e.clientY - box.top) * sy))
		};
	}
	function dragStart(e: PointerEvent) {
		if (!bitmap) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragFrom = toImage(e);
	}
	function dragMove(e: PointerEvent) {
		if (!dragFrom) return;
		const p = toImage(e);
		const next = {
			x: Math.min(dragFrom.x, p.x),
			y: Math.min(dragFrom.y, p.y),
			width: Math.abs(p.x - dragFrom.x),
			height: Math.abs(p.y - dragFrom.y)
		};
		// Ignore taps and tiny jitters so a tap doesn't wipe the frame.
		if (next.width > 8 && next.height > 4) crop = next;
	}
	function dragEnd() {
		if (dragFrom) results = {};
		dragFrom = null;
	}

	const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

	async function readPlate() {
		if (!bitmap || !crop) return;
		running = true;
		const next: Record<string, ModelResult> = {};
		for (const s of sessions) {
			const first = await s.read(bitmap, crop);
			const warm: number[] = [];
			for (let i = 0; i < WARM_RUNS; i++) warm.push((await s.read(bitmap, crop)).ms);
			next[s.model.id] = {
				reading: first.reading,
				firstMs: first.ms,
				warmMs: median(warm),
				detections: detectPlate(first.reading.text)
			};
		}
		results = next;
		running = false;
	}

	function describe(d: Detection) {
		return d.type === 'region' ? `${d.collectionId} ${d.regionCode}` : `${d.collectionId} (${d.format})`;
	}

	function saveResult() {
		const exp = expected.trim();
		if (!exp) return;
		const entries = ocrModels
			.filter((m) => results[m.id])
			.map((m: OcrModel): LogEntry => {
				const r = results[m.id];
				const acc = charAccuracy(r.reading.text, exp);
				return {
					photo: photos[index]?.name ?? '',
					expected: exp,
					model: m.id,
					read: r.reading.text,
					exact: acc === 1,
					charAcc: acc,
					minProb: r.reading.minProb,
					region: r.reading.region ? `${r.reading.region.name} ${(r.reading.region.prob * 100).toFixed(0)}%` : '',
					firstMs: Math.round(r.firstMs),
					warmMs: Math.round(r.warmMs),
					detected: r.detections[0] ? describe(r.detections[0]) : ''
				};
			});
		log = [...log, ...entries];
		if (index + 1 < photos.length) void showPhoto(index + 1);
	}

	const summary = $derived(
		ocrModels.map((m) => {
			const rows = log.filter((e) => e.model === m.id);
			return {
				model: m,
				n: rows.length,
				exact: rows.filter((e) => e.exact).length,
				charAcc: rows.length ? rows.reduce((s, e) => s + e.charAcc, 0) / rows.length : 0,
				warmMs: rows.length ? median(rows.map((e) => e.warmMs)) : 0,
				detected: rows.filter((e) => e.detected).length
			};
		})
	);

	async function copyLog() {
		const cols = Object.keys(log[0] ?? {}) as (keyof LogEntry)[];
		const tsv = [cols.join('\t'), ...log.map((e) => cols.map((c) => String(e[c])).join('\t'))].join('\n');
		const env = `${navigator.userAgent}\ncores: ${navigator.hardwareConcurrency}\n\n`;
		try {
			// Needs a secure context: not available on http://<LAN IP> of the dev server.
			await navigator.clipboard.writeText(env + tsv);
			copied = 'Copied.';
		} catch {
			copied = env + tsv;
		}
	}
	/** "Copied." or, without clipboard access, the text to copy by hand. */
	let copied = $state('');

	function clearLog() {
		if (confirm(`Delete ${log.length} logged results?`)) log = [];
	}

	const pct = (x: number) => `${(x * 100).toFixed(0)} %`;
</script>

<h1>Plate scanner lab</h1>

{#if !dev}
	<p class="muted">This page only works on the development server.</p>
{:else}
	<p class="muted">
		Spike for phase 11: reads a plate on this device with the fast-plate-ocr models. Take or pick photos,
		drag a box tightly around the plate, read, then type the real plate and save the result.
	</p>

	<section class="card">
		<h2>1. Models</h2>
		{#if sessions.length}
			<ul>
				{#each sessions as s (s.model.id)}
					<li>{s.model.id} ({s.model.sizeMb} MB): loaded in {Math.round(s.loadMs)} ms</li>
				{/each}
			</ul>
		{:else}
			<button class="btn primary" onclick={loadModels} disabled={loading}>
				{loading ? 'Loading…' : `Load ${ocrModels.length} models`}
			</button>
		{/if}
		{#if error}<p class="error">{error}</p>{/if}
	</section>

	<section class="card">
		<h2>2. Photo</h2>
		<input type="file" accept="image/*" multiple onchange={pickPhotos} />
		{#if photos.length > 1}
			<p class="muted">
				Photo {index + 1} of {photos.length}
				<button class="btn" disabled={index === 0} onclick={() => showPhoto(index - 1)}>‹</button>
				<button class="btn" disabled={index + 1 >= photos.length} onclick={() => showPhoto(index + 1)}>›</button>
			</p>
		{/if}
		{#if bitmap}
			<div
				class="photo"
				role="presentation"
				onpointerdown={dragStart}
				onpointermove={dragMove}
				onpointerup={dragEnd}
				onpointercancel={dragEnd}
			>
				<canvas bind:this={canvas}></canvas>
				{#if crop}
					<div
						class="crop"
						style:left="{(crop.x / bitmap.width) * 100}%"
						style:top="{(crop.y / bitmap.height) * 100}%"
						style:width="{(crop.width / bitmap.width) * 100}%"
						style:height="{(crop.height / bitmap.height) * 100}%"
					></div>
				{/if}
			</div>
		{/if}
	</section>

	{#if bitmap && crop}
		<section class="card">
			<h2>3. Read</h2>
			<button class="btn primary" onclick={readPlate} disabled={!sessions.length || running}>
				{running ? 'Reading…' : sessions.length ? 'Read plate' : 'Load the models first'}
			</button>
			{#each sessions as s (s.model.id)}
				{@const r = results[s.model.id]}
				{#if r}
					<div class="result">
						<div class="model">{s.model.id}</div>
						<div class="plate">
							{#each r.reading.text as ch, i (i)}
								<span class:unsure={r.reading.charProbs[i] < 0.8} title="{pct(r.reading.charProbs[i])}">{ch}</span>
							{:else}
								<span class="muted">(nothing)</span>
							{/each}
						</div>
						<div class="muted">
							min. confidence {pct(r.reading.minProb)}
							{#if r.reading.region}· country guess {r.reading.region.name} {pct(r.reading.region.prob)}{/if}
							· first {Math.round(r.firstMs)} ms, then {Math.round(r.warmMs)} ms
						</div>
						<div class="muted">
							App detects: {r.detections.length ? r.detections.map(describe).join(', ') : 'nothing'}
						</div>
					</div>
				{/if}
			{/each}

			{#if Object.keys(results).length}
				<label class="expected">
					Real plate
					<input bind:value={expected} autocapitalize="characters" autocomplete="off" placeholder="e.g. BA123XY" />
				</label>
				<button class="btn primary" onclick={saveResult} disabled={!expected.trim()}>
					Save result{index + 1 < photos.length ? ' and next photo' : ''}
				</button>
			{/if}
		</section>
	{/if}

	<section class="card">
		<h2>Results ({log.length / Math.max(1, ocrModels.length)} plates)</h2>
		<table>
			<thead>
				<tr><th>Model</th><th>Exact</th><th>Char. acc.</th><th>Detected</th><th>Median ms</th></tr>
			</thead>
			<tbody>
				{#each summary as s (s.model.id)}
					<tr>
						<td>{s.model.id}</td>
						<td>{s.n ? `${s.exact}/${s.n} (${pct(s.exact / s.n)})` : '–'}</td>
						<td>{s.n ? pct(s.charAcc) : '–'}</td>
						<td>{s.n ? `${s.detected}/${s.n}` : '–'}</td>
						<td>{s.n ? s.warmMs : '–'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p>
			<button class="btn" onclick={copyLog} disabled={!log.length}>Copy all results</button>
			<button class="btn danger" onclick={clearLog} disabled={!log.length}>Clear</button>
		</p>
		{#if copied === 'Copied.'}
			<p class="muted">Copied.</p>
		{:else if copied}
			<textarea class="copy" readonly rows="6" value={copied} onfocus={(e) => e.currentTarget.select()}></textarea>
		{/if}
	</section>
{/if}

<style>
	h2 {
		font-size: 1rem;
		margin: 0 0 0.5rem;
	}
	.card {
		margin-bottom: 1rem;
	}
	.photo {
		position: relative;
		margin-top: 0.5rem;
		touch-action: none;
		user-select: none;
	}
	.photo canvas {
		display: block;
		width: 100%;
		height: auto;
	}
	.crop {
		position: absolute;
		border: 2px solid var(--eu-yellow);
		box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.35);
		pointer-events: none;
	}
	.photo {
		overflow: hidden;
	}
	.result {
		margin-top: 0.75rem;
	}
	.model {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.plate {
		font-family: var(--font-plate);
		font-size: 1.8rem;
		letter-spacing: 0.08em;
	}
	.unsure {
		color: var(--danger);
		text-decoration: underline dotted;
	}
	.expected {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0.75rem 0 0.5rem;
	}
	.expected input {
		font-family: var(--font-plate);
		font-size: 1.2rem;
		text-transform: uppercase;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th,
	td {
		text-align: left;
		padding: 0.25rem;
		border-bottom: 1px solid var(--border);
	}
	.copy {
		width: 100%;
		font-family: monospace;
		font-size: 0.75rem;
	}
	.error {
		color: var(--danger);
	}
</style>
