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

	/** A photo is being decoded (large phone photos take a moment). */
	let opening = $state(false);
	let photoError = $state('');
	/**
	 * Only the latest request may show its photo: decoding takes longer for bigger photos, so
	 * with two quick taps the earlier photo could otherwise finish last and replace the later
	 * one while the counter already shows the later one.
	 */
	let showSeq = 0;
	async function showPhoto(i: number) {
		const seq = ++showSeq;
		index = i;
		results = {};
		expected = '';
		photoError = '';
		opening = true;
		let next: ImageBitmap | null = null;
		try {
			next = await createImageBitmap(photos[i], { imageOrientation: 'from-image' });
		} catch (e) {
			if (seq === showSeq) photoError = `Couldn't open ${photos[i]?.name ?? 'the photo'}: ${e}`;
		}
		if (seq !== showSeq) {
			next?.close();
			return;
		}
		opening = false;
		// The old photo is closed only once it's replaced (never while it's still shown or read).
		const old = bitmap;
		bitmap = next;
		old?.close();
		if (!next) {
			crop = null;
			return;
		}
		// Default frame: a plate-shaped box in the middle; adjust it on the photo.
		const w = next.width * 0.5;
		const h = Math.min(w / 4.5, next.height * 0.3);
		crop = { x: (next.width - w) / 2, y: (next.height - h) / 2, width: w, height: h };
	}

	$effect(() => {
		if (!canvas || !bitmap) return;
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
	});

	/*
	 * Adjusting the crop (all in image pixels): drag a corner or an edge to resize, inside the
	 * box to move it, outside to draw a new one. Hit areas are in screen pixels so the handles
	 * stay easy to grab with a finger on a large photo.
	 */
	const HIT_PX = 22;
	interface Edges {
		l: boolean;
		r: boolean;
		t: boolean;
		b: boolean;
	}
	type Drag =
		| { kind: 'new'; from: { x: number; y: number } }
		| { kind: 'move' | 'resize'; from: { x: number; y: number }; start: Rect; edges: Edges };
	let drag: Drag | null = null;
	/** What a press at the pointer would do; drives the cursor on desktop. */
	let hover = $state<string>('crosshair');

	function toImage(e: PointerEvent, clamp = true) {
		const box = canvas!.getBoundingClientRect();
		const x = ((e.clientX - box.left) * bitmap!.width) / box.width;
		const y = ((e.clientY - box.top) * bitmap!.height) / box.height;
		return clamp
			? { x: Math.max(0, Math.min(bitmap!.width, x)), y: Math.max(0, Math.min(bitmap!.height, y)) }
			: { x, y };
	}
	function hitTest(e: PointerEvent): { kind: 'new' } | { kind: 'move' | 'resize'; edges: Edges } {
		if (!crop) return { kind: 'new' };
		const p = toImage(e, false);
		const tol = (HIT_PX * bitmap!.width) / canvas!.getBoundingClientRect().width;
		const { x, y, width, height } = crop;
		const inX = p.x > x - tol && p.x < x + width + tol;
		const inY = p.y > y - tol && p.y < y + height + tol;
		if (!inX || !inY) return { kind: 'new' };
		// A small box: grab the nearer edge only, so a handle never covers the whole box.
		const tolX = Math.min(tol, width / 3);
		const tolY = Math.min(tol, height / 3);
		const edges = {
			l: Math.abs(p.x - x) < tolX,
			r: Math.abs(p.x - (x + width)) < tolX,
			t: Math.abs(p.y - y) < tolY,
			b: Math.abs(p.y - (y + height)) < tolY
		};
		if (edges.l || edges.r || edges.t || edges.b) return { kind: 'resize', edges };
		const inside = p.x > x && p.x < x + width && p.y > y && p.y < y + height;
		return inside ? { kind: 'move', edges } : { kind: 'new' };
	}
	function cursorOf(h: ReturnType<typeof hitTest>) {
		if (h.kind === 'new') return 'crosshair';
		if (h.kind === 'move') return 'move';
		const { l, r, t, b } = h.edges;
		if ((l && t) || (r && b)) return 'nwse-resize';
		if ((r && t) || (l && b)) return 'nesw-resize';
		return l || r ? 'ew-resize' : 'ns-resize';
	}

	function dragStart(e: PointerEvent) {
		if (!bitmap) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		const h = hitTest(e);
		const from = toImage(e);
		drag = h.kind === 'new' ? { kind: 'new', from } : { ...h, from, start: { ...crop! } };
	}
	function dragMove(e: PointerEvent) {
		if (!bitmap) return;
		if (!drag) {
			hover = cursorOf(hitTest(e));
			return;
		}
		const p = toImage(e);
		const W = bitmap.width;
		const H = bitmap.height;
		if (drag.kind === 'new') {
			const next = {
				x: Math.min(drag.from.x, p.x),
				y: Math.min(drag.from.y, p.y),
				width: Math.abs(p.x - drag.from.x),
				height: Math.abs(p.y - drag.from.y)
			};
			// Ignore taps and tiny jitters so a tap doesn't wipe the frame.
			if (next.width > 8 && next.height > 4) crop = next;
			return;
		}
		const dx = p.x - drag.from.x;
		const dy = p.y - drag.from.y;
		const s = drag.start;
		if (drag.kind === 'move') {
			crop = {
				...s,
				x: Math.max(0, Math.min(W - s.width, s.x + dx)),
				y: Math.max(0, Math.min(H - s.height, s.y + dy))
			};
			return;
		}
		// Resize: move the grabbed edges; dragging past the opposite edge flips the box.
		let l = s.x;
		let r = s.x + s.width;
		let t = s.y;
		let b = s.y + s.height;
		if (drag.edges.l) l = Math.max(0, Math.min(W, l + dx));
		if (drag.edges.r) r = Math.max(0, Math.min(W, r + dx));
		if (drag.edges.t) t = Math.max(0, Math.min(H, t + dy));
		if (drag.edges.b) b = Math.max(0, Math.min(H, b + dy));
		const next = { x: Math.min(l, r), y: Math.min(t, b), width: Math.abs(r - l), height: Math.abs(b - t) };
		if (next.width > 8 && next.height > 4) crop = next;
	}
	function dragEnd() {
		if (drag) results = {};
		drag = null;
	}

	const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

	async function readPlate() {
		if (!bitmap || !crop || opening || running) return;
		const source = bitmap;
		const box = { ...crop };
		running = true;
		error = '';
		try {
			// The models run on the main thread and block it: paint "Reading…" (disabled) first.
			await nextFrame();
			const next: Record<string, ModelResult> = {};
			for (const s of sessions) {
				const first = await s.read(source, box);
				const warm: number[] = [];
				for (let i = 0; i < WARM_RUNS; i++) warm.push((await s.read(source, box)).ms);
				next[s.model.id] = {
					reading: first.reading,
					firstMs: first.ms,
					warmMs: median(warm),
					detections: detectPlate(first.reading.text)
				};
			}
			// Only if the photo is still the one that was read.
			if (bitmap === source) results = next;
		} catch (e) {
			error = `Reading failed: ${e}`;
		} finally {
			// Taps made while the thread was blocked are handled now, while the button is still
			// disabled, instead of starting another reading right away.
			await nextFrame();
			running = false;
		}
	}

	/** Resolves after the browser has handled pending input and painted a frame. */
	const nextFrame = () =>
		new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

	/** "Correct": the model read the real plate, so save that reading as the real plate. */
	function markCorrect(text: string) {
		expected = text;
		// A plate already in the results only fills the field, so the duplicate warning shows.
		if (!duplicates.length) saveResult();
	}

	function describe(d: Detection) {
		return d.type === 'region' ? `${d.collectionId} ${d.regionCode}` : `${d.collectionId} (${d.format})`;
	}

	/** Plates compare without spaces, hyphens and case, like `charAccuracy`. */
	const plateKey = (s: string) => s.replace(/[\s-]/g, '').toUpperCase();
	/** Earlier saves of the typed plate (one per save, not per model). */
	const duplicates = $derived.by(() => {
		const key = plateKey(expected);
		if (!key) return [];
		return log.filter((e) => e.model === ocrModels[0].id && plateKey(e.expected) === key);
	});

	/** Shown after a save, so it's clear it worked even though the next photo opened. */
	let saved = $state<{ plate: string; photo: string; outcomes: string[]; next: string; replaced: number } | null>(
		null
	);

	function saveResult(replace = false) {
		const exp = expected.trim();
		if (!exp) return;
		const replaced = replace ? duplicates.length : 0;
		if (replace) log = log.filter((e) => plateKey(e.expected) !== plateKey(exp));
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
		const hasNext = index + 1 < photos.length;
		saved = {
			plate: exp.toUpperCase(),
			photo: photos[index]?.name ?? '',
			outcomes: entries.map(
				(e) => `${e.model}: ${e.exact ? 'exact' : `read ${e.read || '(nothing)'}, ${pct(e.charAcc)} of characters`}`
			),
			next: hasNext ? `Now photo ${index + 2} of ${photos.length}.` : 'That was the last photo.',
			replaced
		};
		if (hasNext) {
			void showPhoto(index + 1);
		} else {
			// Last photo: clear the form too, so the saved readings can't be saved twice by accident.
			results = {};
			expected = '';
		}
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
		<input type="file" accept="image/*" multiple onchange={pickPhotos} disabled={running} />
		{#if photos.length > 1}
			<p class="muted">
				Photo {index + 1} of {photos.length}
				<button class="btn" disabled={index === 0 || running} onclick={() => showPhoto(index - 1)}>‹</button>
				<button class="btn" disabled={index + 1 >= photos.length || running} onclick={() => showPhoto(index + 1)}
					>›</button
				>
				{#if opening}<span class="opening">Opening {photos[index]?.name}…</span>{/if}
			</p>
		{:else if opening}
			<p class="muted opening">Opening {photos[index]?.name}…</p>
		{/if}
		{#if photoError}<p class="error">{photoError}</p>{/if}
		{#if bitmap}
			<p class="muted hint">
				Drag the corners or edges to resize the box, inside it to move it, outside it to draw a new one.
			</p>
			<div
				class="photo"
				class:stale={opening}
				role="presentation"
				style:cursor={hover}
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
					>
						{#each ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as pos (pos)}
							<span class="handle {pos}"></span>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</section>

	{#if bitmap && crop}
		<section class="card">
			<h2>3. Read</h2>
			{#if saved}
				<div class="saved" role="status">
					<strong>✓ Saved {saved.plate}</strong>{saved.photo ? ` (${saved.photo})` : ''}{saved.replaced
						? `, replacing ${saved.replaced} earlier result${saved.replaced > 1 ? 's' : ''}`
						: ''}.
					<ul>
						{#each saved.outcomes as o (o)}<li>{o}</li>{/each}
					</ul>
					{saved.next}
				</div>
			{/if}
			<button class="btn primary" onclick={readPlate} disabled={!sessions.length || running || opening}>
				{running ? 'Reading…' : opening ? 'Opening photo…' : sessions.length ? 'Read plate' : 'Load the models first'}
			</button>
			{#each sessions as s (s.model.id)}
				{@const r = results[s.model.id]}
				{#if r}
					<div class="result">
						<div class="model">{s.model.id}</div>
						<div class="reading">
							<div class="plate">
								{#each r.reading.text as ch, i (i)}
									<span class:unsure={r.reading.charProbs[i] < 0.8} title="{pct(r.reading.charProbs[i])}">{ch}</span>
								{:else}
									<span class="muted">(nothing)</span>
								{/each}
							</div>
							{#if r.reading.text}
								<button
									class="btn correct"
									onclick={() => markCorrect(r.reading.text)}
									title="The real plate is {r.reading.text}: save it"
								>
									✓ Correct
								</button>
							{/if}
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
				{#if duplicates.length}
					<p class="warning" role="alert">
						⚠ {plateKey(expected)} is already in the results ({duplicates
							.map((d) => d.photo || 'no file name')
							.join(', ')}). Saving it again counts the plate twice in the summary.
					</p>
				{/if}
				<p class="actions">
					<button class="btn primary" onclick={() => saveResult()} disabled={!expected.trim()}>
						{duplicates.length ? 'Save anyway' : 'Save result'}{index + 1 < photos.length ? ' and next photo' : ''}
					</button>
					{#if duplicates.length}
						<button class="btn" onclick={() => saveResult(true)}>Replace earlier result</button>
					{/if}
				</p>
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
	/* Visual only: grabbing is hit-tested in screen pixels by the script (HIT_PX). */
	.handle {
		position: absolute;
		width: 12px;
		height: 12px;
		margin: -7px 0 0 -7px;
		border: 2px solid #000;
		border-radius: 3px;
		background: var(--eu-yellow);
	}
	.handle.nw,
	.handle.w,
	.handle.sw {
		left: 0;
	}
	.handle.n,
	.handle.s {
		left: 50%;
	}
	.handle.ne,
	.handle.e,
	.handle.se {
		left: 100%;
	}
	.handle.nw,
	.handle.n,
	.handle.ne {
		top: 0;
	}
	.handle.w,
	.handle.e {
		top: 50%;
	}
	.handle.sw,
	.handle.s,
	.handle.se {
		top: 100%;
	}
	/* The previous photo stays visible but dimmed and locked until the next one is decoded. */
	.photo.stale {
		opacity: 0.4;
		pointer-events: none;
	}
	.opening {
		margin-left: 0.5rem;
		font-style: italic;
	}
	.hint {
		margin: 0.5rem 0 0;
		font-size: 0.85rem;
	}
	.saved {
		margin-bottom: 0.75rem;
		padding: 0.5rem 0.75rem;
		border-left: 4px solid var(--success);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.saved ul {
		margin: 0.25rem 0;
		padding-left: 1.25rem;
	}
	.warning {
		margin: 0 0 0.5rem;
		color: var(--danger);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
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
	.reading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.correct {
		flex: none;
		color: var(--success);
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
