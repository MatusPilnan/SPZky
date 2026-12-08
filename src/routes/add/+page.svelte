<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { navigate } from '#lib/nav.js';
	import { resolvePlaces } from '#lib/geo/place.js';
	import { liveQuery } from 'dexie';
	import { db } from '#lib/db/db.js';
	import { addSighting, deleteSighting } from '#lib/db/sightings.js';
	import {
		collections,
		countryOf,
		getCollection,
		getRegion,
		highlightOf,
		isBandless,
		isDarkPlate,
		type CollectionId
	} from '#lib/collections.js';
	import {
		detectionKey,
		detectPlate,
		isBareFrenchPlate,
		orderByCountry,
		spansCountries,
		type NationwideFormat,
		type PlateFormat
	} from '#lib/plates/detect.js';
	import { normalizePlate } from '#lib/plates/normalize.js';
	import { countByRegion, countNationwide, regionCount } from '#lib/progress.js';
	import { countryAt } from '#lib/geo/country.js';
	import { prefs } from '#lib/prefs.svelte.js';
	import { isCoarse, LocationTracker } from '#lib/location.svelte.js';
	import { showToast } from '#lib/toast.svelte.js';
	import { fromLocalInputValue } from '#lib/datetime.js';
	import { formatDateTime, t } from '#lib/i18n/i18n.svelte.js';
	import { requestPersistentStorage } from '#lib/storage.js';
	import PlateInput from '#lib/components/PlateInput.svelte';
	import RegionGrid from '#lib/components/RegionGrid.svelte';
	import NationwidePicker from '#lib/components/NationwidePicker.svelte';
	import CollectionSwitch from '#lib/components/CollectionSwitch.svelte';
	import TypeChip from '#lib/components/TypeChip.svelte';
	import PlateScanner from '#lib/components/PlateScanner.svelte';
	import { disposeEngine } from '#lib/scanner/engine.js';
	import { guessedCountry } from '#lib/scanner/live.js';
	import { flushScanEvents, reportScan } from '#lib/scanner/report.js';
	import { savedFields, scanEvent, type ScanResult } from '#lib/scanner/telemetry.js';

	/** What gets saved: a region, or (regionCode null) a nationwide plate of some type. */
	interface Selection {
		collectionId: CollectionId;
		regionCode: string | null;
		plateType: PlateFormat | null;
	}

	const selectionKey = (s: Selection) =>
		s.regionCode !== null ? `${s.collectionId}:${s.regionCode}` : `${s.collectionId}:*${s.plateType}`;

	const all = liveQuery(() => db.sightings.toArray());
	const counts = $derived(countByRegion($all ?? []));
	const nationwideCounts = $derived(countNationwide($all ?? []));

	const tracker = new LocationTracker();
	onMount(() => {
		if (prefs.saveLocation) tracker.start();
		// Scanner statistics queued while offline.
		void flushScanEvents();
	});
	onDestroy(() => {
		tracker.stop();
		discardScan();
		disposeEngine();
	});

	// ---- scanner ----------------------------------------------------------
	let scannerOpen = $state(false);
	/** The scan whose text is in the plate field, until it is saved or discarded (statistics). */
	let scan = $state.raw<ScanResult | null>(null);
	/** The scanner's country guess, when it is sure. */
	const scanCountry = $derived(scan ? guessedCountry(scan.reading.region) : null);

	function onScanResult(result: ScanResult) {
		discardScan();
		scannerOpen = false;
		scan = result;
		plate = result.text;
		onPlateInput();
	}

	/** A scanned plate that won't be saved (cleared, scanned again, or left the screen). */
	function discardScan() {
		if (!scan) return;
		reportScan(scanEvent('discarded', scan.stats, __APP_VERSION__, navigator.userAgent));
		scan = null;
	}

	// Country preference for ambiguous plates: what the scanner saw on the plate, where the
	// device is, then the last used country.
	const gpsCountry = $derived(tracker.position ? countryAt(tracker.position.lat, tracker.position.lng) : null);
	const lastCountry = $derived.by(() => {
		let latest: { createdAt: number; collectionId: string } | null = null;
		for (const s of $all ?? []) if (!s.deleted && (!latest || s.createdAt > latest.createdAt)) latest = s;
		return latest ? (countryOf(latest.collectionId) ?? null) : null;
	});

	// ---- plate mode -------------------------------------------------------
	let plate = $state('');
	let plateInput = $state<HTMLInputElement | null>(null);
	let pickedKey = $state<string | null>(null);
	let manual = $state<Selection | null>(null);
	let showManual = $state(false);
	let manualCollection = $state<string>(collections[0].id);
	let seenAtInput = $state('');
	let note = $state('');
	let saving = $state(false);

	const normalized = $derived(normalizePlate(plate));
	const candidates = $derived(
		orderByCountry(detectPlate(plate), [scanCountry, gpsCountry, lastCountry]).map((d) => ({
			key: detectionKey(d),
			format: d.format,
			selection: {
				collectionId: d.collectionId,
				regionCode: d.type === 'region' ? d.regionCode : null,
				plateType: d.format
			} satisfies Selection
		}))
	);
	const recognized = $derived(candidates.length > 0);
	const ambiguousCountry = $derived(spansCountries(candidates.map((c) => c.selection)));
	const evAmbiguous = $derived(ambiguousCountry && candidates.some((c) => c.format === 'ev'));
	// Many formats fit several countries (e.g. BA-123AB is Slovak and Austrian). When GPS puts
	// the country you're in first, the choice is still listed but needs no extra notice;
	// electric plates keep the notice for the letter-colour tip.
	const firstCountry = $derived(candidates[0] ? countryOf(candidates[0].selection.collectionId) : undefined);
	const gpsDecides = $derived(!!gpsCountry && firstCountry === gpsCountry);
	const scanDecides = $derived(!!scanCountry && firstCountry === scanCountry);
	const showCountryNotice = $derived(ambiguousCountry && (evAmbiguous || !(gpsDecides || scanDecides)));

	const selection = $derived.by((): Selection | null => {
		if (manual) return manual;
		return (candidates.find((c) => c.key === pickedKey) ?? candidates[0])?.selection ?? null;
	});

	// Not while saving: the live list gets the new plate before save() can clear the input,
	// so the plate being saved would briefly show as "already logged".
	const duplicate = $derived(
		normalized && !saving
			? ($all ?? []).find((s) => s.deleted === 0 && s.plateNormalized === normalized)
			: undefined
	);

	const bandCountry = $derived(selection ? (getCollection(selection.collectionId)?.bandCode ?? '') : '');

	// Unrecognised plates go straight to the manual picker.
	const manualVisible = $derived(showManual || (normalized.length >= 5 && !recognized));

	const canSave = $derived(!!selection && normalized.length >= 2 && !duplicate && !saving);

	function onPlateInput() {
		pickedKey = null;
		manual = null;
		showManual = false;
		if (scan && !normalizePlate(plate)) discardScan();
	}

	/** "New!" only for regions: nationwide plates don't count toward progress. */
	function isNewRegion(sel: Selection): boolean {
		return sel.regionCode !== null && regionCount(counts, sel.collectionId, sel.regionCode) === 0;
	}

	/** After a save: stay for the next plate, or go home if the user chose so in Settings. */
	async function afterSave(): Promise<boolean> {
		void requestPersistentStorage();
		if (prefs.saveLocation) setTimeout(() => void resolvePlaces(), 1500);
		if (!prefs.returnHomeAfterAdd) return false;
		await navigate(resolve('/')); // toasts live in the layout, so they stay visible
		return true;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!canSave || !selection) return;
		saving = true;
		try {
			const sel = selection;
			const wasNew = isNewRegion(sel);
			const saved = await addSighting({
				collectionId: sel.collectionId,
				regionCode: sel.regionCode,
				plateType: sel.plateType,
				plate,
				seenAt: fromLocalInputValue(seenAtInput) ?? Date.now(),
				location: prefs.saveLocation ? tracker.current() : null,
				note
			});
			if (scan) {
				const rank = manual ? -1 : candidates.findIndex((c) => c.key === selectionKey(sel));
				reportScan({
					...scanEvent('saved', scan.stats, __APP_VERSION__, navigator.userAgent),
					...savedFields(scan.text, plate),
					saved_country: countryOf(sel.collectionId) ?? '--',
					candidate_rank: rank >= 0 ? rank : null
				});
				scan = null;
			}
			// Clear the form before `saving` ends (see `duplicate`).
			plate = '';
			note = '';
			seenAtInput = '';
			onPlateInput();
			const region = getRegion(sel.collectionId, sel.regionCode);
			showToast(
				wasNew
					? { kind: 'celebrate', text: t('add.newRegionToast', { code: sel.regionCode ?? '', name: region?.name ?? '' }) }
					: sel.regionCode === null
						? { kind: 'success', text: t('add.savedNationwide', { plate: saved.plate ?? '' }) }
						: { kind: 'success', text: t('add.saved', { plate: saved.plate ?? '' }) }
			);
			if (await afterSave()) return;
			plateInput?.focus();
		} finally {
			saving = false;
		}
	}

	// ---- quick mode -------------------------------------------------------
	const quickCollection = $derived(getCollection(prefs.quickCollection) ?? collections[0]);

	async function quickLog(sel: Selection, text: string, celebrate: boolean) {
		const saved = await addSighting({
			...sel,
			plate: null,
			location: prefs.saveLocation ? tracker.current() : null
		});
		showToast({
			kind: celebrate ? 'celebrate' : 'success',
			text,
			action: { label: t('add.undo'), run: () => void deleteSighting(saved.id) }
		});
		await afterSave();
	}

	function quickPick(code: string) {
		const sel = { collectionId: quickCollection.id, regionCode: code, plateType: null };
		const name = getRegion(sel.collectionId, code)?.name ?? '';
		const wasNew = isNewRegion(sel);
		void quickLog(
			sel,
			wasNew ? t('add.newRegionToast', { code, name }) : t('add.quickSaved', { code, name }),
			wasNew
		);
	}

	function quickNationwide(type: NationwideFormat) {
		void quickLog(
			{ collectionId: quickCollection.id, regionCode: null, plateType: type },
			t('add.quickSavedNationwide', { type: t(`nationwideType.${type}`) }),
			false
		);
	}
