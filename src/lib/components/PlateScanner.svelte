<script lang="ts">
	// Live plate scanner (phase 11, step 2): camera view with a plate-shaped aim frame. Reads
	// the frame continuously on the device (OCR worker) and stops by itself once several
	// frames agree confidently, like a QR scanner. Never saves: the text goes into the plate
	// field for the user to check.
	import { onDestroy, onMount } from 'svelte';
	import { formatBytes, t } from '../i18n/i18n.svelte';
	import { downloadScanner, isScannerDownloaded, scannerBytes } from '../scanner/assets';
	import { getEngine, type Engine } from '../scanner/engine';
	import { frameToVideo, LockTracker, type LockState } from '../scanner/live';
	import { SCANNER_MODEL_ID } from '../scanner/models';
	import type { OcrReading } from '../scanner/ocr';
	import { reportingEnabled, reportScan } from '../scanner/report';
	import { scanEvent, type ScanResult, type ScanStats } from '../scanner/telemetry';

	interface Props {
		onresult: (result: ScanResult) => void;
		/** Closed without a result. */
		oncancel: () => void;
	}

	let { onresult, oncancel }: Props = $props();

	type Phase = 'checking' | 'download' | 'downloading' | 'starting' | 'scanning' | 'error';
	let phase = $state<Phase>('checking');
	let errorText = $state('');
	let received = $state(0);

	let dialog = $state<HTMLDialogElement>();
	let view = $state<HTMLDivElement>();
	let video = $state<HTMLVideoElement>();
	let frame = $state<HTMLDivElement>();

	let stream: MediaStream | null = null;
	let track: MediaStreamTrack | null = null;
	let engine: Engine | null = null;
	let closed = false;

	// Zoom: the camera's own when it has one, else digital (the video scaled from its centre).
	let zoom = $state(1);
	let zoomRange = $state({ min: 1, max: 4, step: 0.1 });
	let hardwareZoom = $state(false);
	let torchAvailable = $state(false);
	let torch = $state(false);

	const tracker = new LockTracker();
	let lock = $state<LockState>({ locked: null, leading: null, votes: 0 });
	const readTimes: number[] = [];
	let openedAt = performance.now();
	/** No confident reading for a while: show tips. */
	let showHint = $state(false);
	let hintTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(async () => {
		dialog?.showModal();
		openedAt = performance.now();
		phase = (await isScannerDownloaded()) ? 'starting' : 'download';
		if (phase === 'starting') void start();
	});

	onDestroy(() => {
		closed = true;
		stopCamera();
		clearTimeout(hintTimer);
	});

	async function download() {
		phase = 'downloading';
		received = 0;
		try {
			await downloadScanner((r) => (received = r));
			phase = 'starting';
			void start();
		} catch (e) {
			console.error(e);
			errorText = t('scan.downloadFailed');
			phase = 'error';
		}
	}

	async function start() {
		if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
			fail(t('scan.errorInsecure'));
			return;
		}
		try {
			// Camera and model load in parallel; the model takes about a second the first time.
			const [s, e] = await Promise.all([
				navigator.mediaDevices.getUserMedia({
					audio: false,
					video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
				}),
				getEngine()
			]);
			if (closed) {
				s.getTracks().forEach((tr) => tr.stop());
				return;
			}
			if (!s.getVideoTracks().length) throw Object.assign(new Error('No video track'), { name: 'NotFoundError' });
			stream = s;
			engine = e;
			track = s.getVideoTracks()[0] ?? null;
			setupControls();
			phase = 'scanning';
			// The <video> exists once the phase is 'scanning'.
			await tick();
			video!.srcObject = s;
			await video!.play();
			// Android Chrome reports zoom and torch only once frames flow: ask again.
			setupControls();
			setTimeout(() => !closed && setupControls(), 1000);
			openedAt = performance.now();
			armHint();
			void loop();
		} catch (err) {
			const name = (err as DOMException)?.name;
			if (name === 'NotAllowedError' || name === 'SecurityError') fail(t('scan.errorDenied'));
			else if (name === 'NotFoundError' || name === 'OverconstrainedError') fail(t('scan.errorNoCamera'));
			else fail(t('scan.errorFailed', { error: String(err) }));
		}
	}

	const tick = () => new Promise((r) => requestAnimationFrame(r));

	/** Shows the error in the scanner (it stays open so the message can be read). */
	function fail(text: string) {
		errorText = text;
		phase = 'error';
		stopStream();
	}

	type ZoomCaps = { zoom?: { min: number; max: number; step: number }; torch?: boolean | boolean[] };
	function setupControls() {
		const caps = (track?.getCapabilities?.() ?? {}) as ZoomCaps;
		if (!hardwareZoom && caps.zoom && caps.zoom.max > caps.zoom.min) {
			hardwareZoom = true;
			zoomRange = { min: caps.zoom.min, max: Math.min(caps.zoom.max, 10), step: caps.zoom.step || 0.1 };
			zoom = (track?.getSettings() as { zoom?: number }).zoom ?? caps.zoom.min;
		}
		// A boolean per the spec; some browsers list the supported values instead.
		torchAvailable ||= caps.torch === true || (Array.isArray(caps.torch) && caps.torch.includes(true));
	}

	function applyZoom() {
		if (hardwareZoom) void track?.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] }).catch(() => {});
	}
	function toggleTorch() {
		torch = !torch;
		void track?.applyConstraints({ advanced: [{ torch } as MediaTrackConstraintSet] }).catch(() => (torch = false));
	}

	function armHint() {
		clearTimeout(hintTimer);
		showHint = false;
		hintTimer = setTimeout(() => (showHint = true), 6000);
	}

	async function loop() {
		while (phase === 'scanning' && !closed && engine && video) {
			if (video.readyState < 2 || !video.videoWidth || !view || !frame) {
				await tick();
				continue;
			}
			const v = view.getBoundingClientRect();
			const f = frame.getBoundingClientRect();
			const crop = frameToVideo(
				{ x: f.left - v.left, y: f.top - v.top, width: f.width, height: f.height },
				{ width: v.width, height: v.height },
				{ width: video.videoWidth, height: video.videoHeight },
				hardwareZoom ? 1 : zoom
			);
			if (crop.width < 8 || crop.height < 4) {
				await tick();
				continue;
			}
			let result: { reading: OcrReading; ms: number };
			try {
				const bitmap = await createImageBitmap(video, crop.x, crop.y, crop.width, crop.height, {
					resizeWidth: 128,
					resizeHeight: 64,
					resizeQuality: 'high'
				});
				result = await engine.read(bitmap);
			} catch (err) {
				if (closed) return;
				fail(t('scan.errorFailed', { error: String(err) }));
				return;
			}
			if (closed || phase !== 'scanning') return;
			readTimes.push(result.ms);
			lock = tracker.push(result.reading);
			// Tips appear after a while without a new confident reading.
			if (lock.leading && lock.leading !== lastLeading) {
				lastLeading = lock.leading;
				armHint();
			}
			if (lock.locked) {
				finish(lock.locked);
				return;
			}
		}
	}

	let lastLeading: string | null = null;

	function median(xs: number[]): number | null {
		if (!xs.length) return null;
		const s = [...xs].sort((a, b) => a - b);
		return s[Math.floor(s.length / 2)];
	}

	function stats(text: string | null): ScanStats {
		const best = text ? tracker.bestOf(text) : lock.leading ? tracker.bestOf(lock.leading) : null;
		return {
			model: SCANNER_MODEL_ID,
			frames: tracker.frames,
			scan_ms: performance.now() - openedAt,
			read_ms: median(readTimes),
			zoom,
			torch,
			votes: lock.votes,
			read_len: best ? best.text.length : null,
			min_prob: best ? best.minProb : null,
			country_guess: best?.region?.name ?? null,
			country_prob: best?.region?.prob ?? null
		};
	}

	function finish(text: string) {
		navigator.vibrate?.(60);
		const reading = tracker.bestOf(text)!;
		const s = stats(text);
		closed = true;
		stopCamera();
		onresult({ text, reading, stats: s });
	}

	/** Close button, Escape, or the dialog closing otherwise. */
	function cancel() {
		if (closed) return;
		// Only scans that actually ran say something about the scanner.
		if (tracker.frames > 0) reportScan(scanEvent('cancelled', stats(null), __APP_VERSION__, navigator.userAgent));
		closed = true;
		stopCamera();
		oncancel();
	}

	function stopStream() {
		stream?.getTracks().forEach((tr) => tr.stop());
		stream = null;
		track = null;
	}

	/** Camera off and the dialog closed (its `close` event then finds `closed` set). */
	function stopCamera() {
		stopStream();
		if (dialog?.open) dialog.close();
	}
