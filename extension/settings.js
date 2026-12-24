globalThis.unscoreSettings ??= {
  defaults: { strength: 1, quality: 'auto', off: [] },
  load: () => chrome.storage.local.get(unscoreSettings.defaults),
  siteOf: (url) => new URL(url).hostname.replace(/^(www|m)\./, ''),
  async toggleSite(site) {
    const { off } = await unscoreSettings.load();
    await chrome.storage.local.set({
      off: off.includes(site) ? off.filter((s) => s !== site) : [...off, site],
    });
  },
};
