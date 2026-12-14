// The background of VideoKey Extension. It does three things, each in its own file:
//   yt-studio-summary-worker.js    reads the reports of YouTube Studio the author asked to refresh;
//   videokey-music-worker.js       hands a track from YouTube's «Фонотека» to VideoKey Studio on this computer;
//   videokey-competitors-worker.js adds a YouTube channel to the studio's list of competitors.
// The extension talks to two places only: YouTube and the studio at http://127.0.0.1:8770 on the same computer.
importScripts("yt-studio-summary-worker.js", "videokey-music-worker.js", "videokey-competitors-worker.js");

// The toolbar icon turns into a funnel on a YouTube tab while «Прятать большие каналы» is on. It is painted on tab
// events only: touching the icon while the worker starts swallows the click that opened the popup.
const ICON_ON = { 16: "icons/filter16.png", 32: "icons/filter32.png", 48: "icons/filter48.png", 128: "icons/filter128.png" };
const ICON_OFF = { 16: "icons/videokey-16.png", 32: "icons/videokey-32.png", 48: "icons/videokey-48.png", 128: "icons/videokey-128.png" };
const isYouTube = url => /^https?:\/\/(www\.)?youtube\.com\//.test(url || "");

async function paintTab(tab) {
  if (!tab || tab.id == null) return;
  let on = false;
  try { on = !!(await chrome.storage.local.get(["ytfOn"])).ytfOn && isYouTube(tab.url); } catch (_) {}
  try { await chrome.action.setIcon({ tabId: tab.id, path: on ? ICON_ON : ICON_OFF }); } catch (_) {}
  try { await chrome.action.setTitle({ tabId: tab.id, title: on ? "Фильтр YouTube включён" : "VideoKey Extension" }); } catch (_) {}
}

chrome.tabs.onActivated.addListener(async ({ tabId }) => { paintTab(await chrome.tabs.get(tabId).catch(() => null)); });
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.status === "complete" || change.url) paintTab(tab); });
chrome.storage.onChanged.addListener(async change => {
  if (!change.ytfOn) return;
  try { for (const tab of await chrome.tabs.query({ url: "*://www.youtube.com/*" })) paintTab(tab); } catch (_) {}
});