</script>

<dialog class="scanner" bind:this={dialog} onclose={cancel} aria-labelledby="scanner-title" data-testid="scanner">
	<header>
		<h2 id="scanner-title">{t('scan.title')}</h2>
		<button class="close" onclick={cancel} aria-label={t('scan.close')}>✕</button>
	</header>

	{#if phase === 'scanning'}
		<div class="view" bind:this={view}>
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				bind:this={video}
				playsinline
				muted
				style:transform={hardwareZoom ? '' : `scale(${zoom})`}
			></video>
			<div class="frame" bind:this={frame} class:leading={!!lock.leading}></div>
			<p class="status" aria-live="polite">
				{#if lock.leading}
					<span class="text">{lock.leading}</span>
					<span class="dots" aria-hidden="true">
						{#each [0, 1, 2] as i (i)}<span class:on={i < lock.votes}></span>{/each}
					</span>
				{:else}
					{t('scan.aim')}
				{/if}
			</p>
			{#if showHint}<p class="hint">{t('scan.hint')}</p>{/if}
		</div>
		<div class="controls">
			<label class="zoom">
				<span>{t('scan.zoom')}</span>
				<input
					type="range"
					min={zoomRange.min}
					max={zoomRange.max}
					step={zoomRange.step}
					bind:value={zoom}
					oninput={applyZoom}
					data-testid="scanner-zoom"
				/>
			</label>
			{#if torchAvailable}
				<button class="btn" class:on={torch} onclick={toggleTorch} aria-pressed={torch}>{t('scan.torch')}</button>
			{/if}
		</div>
		{#if reportingEnabled()}<p class="telemetry">{t('scan.telemetryOn')}</p>{/if}
	{:else}
		<div class="panel">
			{#if phase === 'checking' || phase === 'starting'}
				<p>{t('scan.loading')}</p>
			{:else if phase === 'download'}
				<p>{t('scan.downloadIntro', { size: formatBytes(scannerBytes) })}</p>
				<button class="btn primary" onclick={download} data-testid="scanner-download">
					{t('scan.download', { size: formatBytes(scannerBytes) })}
				</button>
			{:else if phase === 'downloading'}
				<p>{t('scan.downloading', { percent: Math.floor((received / scannerBytes) * 100) })}</p>
				<progress max={scannerBytes} value={received}></progress>
			{:else if phase === 'error'}
				<p class="error" data-testid="scanner-error">{errorText}</p>
				<button class="btn" onclick={cancel}>{t('scan.close')}</button>
			{/if}
		</div>
	{/if}
</dialog>

<style>
	.scanner {
		width: 100vw;
		max-width: 100vw;
		height: 100dvh;
		max-height: 100dvh;
		margin: 0;
		padding: 0;
		border: none;
		background: #000;
		color: #fff;
		display: flex;
		flex-direction: column;
	}
	.scanner:not([open]) {
		display: none;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.5rem 0.75rem;
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.close {
		width: 2.75rem;
		height: 2.75rem;
		border: none;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.15);
		color: #fff;
		font-size: 1.2rem;
		cursor: pointer;
	}
	.view {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform-origin: center;
	}
	/* EU plate proportions (520 × 110 mm ≈ 4.7 : 1); everything outside is dimmed. */
	.frame {
		position: absolute;
		left: 8%;
		width: 84%;
		top: 40%;
		aspect-ratio: 4.6;
		transform: translateY(-50%);
		border: 3px solid #fff;
		border-radius: 8px;
		box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.45);
		transition: border-color 0.2s;
	}
	.frame.leading {
		border-color: var(--eu-yellow);
	}
	.status {
		position: absolute;
		left: 0;
		right: 0;
		/* Just below the frame (half its height ≈ 84vw / 4.6 / 2 ≈ 9vw). */
		top: calc(40% + 12vw);
		margin: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		text-align: center;
		font-weight: 600;
		text-shadow: 0 1px 3px #000;
	}
	.status .text {
		font-family: var(--font-plate);
		font-size: 1.8rem;
		letter-spacing: 0.08em;
	}
	.dots {
		display: flex;
		gap: 0.35rem;
	}
	.dots span {
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.35);
	}
	.dots span.on {
		background: var(--eu-yellow);
	}
	.hint {
		position: absolute;
		left: 1rem;
		right: 1rem;
		bottom: 1rem;
		margin: 0;
		padding: 0.5rem 0.75rem;
		border-radius: var(--radius);
		background: rgb(0 0 0 / 0.6);
		text-align: center;
		font-size: 0.9rem;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem;
	}
	.zoom {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.zoom input {
		flex: 1;
	}
	.controls .btn.on {
		background: var(--eu-yellow);
		color: #111;
	}
	.telemetry {
		margin: 0;
		padding: 0 0.75rem 0.75rem;
		font-size: 0.75rem;
		color: rgb(255 255 255 / 0.7);
	}
	.panel {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 1.5rem;
		text-align: center;
	}
	.panel progress {
		width: 100%;
		max-width: 20rem;
	}
	.error {
		color: #ff8a80;
		font-weight: 600;
	}
</style>
