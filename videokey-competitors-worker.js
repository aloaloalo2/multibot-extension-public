// «+ у конкуренти» on YouTube (videokey-competitors.js): adds the channel to the local VideoKey Studio's shared list of
// competitors (POST /api/competitors). The content script cannot reach the studio's localhost from youtube.com; this can.
const VIDEOKEY_COMPETITORS_URL = "http://127.0.0.1:8770/api/competitors";

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // the channels already added, so their buttons show «✓» (user, 14 December 2026)
  if (msg?.type === "videokeyCompetitorKnown") {
    fetch(VIDEOKEY_COMPETITORS_URL + "/known").then(response => response.ok ? response.json() : { urls: [] })
      .then(body => reply({ urls: Array.isArray(body.urls) ? body.urls : [] })).catch(() => reply({ urls: [] }));
    return true;
  }
  if (msg?.type !== "videokeyCompetitorAdd") return false;
  if (!sender.url?.startsWith("https://www.youtube.com/") || typeof msg.url !== "string" || msg.url.length > 400) {
    reply({ ok: false, error: "Невідомий канал" });
    return false;
  }
  fetch(VIDEOKEY_COMPETITORS_URL, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: msg.url }),
  }).then(async response => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) { reply({ ok: false, error: body.error || `Студія відповіла ${response.status}` }); return; }
    reply({ ok: true });
  }).catch(() => reply({ ok: false, error: "Відкрийте VideoKey Studio і спробуйте ще раз" }));
  return true;
});
