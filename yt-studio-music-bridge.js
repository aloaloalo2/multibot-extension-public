// Passes «→ VideoKey» requests from the «Фонотека» page (yt-studio-music-main.js) to the background and its answer back.
(() => {
  if (window.__mbVideoKeyBridge) return;
  window.__mbVideoKeyBridge = true;
  window.addEventListener("message", event => {
    if (event.source !== window || !event.data) return;
    const { type } = event.data;
    if (type === "mb-videokey-music-disarm") { chrome.runtime.sendMessage({ type: "videokeyMusicDisarm", id: event.data.id }).catch(() => {}); return; }
    if (type !== "mb-videokey-music-arm") return;
    const meta = event.data.meta || {};
    chrome.runtime.sendMessage({ type: "videokeyMusicArm", meta })
      .then(result => window.postMessage({ type: "mb-videokey-music-result", id: meta.id, ...(result || { ok: false, error: "Немає відповіді" }) }, "*"))
      .catch(error => window.postMessage({ type: "mb-videokey-music-result", id: meta.id, ok: false, error: error.message }, "*"));
  });
})();