</script>

{#snippet locationLine()}
	<p class="location muted" data-testid="location">
		{tracker.status === 'ok'
			? t('location.ok', { accuracy: tracker.position?.accuracy ?? '?' })
			: t(`location.${tracker.status}`)}
		{#if tracker.status === 'ok' && isCoarse(tracker.position)}
			<span class="coarse">{t('location.coarse')}</span>
		{/if}
	</p>
{/snippet}

{#snippet candidateBody(sel: Selection)}
	{@const c = getCollection(sel.collectionId)}
	<span class="flag" aria-hidden="true">{c?.flag}</span>
	{#if sel.regionCode !== null}
		<span class="code">{sel.regionCode}</span>
		<span class="info">
			<strong>{getRegion(sel.collectionId, sel.regionCode)?.name}</strong>
			<small class="muted">
				{t(`collection.${sel.collectionId}`)}{#if sel.plateType}&nbsp;· {t(`format.${sel.plateType}`)}{/if}
			</small>
		</span>
		{#if highlightOf(sel.plateType)}<TypeChip type={sel.plateType} />{/if}
		{#if isNewRegion(sel)}<span class="new">{t('add.newRegion')}</span>{/if}
	{:else}
		<span class="info">
			<strong>{t(`collection.${sel.collectionId}`)} · {t('nationwide.title')}</strong>
			<small class="muted">{t('add.notCounted')}</small>
		</span>
		<TypeChip type={sel.plateType} showPlain />
	{/if}
{/snippet}

<div class="stack">
	<div class="modes" role="tablist">
		<button
			role="tab"
			aria-selected={prefs.addMode === 'plate'}
			class:active={prefs.addMode === 'plate'}
			onclick={() => (prefs.addMode = 'plate')}>{t('add.modePlate')}</button
		>
		<button
			role="tab"
			aria-selected={prefs.addMode === 'quick'}
			class:active={prefs.addMode === 'quick'}
			onclick={() => (prefs.addMode = 'quick')}>{t('add.modeQuick')}</button
		>
	</div>

	{#if prefs.addMode === 'plate'}
		<form class="stack" onsubmit={save}>
			<div class="plate-row">
				<PlateInput
					bind:value={plate}
					bind:ref={plateInput}
					country={bandCountry}
					plain={selection ? isBandless(selection.collectionId, selection.plateType) : false}
					dark={selection ? isDarkPlate(selection.collectionId, selection.plateType) : false}
					oninput={onPlateInput}
					placeholder={t('add.platePlaceholder')}
					aria-label={t('add.plate')}
					enterkeyhint="done"
				/>
				<button
					type="button"
					class="scan"
					onclick={() => (scannerOpen = true)}
					aria-label={t('scan.open')}
					title={t('scan.open')}
					data-testid="scan-open"
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
						<rect x="6" y="9.5" width="12" height="5" rx="1" />
					</svg>
				</button>
			</div>

			{#if scan}
				<p class="notice" data-testid="scanned">{t('scan.scanned')}</p>
			{/if}

			{#if candidates.length > 0 && !manual}
				{#if showCountryNotice}
					<p class="notice">
						{t('add.chooseCountry')}
						{#if evAmbiguous}<br /><small>{t('add.evColorHint')}</small>{/if}
					</p>
				{/if}
				<div class="candidates" role="radiogroup">
					{#each candidates as cand (cand.key)}
						{@const active = selection !== null && selectionKey(selection) === cand.key}
						<button
							type="button"
							role="radio"
							aria-checked={active}
							class="candidate"
							class:active
							class:nationwide={cand.selection.regionCode === null}
							onclick={() => (pickedKey = cand.key)}
						>
							{@render candidateBody(cand.selection)}
						</button>
					{/each}
				</div>
			{:else if manual}
				<div class="candidate active" class:nationwide={manual.regionCode === null}>
					{@render candidateBody(manual)}
				</div>
			{/if}

			<!-- A bare SIV plate looks like a Slovak district plate (BA-123-CD), so the hint only
			     shows when nothing else matched or when GPS says we're in France. -->
			{#if isBareFrenchPlate(plate) && !candidates.some((c) => c.selection.collectionId === 'fr') && (candidates.length === 0 || gpsCountry === 'FR')}
				<p class="notice" data-testid="fr-hint">{t('add.frDepartmentHint')}</p>
			{/if}

			{#if duplicate}
				<p class="notice warn">{t('add.duplicate', { date: formatDateTime(duplicate.seenAt) })}</p>
			{/if}

			{#if manualVisible}
				<section class="card stack manual">
					{#if !recognized}<p class="hint">{t('add.unrecognized')}</p>{/if}
					<CollectionSwitch bind:value={manualCollection} />
					{#key manualCollection}
						{@const mc = getCollection(manualCollection) ?? collections[0]}
						<div>
							<RegionGrid
								collection={mc}
								counts={counts.get(mc.id)}
								selected={manual?.collectionId === mc.id ? manual.regionCode : null}
								onpick={(code) => {
									manual = { collectionId: mc.id, regionCode: code, plateType: null };
									showManual = false;
								}}
							/>
							<NationwidePicker
								collection={mc}
								counts={nationwideCounts.get(mc.id)}
								selected={manual?.collectionId === mc.id && manual.regionCode === null
									? (manual.plateType as NationwideFormat)
									: null}
								onpick={(type) => {
									manual = { collectionId: mc.id, regionCode: null, plateType: type };
									showManual = false;
								}}
							/>
						</div>
					{/key}
				</section>
			{:else if normalized.length >= 5}
				<button type="button" class="link" onclick={() => (showManual = true)}>{t('add.chooseManually')}</button>
			{/if}

			<details>
				<summary>{t('add.details')}</summary>
				<div class="stack details">
					<label class="field">
						{t('add.seenAt')}
						<input type="datetime-local" bind:value={seenAtInput} />
					</label>
					<label class="field">
						{t('add.note')}
						<input bind:value={note} placeholder={t('add.notePlaceholder')} />
					</label>
				</div>
			</details>

			{@render locationLine()}

			<button class="btn primary save" type="submit" disabled={!canSave}>{t('add.save')}</button>
		</form>
	{:else}
		<section class="stack">
			<p class="muted hint">{t('add.quickHint')}</p>
			<CollectionSwitch bind:value={prefs.quickCollection} />
			{#key quickCollection.id}
				<div>
					<RegionGrid collection={quickCollection} counts={counts.get(quickCollection.id)} onpick={quickPick} />
					<NationwidePicker
						collection={quickCollection}
						counts={nationwideCounts.get(quickCollection.id)}
						onpick={quickNationwide}
					/>
				</div>
			{/key}
			{@render locationLine()}
		</section>
	{/if}
</div>

{#if scannerOpen}
	<PlateScanner onresult={onScanResult} oncancel={() => (scannerOpen = false)} />
{/if}

<style>
	.modes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: 0.25rem;
		border-radius: 999px;
		background: var(--surface-2);
	}
	.modes button {
		min-height: 2.5rem;
		border: none;
		border-radius: 999px;
		background: transparent;
		color: var(--text-muted);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.modes button.active {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.15);
	}
	.plate-row {
		display: flex;
		gap: 0.5rem;
	}
	.plate-row > :global(.plate) {
		flex: 1;
		min-width: 0;
	}
	.scan {
		flex: none;
		display: grid;
		place-items: center;
		width: 4.2rem;
		padding: 0;
		border: 3px solid #111;
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
	}
	.scan svg {
		display: block;
		width: 2rem;
		height: 2rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.candidates {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.candidate {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.candidate.nationwide {
		border-style: dashed;
	}
	.candidate.active {
		border-color: var(--accent);
		border-style: solid;
		box-shadow: inset 0 0 0 1px var(--accent);
	}
	.flag {
		font-size: 1.4rem;
	}
	.code {
		min-width: 2.2ch;
		font-family: var(--font-plate);
		font-size: 1.6rem;
		font-weight: 700;
	}
	.info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.25;
	}
	.new {
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: var(--eu-yellow);
		color: #111;
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
	}
	.notice {
		margin: 0;
		padding: 0.6rem 0.8rem;
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.notice.warn {
		background: color-mix(in srgb, var(--danger) 15%, var(--surface));
		color: var(--danger);
		font-weight: 600;
	}
	.manual .hint,
	.hint {
		margin: 0;
	}
	.link {
		align-self: flex-start;
		padding: 0;
		border: none;
		background: none;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	details summary {
		cursor: pointer;
		font-weight: 600;
	}
	.details {
		margin-top: 0.75rem;
	}
	.location {
		margin: 0;
		font-size: 0.85rem;
	}
	.coarse {
		display: block;
		margin-top: 0.25rem;
		color: var(--text);
	}
	.save {
		min-height: 3.25rem;
		font-size: 1.1rem;
	}
</style>
