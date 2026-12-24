# Unscore

Unscore removes background music from YouTube and other sites while you watch, and keeps the voice. Everything runs on your device.

**Website and live demo:** https://ashrafulsh.github.io/unscore/

![An eraser wiping music notes off a stave while the voice underneath stays](site/assets/og.png)

## What it does

- Starts by itself on YouTube, with an on/off button in the player. Shorts and embedded videos work too.
- Cleans other sites with one click or Alt+Shift+U, and can stay on for sites you choose.
- Keeps working in background tabs, several at once.
- Opens your own video and audio files and saves the sound without music as WAV.
- Speaks English, Bengali, Arabic, Urdu, Indonesian, Turkish and Hindi.
- Collects nothing. See the [privacy policy](https://ashrafulsh.github.io/unscore/privacy/).

## Install from source

1. Download `unscore.zip` from the [latest release](https://github.com/ashrafulsh/unscore/releases/latest) and unzip it, or clone this repository.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose "Load unpacked" and pick the unzipped folder, or `extension/` in the clone.

Chrome, Edge, Brave and other Chromium browsers from version 116.

## How it works

An AudioWorklet takes the sound of the page's player and passes it through a Rust engine compiled to WebAssembly SIMD. The engine levels the input, runs the [FastEnhancer](https://github.com/aask1357/fastenhancer) speech model once on the middle of the stereo image, and applies the resulting mask to both channels. A gate closes the rest when nobody is speaking.

If a site doesn't let the engine run inside the page, Unscore asks for permission to capture the tab's sound and cleans it in an offscreen document.

| Measured on one laptop | Standard model | Light model |
|---|---|---|
| CPU, share of one core | 12 to 14% | 2 to 4% |
| Engine file | 1.03 MB | 0.22 MB |

Average over 12 mixes of real songs and speech, standard model:

| Input | Before | After |
|---|---|---|
| Voice over quieter music | +3 dB | +10.9 dB |
| Voice under louder music | -3 dB | +5.3 dB |
| Music only | 0 dB | -51 dB (worst mix -18 dB) |

## Limits

- Singing over instruments is damaged. The model is made for speech.
- Short bursts of music can slip through, mostly at the start of a tune.
- Copy-protected video (DRM) can't be cleaned.
- Saving a cleaned file is limited to 40 minutes.

## Build and test

```bash
npm install
npm test
npm run site
npm run package
```

The tests need `CHROME` and `FIREFOX` set to browser paths. `engine/build.sh` rebuilds the WebAssembly files; it needs Rust with the `wasm32-unknown-unknown` target and Python with `onnx` and `numpy`.

| Folder | Content |
|---|---|
| `engine/` | Rust engine and the model compiler |
| `extension/` | The extension, ready to load |
| `site/` | Website source; `site/build.py` writes `docs/` |
| `store/` | Chrome Web Store images and text |

After the store listing is live, put its address in `store_url` in `site/config.json` and run `npm run site`. Every download button then points to the store.

## Credits

MIT licence. The speech models are from FastEnhancer (MIT). The compute kernels and the model compiler are from [NoMusic](https://github.com/mohamedsadiqaguenaou/NoMusic) (ISC). Full notices are in [THIRD_PARTY.txt](extension/THIRD_PARTY.txt). The voice in the website demo is from Google's [FLEURS](https://huggingface.co/datasets/google/fleurs) dataset (CC BY 4.0), mixed with music made for this project.
