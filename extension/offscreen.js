const captures = new Map();
let context = null;

async function start(tabId, streamId, settings) {
  stop(tabId);
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
  });
  context ??= new AudioContext({ sampleRate: 48000, latencyHint: 0.03 });
  await context.resume();
  const cleaner = new UnscoreCleaner(context);
  await cleaner.apply({ ...settings, enabled: true });
  const source = context.createMediaStreamSource(stream);
  source.connect(cleaner.input);
  cleaner.output.connect(context.destination);
  captures.set(tabId, { stream, source, cleaner });
  stream.getAudioTracks()[0].addEventListener('ended', () => stop(tabId));
}

function stop(tabId) {
  const capture = captures.get(tabId);
  if (!capture) return;
  captures.delete(tabId);
  capture.source.disconnect();
  capture.cleaner.apply({ enabled: false }).then(() => capture.cleaner.output.disconnect());
  capture.stream.getTracks().forEach((track) => track.stop());
  chrome.runtime.sendMessage({ type: 'capture-ended', tabId, isLast: captures.size === 0 }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'offscreen') return;
  const { type, tabId, streamId, settings } = message;
  if (type === 'settings') captures.forEach(({ cleaner }) => cleaner.apply(settings));
  if (type === 'stop') stop(tabId);
  if (type !== 'start') return;
  start(tabId, streamId, settings).then(
    () => respond({}),
    (error) => respond({ error: error.message }),
  );
  return true;
});

chrome.runtime.onConnect.addListener((port) => {
  if (!port.name.startsWith('capture:')) return;
  const tabId = Number(port.name.split(':')[1]);
  const timer = setInterval(() => {
    const capture = captures.get(tabId);
    port.postMessage(capture ? { state: 'cleaning', stats: capture.cleaner.stats } : { state: 'idle' });
  }, 200);
  port.onMessage.addListener(({ preview }) => captures.get(tabId)?.cleaner.preview(preview));
  port.onDisconnect.addListener(() => {
    clearInterval(timer);
    captures.get(tabId)?.cleaner.preview(false);
  });
});
