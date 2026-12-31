const RATE = 48000;
const MAX_MINUTES = 40;
const DELAY = 2400;
const CHUNK = 30 * RATE;
const LEAD = 4 * RATE;
const FADE = 960;

const $ = (id) => document.getElementById(id);
const extension = globalThis.chrome?.i18n;
const dictionary = extension ? null : JSON.parse($('messages')?.textContent ?? '{}');
const text = (key, value) =>
  extension ? extension.getMessage(key, value === undefined ? [] : [String(value)]) : dictionary[key].replace('{}', value);
const asset = (path) => new URL(path, import.meta.url).href;

if (extension) {
  document.documentElement.lang = extension.getUILanguage();
  document.documentElement.dir = text('@@bidi_dir');
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = text(el.dataset.i18n)));
  document.title = `${text('fileTitle')} | Unscore`;
}

const media = $('media');
let file = null;
let cleaner = null;
let context = null;
let job = null;

const strength = () => $('strength').value / 100;
const say = (message) => ($('message').textContent = message);

async function startLive() {
  if (!context) {
    context = new AudioContext({ sampleRate: RATE, latencyHint: 0.03 });
    await context.resume();
    cleaner = new UnscoreCleaner(context);
    context.createMediaElementSource(media).connect(cleaner.input);
    cleaner.output.connect(context.destination);
    await cleaner.apply({ enabled: true, strength: strength() });
  }
  await context.resume();
}

function open(next) {
  job?.abort();
  file = next;
  URL.revokeObjectURL(media.src);
  media.src = URL.createObjectURL(file);
  $('file-name').textContent = file.name;
  $('player').hidden = false;
  say('');
}

function wavHeader(frames) {
  const view = new DataView(new ArrayBuffer(44));
  const ascii = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  const bytes = frames * 4;
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, bytes, true);
  return view.buffer;
}

function interleave(left, right, from, to) {
  const out = new Int16Array((to - from) * 2);
  for (let i = from, o = 0; i < to; i++) {
    out[o++] = Math.max(-1, Math.min(1, left[i])) * 32767;
    out[o++] = Math.max(-1, Math.min(1, right[i])) * 32767;
  }
  return out;
}

function runInPool(count, module, makeTask, onResult, signal) {
  const size = Math.min(count, 4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  const workers = Array.from({ length: size }, () => new Worker(asset('cleaner-worker.js')));
  let next = 0;
  let finished = 0;
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    const feed = (worker) => {
      if (next >= count) return;
      const id = next++;
      const task = makeTask(id);
      worker.postMessage({ id, module, ...task }, [task.left.buffer, task.right.buffer]);
    };
    for (const worker of workers) {
      worker.onerror = (event) => reject(new Error(event.message));
      worker.onmessage = ({ data }) => {
        onResult(data);
        if (++finished === count) resolve();
        else feed(worker);
      };
      feed(worker);
    }
  }).finally(() => workers.forEach((worker) => worker.terminate()));
}

export async function cleanToWav(source, { amount = 1, signal, onProgress }) {
  const encoded = await source.arrayBuffer();
  const audio = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(encoded);
  const module = await WebAssembly.compile(await (await fetch(asset('engine/d.wasm'))).arrayBuffer());
  const total = audio.length;
  const count = Math.max(1, Math.ceil(total / CHUNK));
  const parts = new Array(count);
  const tails = new Array(count);
  const heads = new Array(count);
  let done = 0;

  const makeTask = (id) => {
    const start = Math.max(0, id * CHUNK - LEAD);
    const length = Math.min(total, (id + 1) * CHUNK + FADE) + DELAY - start;
    const read = (channel) => {
      const data = new Float32Array(length);
      audio.copyFromChannel(data, Math.min(channel, audio.numberOfChannels - 1), start);
      return data;
    };
    return { left: read(0), right: read(1), strength: amount };
  };

  const onResult = ({ id, left, right }) => {
    const start = id * CHUNK - Math.max(0, id * CHUNK - LEAD) + DELAY;
    const end = start + Math.min(CHUNK, total - id * CHUNK);
    heads[id] = [left.slice(start, start + FADE), right.slice(start, start + FADE)];
    tails[id] = [left.slice(end, end + FADE), right.slice(end, end + FADE)];
    parts[id] = interleave(left, right, start, end);
    onProgress?.(++done / count);
  };

  await runInPool(count, module, makeTask, onResult, signal);
  for (let id = 1; id < count; id++) {
    for (let i = 0; i < Math.min(FADE, parts[id].length / 2, tails[id - 1][0].length); i++) {
      const mix = i / FADE;
      for (const c of [0, 1]) {
        const value = tails[id - 1][c][i] * (1 - mix) + heads[id][c][i] * mix;
        parts[id][2 * i + c] = Math.max(-1, Math.min(1, value)) * 32767;
      }
    }
  }
  return new Blob([wavHeader(total), ...parts], { type: 'audio/wav' });
}

async function save() {
  if (media.duration > MAX_MINUTES * 60) return say(text('fileTooLong'));
  job = new AbortController();
  const { signal } = job;
  const busy = (on) => {
    $('save').disabled = on;
    $('cancel').hidden = !on;
    $('progress').hidden = !on;
  };
  const onProgress = (done) => {
    $('progress').value = done;
    say(text('fileWorking', Math.round(done * 100)));
  };
  busy(true);
  onProgress(0);
  try {
    const wav = await cleanToWav(file, { amount: strength(), signal, onProgress });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(wav);
    link.download = `${file.name.replace(/\.[^.]+$/, '')} (no music).wav`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    say(text('fileDone'));
  } catch {
    say(signal.aborted ? '' : text('fileUnreadable'));
  } finally {
    busy(false);
  }
}

$('pick').addEventListener('change', ({ target }) => target.files[0] && open(target.files[0]));
const drop = $('drop');
for (const type of ['dragover', 'dragleave', 'drop']) {
  addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    const [dropped] = (type === 'drop' && event.dataTransfer.files) || [];
    if (dropped) open(dropped);
  });
}
media.addEventListener('play', startLive);
media.addEventListener('seeked', () => cleaner?.reset());
media.addEventListener('error', () => media.src && say(text('fileUnreadable')));
$('strength').addEventListener('input', () => {
  $('amount').textContent = `${$('strength').value}%`;
  cleaner?.apply({ strength: strength() });
});
const preview = $('preview');
preview.addEventListener('pointerdown', () => cleaner?.preview(true));
for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) preview.addEventListener(type, () => cleaner?.preview(false));
preview.addEventListener('keydown', ({ key, repeat }) => key === ' ' && !repeat && cleaner?.preview(true));
preview.addEventListener('keyup', ({ key }) => key === ' ' && cleaner?.preview(false));
$('save').addEventListener('click', save);
$('cancel').addEventListener('click', () => job?.abort());
