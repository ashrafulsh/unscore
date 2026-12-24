(() => {
  if (globalThis.unscoreContent) return;
  globalThis.unscoreContent = true;

  const site = unscoreSettings.siteOf([...location.ancestorOrigins].at(-1) ?? location.href);
  const sources = new Map();
  let settings = unscoreSettings.defaults;
  let context = null;
  let cleaner = null;
  let state = 'idle';
  let suspendTimer = 0;

  const enabled = () => !settings.off.includes(site);
  const playing = (media) => !media.paused && !media.ended;
  const mediaElements = () => document.querySelectorAll('video, audio');

  function setState(next) {
    if (state === next) return;
    state = next;
    chrome.runtime.sendMessage({ type: 'state', state, site, title: document.title }).catch(() => {});
  }

  function isReadable(media) {
    if (media.srcObject instanceof MediaStream || media.mediaKeys) return false;
    const source = media.currentSrc || media.src;
    if (!source || /^(blob|data):/.test(source)) return true;
    return new URL(source, location.href).origin === location.origin || media.crossOrigin !== null;
  }

  async function runningContext() {
    context ??= new AudioContext({ sampleRate: 48000, latencyHint: 0.03 });
    if (context.state !== 'running') {
      const timeout = new Promise((resolve) => setTimeout(resolve, 1000));
      await Promise.race([context.resume().catch(() => {}), timeout]);
    }
    return context.state === 'running';
  }

  async function attach(media) {
    mountPlayerButton(media);
    if (!playing(media)) return;
    if (!sources.has(media)) {
      if (!enabled()) return setState('off');
      if (!isReadable(media)) return setState('blocked');
      if (!(await runningContext())) return setState('waiting');
      if (sources.has(media)) return;
      cleaner ??= new UnscoreCleaner(context);
      try {
        await cleaner.apply({ ...settings, enabled: true });
        if (sources.has(media)) return;
        const source = context.createMediaElementSource(media);
        sources.set(media, source);
        source.connect(cleaner.input);
        cleaner.output.connect(context.destination);
      } catch (error) {
        return setState(error.name === 'InvalidStateError' ? 'reload' : 'blocked');
      }
    }
    clearTimeout(suspendTimer);
    if (!(await runningContext())) return setState('waiting');
    setState(enabled() ? 'cleaning' : 'off');
  }

  function onStop() {
    if ([...sources.keys()].some(playing)) return;
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => {
      if ([...sources.keys()].some(playing)) return;
      context?.suspend();
      if (enabled()) setState('idle');
    }, 1500);
  }

  function refresh() {
    cleaner?.apply({ ...settings, enabled: enabled() });
    document.querySelectorAll('.unscore-button').forEach(paintButton);
    if (!enabled()) return setState('off');
    if (state === 'off') setState('idle');
    for (const media of mediaElements()) attach(media);
  }

  function paintButton(button) {
    const label = chrome.i18n.getMessage(enabled() ? 'playerOn' : 'playerOff');
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', enabled());
  }

  function mountPlayerButton(media) {
    const controls = media.closest('.html5-video-player')?.querySelector('.ytp-right-controls');
    if (!controls || controls.querySelector('.unscore-button')) return;
    const button = document.createElement('button');
    button.className = 'ytp-button unscore-button';
    const icon = document.createElement('span');
    icon.className = 'unscore-icon';
    button.append(icon);
    button.addEventListener('click', () => unscoreSettings.toggleSite(site));
    paintButton(button);
    controls.prepend(button);
  }

  const onMedia = (type, handler) =>
    document.addEventListener(type, ({ target }) => target instanceof HTMLMediaElement && handler(target), true);
  onMedia('playing', attach);
  onMedia('pause', onStop);
  onMedia('ended', onStop);
  onMedia('emptied', () => cleaner?.reset());
  onMedia('seeked', () => cleaner?.reset());

  for (const type of ['pointerdown', 'keydown']) {
    document.addEventListener(type, () => state === 'waiting' && mediaElements().forEach(attach), true);
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'popup') return;
    const report = () => {
      if (window === top || state !== 'idle') port.postMessage({ state, stats: cleaner?.stats, title: document.title });
    };
    const timer = setInterval(report, 200);
    report();
    port.onMessage.addListener(({ preview }) => cleaner?.preview(preview));
    port.onDisconnect.addListener(() => {
      clearInterval(timer);
      cleaner?.preview(false);
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      settings = { ...settings, [key]: newValue ?? unscoreSettings.defaults[key] };
    }
    refresh();
  });

  unscoreSettings.load().then((loaded) => {
    settings = loaded;
    refresh();
  });
})();
