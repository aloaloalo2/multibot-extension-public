// «→ VideoKey» in YouTube Studio's «Фонотека»: the page starts YouTube's own download of the track, this worker
// catches that download, hands the finished file to the local VideoKey Studio (POST /api/music-library/import)
// and removes it from «Завантаження» once the studio has its copy.
const VIDEOKEY_MUSIC_URL = "http://127.0.0.1:8770/api/music-library/import";
const videokeyMusicPending = [];   // {meta, reply, armed, downloadId, timer}

function videokeyMusicFinish(entry, result) {
  const at = videokeyMusicPending.indexOf(entry);
  if (at >= 0) videokeyMusicPending.splice(at, 1);
  clearTimeout(entry.timer);
  try { entry.reply(result); } catch (_) {}
}

async function videokeyMusicHandOver(entry, item) {
  try {
    const response = await fetch(VIDEOKEY_MUSIC_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...entry.meta, path: item.filename }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(body.error || `Студія відповіла ${response.status}`);
    await chrome.downloads.removeFile(item.id).catch(() => {});
    await chrome.downloads.erase({ id: item.id }).catch(() => {});
    videokeyMusicFinish(entry, { ok: true, category: body.track?.category || "" });
  } catch (error) {
    const offline = error instanceof TypeError;   // fetch could not reach the studio
    videokeyMusicFinish(entry, { ok: false, error: offline ? "Відкрийте VideoKey Studio і спробуйте ще раз" : error.message });
  }
}

chrome.downloads?.onCreated.addListener(item => {
  const entry = videokeyMusicPending.find(p => p.downloadId == null && Date.now() - p.armed < 60000);
  if (entry) entry.downloadId = item.id;
});

chrome.downloads?.onChanged.addListener(async delta => {
  const entry = videokeyMusicPending.find(p => p.downloadId === delta.id);
  if (!entry || !delta.state) return;
  if (delta.state.current === "interrupted") return videokeyMusicFinish(entry, { ok: false, error: "Завантаження перервано" });
  if (delta.state.current !== "complete") return;
  const [item] = await chrome.downloads.search({ id: delta.id });
  if (!item?.filename) return videokeyMusicFinish(entry, { ok: false, error: "Файл не знайдено" });
  videokeyMusicHandOver(entry, item);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "videokeyMusicDisarm") {
    const entry = videokeyMusicPending.find(p => p.meta.id === msg.id && p.downloadId == null);
    if (entry) videokeyMusicFinish(entry, { ok: false, error: "Скасовано" });
    return false;
  }
  if (msg?.type === "videokeyMusicKnown") {   // the tracks the studio's library already has, to show «✓ VideoKey» after a reload
    fetch(VIDEOKEY_MUSIC_URL.replace("/import", "/ids"))
      .then(response => response.ok ? response.json() : { ids: [] })
      .then(body => reply({ ids: Array.isArray(body.ids) ? body.ids : [] }))
      .catch(() => reply({ ids: [] }));
    return true;
  }
  if (msg?.type !== "videokeyMusicArm") return false;
  if (!sender.url?.startsWith("https://studio.youtube.com/") || !/^[A-Za-z0-9_-]{6,40}$/.test(msg.meta?.id || "")) {
    reply({ ok: false, error: "Невідомий трек" });
    return false;
  }
  const entry = { meta: msg.meta, reply, armed: Date.now(), downloadId: null };
  entry.timer = setTimeout(() => videokeyMusicFinish(entry, { ok: false, error: "YouTube не почав завантаження" }), 110000);
  videokeyMusicPending.push(entry);
  return true;
});
