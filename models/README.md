# Plate scanner model

`cct_xs_v2_global.onnx` is the plate OCR model used by the scanner (phase 11, docs/PLAN.md
"Plate scanner"). The app doesn't precache it: the scanner downloads it from our own Pages
site on first use (`scannerFiles` in vite.config.ts) and keeps it in Cache Storage.

- Source: [fast-plate-ocr](https://github.com/ankandrew/fast-plate-ocr) by ankandrew, MIT
  licence. Release asset of `arg-plates`; the library calls it `cct-xs-v2-global-model`.
- `cct_xs_v2_global_plate_config.yaml`: the model's own config (input size, colour mode,
  character slots, alphabet, countries). A test checks that `src/lib/scanner/models.ts`
  matches it.
- `models.json`: the pinned file (size, SHA-256, upload date) and the last known state of
  everything the author publishes. A test checks the file against the hash, and that it
  loads in onnxruntime-web with the outputs the app expects.
- Chosen after the spike on the owner's phone (2026-12-07): same accuracy as `cct_s_v2`
  except one plate, ~4.5× faster.

Kept in the repo so builds don't depend on a third-party release staying online, and so a
new model is always a deliberate change.

## Newer models

**The model is pinned on purpose.** A new model reads differently: it needs a phone test
like the spike, the confidence threshold (`CONFIDENT` in `src/lib/scanner/live.ts`) may
need adjusting, and every user downloads it again. Statistics record the model's ID, so
before and after can be compared.

- **Noticing:** `.github/workflows/model-check.yml` runs `npm run model:check` weekly. When
  the author publishes something new (a model in the library's list, a new or replaced
  file, a new release), it opens a GitHub issue "OCR model: upstream changes". Locally:
  `npm run model:check`.
- **Trying one:** `npm run lab:models` and compare it on `/lab/scanner` (add it to
  `ocrModels` and `scripts/fetch-ocr-models.mjs`).
- **Switching:** `npm run model:update -- <library name>` (e.g. `cct-xs-v2-global-model`)
  downloads the model and its config, refuses it if the app can't use it (config or
  outputs differ from `models.ts`, or onnxruntime-web can't load it), and otherwise
  replaces the files here, updates `models.json` and `SCANNER_MODEL_ID`. Then: phone test,
  docs/PLAN.md, release.
- **Acknowledging** upstream changes that don't need a switch: `npm run model:check --
  --accept` records the current state in `models.json`; commit it and close the issue.
