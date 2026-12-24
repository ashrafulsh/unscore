importScripts('settings.js');

const SCRIPTS = ['settings.js', 'cleaner-node.js', 'content.js'];
const STYLES = ['content.css'];
const BADGES = { cleaning: ['ON', '#2f5bff'], blocked: ['!', '#ff5d8a'], reload: ['!', '#ff5d8a'], waiting: ['…', '#5b6282'] };
const BUILT_IN = chrome.runtime.getManifest().host_permissions;

let sessionWrites = Promise.resolve();
function updateTabs(change) {
  sessionWrites = sessionWrites.then(async () => {
    const { tabs = {} } = await chrome.storage.session.get('tabs');
    change(tabs);
    await chrome.storage.session.set({ tabs });
  });
  return sessionWrites;
}

async function setTab(tabId, patch) {
  await updateTabs((tabs) => {
    tabs[tabId] = { ...tabs[tabId], ...patch };
  });
  const [text, color] = BADGES[patch.state] ?? ['', '#000000'];
  await chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  await chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
}

async function inject(tabId) {
  const target = { tabId, allFrames: true };
  await chrome.scripting.insertCSS({ target, files: STYLES });
  await chrome.scripting.executeScript({ target, files: SCRIPTS });
}

async function syncGrantedSites() {
  const { origins = [] } = await chrome.permissions.getAll();
  const matches = origins.filter((origin) => !BUILT_IN.includes(origin));
  await chrome.scripting.unregisterContentScripts({ ids: ['granted'] }).catch(() => {});
  if (!matches.length) return;
  await chrome.scripting.registerContentScripts([
    { id: 'granted', matches, js: SCRIPTS, css: STYLES, allFrames: true, runAt: 'document_idle' },
  ]);
}

async function injectOpenTabs(url) {
  const tabs = await chrome.tabs.query({ url });
  await Promise.allSettled(tabs.map((tab) => inject(tab.id)));
}

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
    justification: 'Remove background music from the audio of the tab you chose and play the result.',
  });
}

async function startCapture(tabId) {
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  await ensureOffscreen();
  const settings = await unscoreSettings.load();
  const { error } = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'start', tabId, streamId, settings });
  if (error) throw new Error(error);
  const tab = await chrome.tabs.get(tabId);
  await setTab(tabId, { state: 'cleaning', captured: true, title: tab.title });
}

async function stopCapture(tabId) {
  await chrome.runtime.sendMessage({ target: 'offscreen', type: 'stop', tabId }).catch(() => {});
}

async function captureEnded(tabId, isLast) {
  await setTab(tabId, { state: 'idle', captured: false });
  if (isLast) await chrome.offscreen.closeDocument().catch(() => {});
}

async function cleanTab(tabId) {
  await updateTabs((tabs) => {
    tabs[tabId] = { ...tabs[tabId], chosen: true };
  });
  await inject(tabId);
}

const requests = {
  'clean-tab': ({ tabId }) => cleanTab(tabId),
  'start-capture': ({ tabId }) => startCapture(tabId),
  'stop-capture': ({ tabId }) => stopCapture(tabId),
};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target === 'offscreen') return;
  if (message.type === 'state' && sender.tab) {
    chrome.storage.session.get('tabs').then(({ tabs = {} }) => {
      if (tabs[sender.tab.id]?.captured) return;
      if (sender.frameId && message.state === 'idle') return;
      setTab(sender.tab.id, { state: message.state, title: sender.tab.title ?? message.title });
    });
    return;
  }
  if (message.type === 'capture-ended') {
    captureEnded(message.tabId, message.isLast);
    return;
  }
  requests[message.type]?.(message).then(
    () => respond({}),
    (error) => respond({ error: error.message }),
  );
  return message.type in requests;
});

chrome.tabs.onUpdated.addListener(async (tabId, { status, title }) => {
  if (title) {
    updateTabs((tabs) => {
      if (tabs[tabId]) tabs[tabId].title = title;
    });
  }
  if (status !== 'complete') return;
  const { tabs = {} } = await chrome.storage.session.get('tabs');
  if (tabs[tabId]?.captured) return setTab(tabId, { state: 'cleaning' });
  if (tabs[tabId]?.chosen) inject(tabId).catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => {
  updateTabs((tabs) => {
    delete tabs[tabId];
  });
});

chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  if (!origins.length) return;
  await syncGrantedSites();
  await injectOpenTabs(origins);
});
chrome.permissions.onRemoved.addListener(syncGrantedSites);

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !(await chrome.offscreen.hasDocument())) return;
  const settings = await unscoreSettings.load();
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'settings', settings }).catch(() => {});
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle' || !tab?.id) return;
  const { tabs = {} } = await chrome.storage.session.get('tabs');
  const known = tabs[tab.id];
  if (known?.captured) return stopCapture(tab.id);
  if (known?.state) return unscoreSettings.toggleSite(unscoreSettings.siteOf(tab.url));
  cleanTab(tab.id).catch(() => {});
});

chrome.runtime.onInstalled.addListener(() => {
  syncGrantedSites();
  injectOpenTabs(BUILT_IN);
});
