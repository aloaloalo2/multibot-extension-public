// YouTube Studio «Фонотека» (Creator Music): a «→ VideoKey» button beside every free track sends it to the
// VideoKey Studio music library. Runs in the page's world to read each row's track data; the isolated bridge
// (yt-studio-music-bridge.js) passes the request to the background, which catches the download and hands it over.
(() => {
  if (window.__mbVideoKeyMusic) return;
  window.__mbVideoKeyMusic = true;
  const FREE = ["LICENSE_TYPE_YOUTUBE_AUDIO_LIBRARY", "LICENSE_TYPE_CCBY_4"];
  const ROW = "ytmus-entity-list-item-track";
  const words = { send: "→ VideoKey", busy: "…", done: "✓ VideoKey", fail: "⚠ VideoKey" };
  const states = new Map();   // artTrackVideoId -> "busy" | "done" | "fail"

  const info = track => ({
    id: track.artTrackVideoId,
    title: track.title || "",
    artist: track.artist || (track.artists || []).map(a => a.name || a).join(", "),
    moods: track.moods || [],
    genres: track.genres || [],
    seconds: Number(track.duration?.seconds) || 0,
    licenses: (track.licenseOffers || []).map(offer => offer.type),
    vocals: !!track.includesVocals,
  });
  const usable = track => track?.artTrackVideoId && (track.licenseOffers || []).some(o => FREE.includes(o.type))
    && !(track.moods || []).some(m => /DRAMATIC/.test(m));

  const visible = el => el && el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden";
  const wait = (find, ms = 8000) => new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => { const el = find(); if (el) return resolve(el); if (Date.now() - start > ms) return reject(Error("timeout")); setTimeout(tick, 150); };
    tick();
  });
  const confirmButton = () => [...document.querySelectorAll("ytcp-button, tp-yt-paper-button, button")]
    .find(b => visible(b) && b.closest("tp-yt-paper-dialog, ytcp-dialog, ytmus-download-dialog, [role=dialog]")
      && /^(Скачать|Завантажити|Download)$/i.test((b.innerText || b.textContent || "").trim()));

  function paint(button, id) {
    const state = states.get(id);
    button.textContent = words[state === "busy" ? "busy" : state === "done" ? "done" : state === "fail" ? "fail" : "send"];
    button.disabled = state === "busy" || state === "done";
    button.dataset.state = state || "";
  }

  async function send(row, button) {
    const track = row.track || row.data || row.__data?.track;
    if (!usable(track)) return;
    const meta = info(track);
    states.set(meta.id, "busy"); paint(button, meta.id);
    const reply = new Promise(resolve => {
      const listen = event => {
        if (event.source !== window || event.data?.type !== "mb-videokey-music-result" || event.data.id !== meta.id) return;
        window.removeEventListener("message", listen); resolve(event.data);
      };
      window.addEventListener("message", listen);
      setTimeout(() => { window.removeEventListener("message", listen); resolve({ ok: false, error: "Студія не відповіла" }); }, 120000);
    });
    window.postMessage({ type: "mb-videokey-music-arm", meta }, "*");
    try {
      await new Promise(r => setTimeout(r, 300));   // the background is armed before the download starts
      const download = row.querySelector("ytmus-download-button ytcp-icon-button, ytmus-download-button button, ytmus-download-button");
      if (!download) throw Error("Немає кнопки завантаження");
      download.click();
      const ok = await wait(confirmButton).catch(() => null);
      if (ok) ok.click();
      const result = await reply;
      states.set(meta.id, result.ok ? "done" : "fail");
      button.title = result.ok ? `У бібліотеці VideoKey: ${result.category || ""}` : (result.error || "Не вдалося");
    } catch (error) {
      window.postMessage({ type: "mb-videokey-music-disarm", id: meta.id }, "*");
      states.set(meta.id, "fail"); button.title = error.message;
    }
    paint(button, meta.id);
  }

  function decorate() {
    for (const row of document.querySelectorAll(ROW)) {
      const track = row.track || row.data || row.__data?.track;
      let button = row.querySelector(":scope .mb-videokey-send");
      if (!usable(track)) { button?.remove(); continue; }
      if (button && button.dataset.id === track.artTrackVideoId) { paint(button, track.artTrackVideoId); continue; }
      button?.remove();
      button = document.createElement("button");
      button.type = "button"; button.className = "mb-videokey-send"; button.dataset.id = track.artTrackVideoId;
      button.title = "Додати трек у бібліотеку музики VideoKey Studio";
      Object.assign(button.style, { margin: "0 6px", padding: "4px 10px", border: "1px solid #3ea6ff55", borderRadius: "14px",
        background: "transparent", color: "#3ea6ff", font: "500 12px Roboto, Arial, sans-serif", cursor: "pointer", whiteSpace: "nowrap" });
      button.addEventListener("click", event => { event.stopPropagation(); event.preventDefault(); send(row, button); });
      const anchor = row.querySelector("ytmus-download-button");
      if (anchor?.parentElement) anchor.parentElement.insertBefore(button, anchor); else row.append(button);
      paint(button, track.artTrackVideoId);
    }
  }
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; decorate(); }, 400); })
    .observe(document.documentElement, { childList: true, subtree: true });
  decorate();
})();
