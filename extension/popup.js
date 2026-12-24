const $ = (id) => document.getElementById(id);
const text = (key, ...values) => chrome.i18n.getMessage(key, values);
const send = async (message) => {
  const { error } = await chrome.runtime.sendMessage(message);
  if (error) throw new Error(error);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = text('@@bidi_dir');
document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = text(el.dataset.i18n)));

let tab = null;
let site = null;
let port = null;
let state = 'none';
let captured = false;

const HINTS = { blocked: 'hintBlocked', reload: 'hintReload', waiting: 'hintWaiting', permission: 'hintPermission', failed: 'hintFailed' };
const LABELS = { cleaning: 'stateCleaning', idle: 'stateIdle', off: 'stateOff', none: 'stateNone', unsupported: 'stateUnsupported' };

function show(next, stats) {
  state = next;
  const on = ['cleaning', 'idle', 'waiting'].includes(state);
  $('power').disabled = state === 'unsupported';
  $('power').setAttribute('aria-pressed', on);
  $('state').textContent = text(LABELS[state] ?? 'stateNone');
  $('hint').hidden = !(state in HINTS);
  $('hint').textContent = state in HINTS ? text(HINTS[state]) : '';
  $('live').hidden = state !== 'cleaning';
  if (!stats) return;
  const loudness = (level) => Math.min(1, Math.max(0, 1 + Math.log10(level + 1e-6) / 3));
  $('voice').value = loudness(stats.voice);
  $('removed').value = loudness(Math.sqrt(Math.max(0, stats.input ** 2 - stats.voice ** 2)));
}

function connect() {
  port?.disconnect();
  const current = captured
    ? chrome.runtime.connect({ name: `capture:${tab.id}` })
    : chrome.tabs.connect(tab.id, { name: 'popup' });
  port = current;
  return new Promise((resolve) => {
    current.onMessage.addListener((message) => {
      if (port !== current) return;
      show(message.state, message.stats);
      resolve(true);
    });
    current.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      resolve(false);
      if (port !== current) return;
      port = null;
      setTimeout(() => port ?? connect(), 1000);
    });
  });
}

async function capture() {
  if (!(await chrome.permissions.contains({ permissions: ['tabCapture'] }))) {
    await chrome.storage.session.set({ captureAfterGrant: tab.id });
    const granted = await chrome.permissions.request({ permissions: ['tabCapture'] });
    if (granted) show('permission');
    return;
  }
  await send({ type: 'start-capture', tabId: tab.id });
  captured = true;
  await connect();
}

async function clean() {
  await send({ type: 'clean-tab', tabId: tab.id }).catch(() => {});
  const { off } = await unscoreSettings.load();
  if (off.includes(site)) await unscoreSettings.toggleSite(site);
  await connect();
  await wait(700);
  const { audible } = await chrome.tabs.get(tab.id);
  if (state === 'blocked' || state === 'none' || (state === 'idle' && audible)) await capture();
}

async function onPower() {
  if (captured) {
    await send({ type: 'stop-capture', tabId: tab.id });
    captured = false;
    return show('none');
  }
  if (['none', 'blocked', 'permission', 'failed'].includes(state)) return clean();
  if (state === 'reload') return chrome.tabs.reload(tab.id);
  const { audible } = await chrome.tabs.get(tab.id);
  if (state === 'idle' && audible) return capture();
  await unscoreSettings.toggleSite(site);
}

async function setUpAlways() {
  const origin = `*://${new URL(tab.url).hostname}/*`;
  const builtIn = await chrome.permissions.contains({ origins: [tab.url] });
  const removable = (await chrome.permissions.getAll()).origins?.includes(origin);
  if (builtIn && !removable) return;
  $('always-row').hidden = false;
  $('always').checked = Boolean(removable);
  $('always-label').textContent = text('always', site);
  $('always').addEventListener('change', async ({ target }) => {
    const action = target.checked ? 'request' : 'remove';
    const done = await chrome.permissions[action]({ origins: [origin] });
    if (!done) target.checked = !target.checked;
  });
}

async function setUpSettings() {
  const settings = await unscoreSettings.load();
  const paint = () => ($('strength-value').textContent = `${$('strength').value}%`);
  $('strength').value = Math.round(settings.strength * 100);
  $('light').checked = settings.quality === 'light';
  paint();
  $('strength').addEventListener('input', () => {
    paint();
    chrome.storage.local.set({ strength: $('strength').value / 100 });
  });
  $('light').addEventListener('change', ({ target }) =>
    chrome.storage.local.set({ quality: target.checked ? 'light' : 'auto' }));
}

async function showOtherTabs(tabs) {
  const others = Object.entries(tabs).filter(([id, t]) => Number(id) !== tab.id && t.state === 'cleaning');
  $('others').hidden = !others.length;
  $('other-list').replaceChildren(...others.map(([id, { title }]) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title || text('untitled');
    button.addEventListener('click', async () => {
      const target = await chrome.tabs.update(Number(id), { active: true });
      await chrome.windows.update(target.windowId, { focused: true });
    });
    item.append(button);
    return item;
  }));
}

function setUpPreview() {
  const preview = (on) => port?.postMessage({ preview: on });
  const button = $('preview');
  button.addEventListener('pointerdown', () => preview(true));
  for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, () => preview(false));
  button.addEventListener('keydown', ({ key, repeat }) => key === ' ' && !repeat && preview(true));
  button.addEventListener('keyup', ({ key }) => key === ' ' && preview(false));
}

async function start() {
  const { tab: requested } = Object.fromEntries(new URLSearchParams(location.search));
  tab = requested
    ? await chrome.tabs.get(Number(requested))
    : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  await setUpSettings();
  setUpPreview();
  const { tabs = {}, captureAfterGrant } = await chrome.storage.session.get(['tabs', 'captureAfterGrant']);
  showOtherTabs(tabs);
  const command = (await chrome.commands.getAll()).find(({ name }) => name === 'toggle');
  $('shortcut').hidden = !command?.shortcut;
  $('shortcut').textContent = command?.shortcut ?? '';

  if (!/^https?:/.test(tab?.url ?? '')) return show('unsupported');
  site = unscoreSettings.siteOf(tab.url);
  $('where').textContent = site;
  captured = Boolean(tabs[tab.id]?.captured);
  await setUpAlways();
  $('power').addEventListener('click', () => onPower().catch(() => show('failed')));
  if (!(await connect())) show('none');

  if (captureAfterGrant === undefined) return;
  await chrome.storage.session.remove('captureAfterGrant');
  if (captureAfterGrant === tab.id && !captured) await capture().catch(() => show('failed'));
}

start();
