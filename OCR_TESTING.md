# Local OCR smoke test

**Run date:** 2026-11-26  
**Purpose:** measure the browser-local OCR path on real handwritten note photos and choose a safe default for image imports.

## Setup and privacy

- Browser OCR engine: Tesseract.js `7.0.0`, English `4.0.0_best_int` model, LSTM engine (OEM 1), default page segmentation.
- During the OCR smoke test, the exported app loaded its worker, a WASM core, and the compressed English model from its own origin. The selected image was processed in Chromium; no OCR/model request went to a third-party origin.
- Image fixtures were downloaded temporarily for testing and are not included in this repository.

## Real handwritten samples

The three photos below are from the GNHK English handwriting test split, CC BY 4.0, by Alex W. C. Lee, Jonathan Chung, and Marco Lee (ICDAR 2021). The IDs and references were taken from the public [ScanPilot handwriting benchmark manifest](https://github.com/ScanPilot/handwriting-ocr-benchmark/blob/main/data/manifest.jsonl); the underlying dataset is [GoodNotes GNHK](https://github.com/GoodNotes/GNHK-dataset).

| Sample           | Reference excerpt                                           | Tesseract output excerpt                              | Result                           |
| ---------------- | ----------------------------------------------------------- | ----------------------------------------------------- | -------------------------------- |
| `eng_AF_010.jpg` | “Did I tell you that you are awesome just the way you are…” | “f Pd tell {ou that Fut a an y / Just ‘ha AN NA ave…” | Mostly unreadable; confidence 38 |
| `eng_AF_011.jpg` | “Life without Liberty is / Like a Body without spirit…”     | “os without Ciberss (WS / & ke On bo…”                | Mostly unreadable; confidence 35 |
| `eng_AF_016.jpg` | “The hardship of living in the Nigeria…”                    | “The heuwd ship ol hing n —{he Nig…”                  | Mostly unreadable; confidence 46 |

A simple case-insensitive alphanumeric token-overlap check matched **13 of 57 reference words** across these samples (60 output tokens; approximately 22% token F1). This is a small exploratory sample, not a statistically representative benchmark, but it is not good enough to present browser Tesseract as reliable handwriting transcription.

An independent benchmark on 172 GNHK handwritten pages reports 13.1% word F1 for Tesseract 5.5.1, also indicating that general-purpose Tesseract is poorly suited to handwritten notes. See the [benchmark results and methodology](https://www.scanpilot.ai/research/handwriting-ocr-benchmark/) and its [open data/code](https://github.com/ScanPilot/handwriting-ocr-benchmark). The benchmark is published by a company whose product was one of the systems tested, so consider that disclosure when interpreting the comparison.

## Other model experiments (not shipped)

- A local TrOCR pilot (`Xenova/trocr-small-handwritten`) was run on six line crops from `eng_AF_010.jpg`. It returned unrelated or gibberish text, so the dependency was removed and the model was not integrated.
- PaddleOCR.js `0.4.2` was tried in Chromium with its PP-OCRv5 models and ONNX Runtime Web assets served locally. The browser tab crashed during initialization/inference before producing a result. The SDK, models, and dependencies were not retained. This one container smoke test is not a general performance benchmark, but it did not establish a safe, reliable replacement.
- No generative AI or cloud OCR provider was added.

## Current behavior and verification

- Web image imports show the selected image and start with a blank, editable transcription field. This manual-first flow avoids presenting the weak handwriting output as if it were a trustworthy transcript. The user may explicitly choose **Try local OCR · best effort**; its output remains editable and is clearly marked as a rough suggestion. If manual text is present, the OCR action is disabled until that text is cleared, so it cannot silently overwrite a transcription.
- The web import regression verifies that the image appears without running OCR automatically, optional OCR assets are requested from the app's own origin, and edited text carries through to the existing local draft and Notes flows. It also checks that actions/text editing lock during OCR and saving, stale OCR results are ignored after leaving the preview, and a study pack saves on the first press. No third-party OCR/model request is expected.
- After changing text, sample drafts are refreshed explicitly; create/save actions always recompute from the current text. This avoids refreshing the preview during input blur, which can interrupt the button press that caused the blur.
- A synthetic printed-text PNG was recognized exactly in a prior smoke test (95% Tesseract confidence). This verifies only a basic printed-text OCR path, not handwriting quality.
- Browser PDF import extracted text from a generated one-page fixture after PDF.js's web bundle was made parseable by Expo's classic script bundle.
- Android and Apple Expo autolinking and Expo prebuild succeeded with the native OCR module. Native compilation, device runtime, and native handwriting accuracy were **not** tested in this environment.

## Conclusion

Image OCR remains local and editable, but browser handwriting recognition is unresolved. Manual transcription is the default on web; optional Tesseract is a best-effort aid, not a dependable transcript. Native OCR remains enabled on iOS and Android, but its handwriting quality is unverified. The exported web build must be tested with representative user-provided samples before describing handwriting OCR as production-ready.
