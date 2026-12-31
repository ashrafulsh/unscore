# Unscore

Unscore removes background music from YouTube and other sites while you watch, and keeps the voice. Everything runs on your device.

| | |
|---|---|
| **Website and live demo** | https://ashrafulsh.github.io/unscore/ |
| **Download** | [unscore.zip, latest release](https://github.com/ashrafulsh/unscore/releases/latest/download/unscore.zip) |
| **Clean a file online** | https://ashrafulsh.github.io/unscore/remove-music-from-video/ |
| **Questions and fixes** | https://ashrafulsh.github.io/unscore/faq/ |
| **Privacy policy** | https://ashrafulsh.github.io/unscore/privacy/ |
| **Other languages** | [বাংলা](https://ashrafulsh.github.io/unscore/bn/), [العربية](https://ashrafulsh.github.io/unscore/ar/) |

[![Unscore: remove background music, keep the voice](store/screenshot-1.png)](https://ashrafulsh.github.io/unscore/)

## What it does

- Starts by itself on YouTube, with an on/off button in the player. Shorts and embedded videos work too.
- Cleans other sites with one click or Alt+Shift+U, and can stay on for sites you choose.
- Keeps working in background tabs, several at once.
- Opens your own video and audio files and saves the sound without music as WAV.
- Speaks English, Bengali, Arabic, Urdu, Indonesian, Turkish and Hindi.
- Has no account, server, tracking or ads.

## Install

Works in Chrome, Edge, Brave and other Chromium browsers from version 116.

1. Download [unscore.zip](https://github.com/ashrafulsh/unscore/releases/latest/download/unscore.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the unzipped folder.
4. Reload any YouTube tab that was already open.

If you cloned this repository, pick the `extension/` folder in step 3.

## How to use it

### On YouTube

Open a video and press play. The pink and blue eraser in the player means Unscore is on. Click it to switch between the clean and the original sound. Shorts and embedded players have no eraser, so use the popup there.

![The Unscore eraser button in the YouTube player](store/screenshot-2.png)

### Choose how much to remove

Click the Unscore icon in the toolbar. Move the slider, or hold **Hold to hear the original** to compare. On a slow computer, tick **Light mode**.

![The Unscore popup with its strength slider](store/screenshot-3.png)

### On other sites

1. Play the video, open the popup and press the big button, or press Alt+Shift+U.
2. To skip that next time, tick **Always clean on** for that site.
3. If the popup says the site locks its audio, press the button again and allow tab sound. Then open the popup once more to start.

### While you work in another tab

Leave the video playing and switch tabs. The popup lists every other tab being cleaned; click one to go to it.

![The popup listing another tab that is being cleaned](store/screenshot-4.png)

### Your own files

Choose **Clean a file** in the popup, or use the [online version](https://ashrafulsh.github.io/unscore/remove-music-from-video/) without installing anything. Open a file, press play to listen, and choose **Save clean audio (WAV)**. The file is never uploaded.

![The file cleaner with a video file open](store/screenshot-5.png)

## How it works

An AudioWorklet takes the sound of the page's player and passes it through a Rust engine compiled to WebAssembly SIMD. The engine levels the input, runs two speech models on the middle of the stereo image, [FastEnhancer](https://github.com/aask1357/fastenhancer) and [DPDFNet](https://github.com/ceva-ip/DPDFNet), and keeps in both channels whatever either model hears as a voice. The sound runs 60 ms behind the picture. If the computer can't keep up, Unscore moves to FastEnhancer alone and tries both again later.

If a site doesn't let the engine run inside the page, Unscore asks for permission to capture the tab's sound and cleans it in an offscreen document.

| Measured on one laptop | Both models | FastEnhancer alone | Light model |
|---|---|---|---|
| CPU, share of one core | 34 to 39% | 12 to 14% | 2 to 4% |
| Engine file | 6.5 MB | 1.03 MB | 0.22 MB |

Average over 8 mixes of real songs and speech and 12 instrumental passages, mostly rock and pop, both models:

| Input | Before | After |
|---|---|---|
| Voice over quieter music | +3 dB | +9.6 dB |
| Voice under louder music | -3 dB | +5.2 dB |
| Music only | 0 dB | -29 dB (worst passage -8 dB) |

Parts of the voice that were cut away in the same mixes: 9% over quieter music and 21% under louder music, down from 24% and 55% with FastEnhancer alone.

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

MIT licence. The speech models are from FastEnhancer (MIT) and DPDFNet (Apache 2.0). The compute kernels and the model compiler are from [NoMusic](https://github.com/mohamedsadiqaguenaou/NoMusic) (ISC). Full notices are in [THIRD_PARTY.txt](extension/THIRD_PARTY.txt). The voice in the website demo is from Google's [FLEURS](https://huggingface.co/datasets/google/fleurs) dataset (CC BY 4.0), mixed with music made for this project.
