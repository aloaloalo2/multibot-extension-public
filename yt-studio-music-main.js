// texts go through the extension's translator (i18n.js); without it they stay as written
globalThis.vkT ??= text => text;
// YouTube Studio «Фонотека» (Creator Music): a «→ VideoKey» button beside every free track, dramatic ones included, sends it to the
// VideoKey Studio music library. Runs in the page's world to read each row's track data; the isolated bridge
// (yt-studio-music-bridge.js) passes the request to the background, which catches the download and hands it over.
(() => {
  if (window.__mbVideoKeyMusic) return;
  window.__mbVideoKeyMusic = true;
  const FREE = ["LICENSE_TYPE_YOUTUBE_AUDIO_LIBRARY", "LICENSE_TYPE_CCBY_4"];
  const ROW = "ytmus-entity-list-item-track";
  const words = { send: "→ VideoKey", busy: "…", done: "✓ VideoKey", fail: "⚠ VideoKey" };
  const states = new Map();   // artTrackVideoId -> "busy" | "done" | "fail"
  // the button answers the pointer (user, 2 December 2026: «щоб підсвічувалося… щоб якийсь інтерактив був»)
  const sheet = document.createElement("style");
  sheet.textContent = `
    .mb-videokey-send{margin:0 6px;padding:4px 10px;border:1px solid #3ea6ff55;border-radius:14px;background:transparent;color:#3ea6ff;
      font:500 12px Roboto,Arial,sans-serif;white-space:nowrap;cursor:pointer;transition:transform .15s ease,background .15s ease,border-color .15s ease,box-shadow .15s ease,color .15s ease}
    .mb-videokey-send:hover:not(:disabled){background:#3ea6ff26;border-color:#3ea6ff;color:#8cd0ff;transform:scale(1.08);box-shadow:0 0 12px #3ea6ff66}
    .mb-videokey-send:active:not(:disabled){transform:scale(.96);box-shadow:0 0 4px #3ea6ff55}
    .mb-videokey-send:focus-visible{outline:2px solid #3ea6ff;outline-offset:2px}
    .mb-videokey-send[data-state=busy]{cursor:wait;opacity:.8;animation:mbVideoKeyPulse 1s ease-in-out infinite}
    .mb-videokey-send[data-state=done]{color:#4cd964;border-color:#4cd96466;cursor:default}
    .mb-videokey-send[data-state=fail]{color:#ffb74d;border-color:#ffb74d66}
    .mb-videokey-send[data-state=fail]:hover{background:#ffb74d22;border-color:#ffb74d;color:#ffd08a;box-shadow:0 0 12px #ffb74d55}
    .mb-videokey-skip{margin:0 6px;padding:4px 10px;border:1px dashed #ffffff26;border-radius:14px;color:#ffffff59;font:500 12px Roboto,Arial,sans-serif;white-space:nowrap;cursor:help}
    @keyframes mbVideoKeyPulse{50%{box-shadow:0 0 10px #3ea6ff88}}`;
  (document.head || document.documentElement).append(sheet);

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
  const usable = track => track?.artTrackVideoId && (track.licenseOffers || []).some(o => FREE.includes(o.type));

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
    button.textContent = vkT(words[state === "busy" ? "busy" : state === "done" ? "done" : state === "fail" ? "fail" : "send"]);
    button.disabled = state === "busy" || state === "done";
    button.dataset.state = state || "";
    if (state === "done" && !button.dataset.placed) button.title = vkT("У бібліотеці VideoKey");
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
      button.title = result.ok ? vkT(`У бібліотеці VideoKey: ${result.category || ""}`) : (result.error || vkT("Не вдалося"));
      if (result.ok) button.dataset.placed = "1";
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
      const skip = row.querySelector(":scope .mb-videokey-skip");
      if (!usable(track)) {
        button?.remove();
        const why = track?.artTrackVideoId ? "платна" : "";
        if (!why) { skip?.remove(); continue; }
        if (skip?.dataset.id === track.artTrackVideoId) continue;
        skip?.remove();
        const label = document.createElement("span");
        label.className = "mb-videokey-skip"; label.dataset.id = track.artTrackVideoId; label.textContent = vkT(why);
        label.title = vkT("Трек не з безкоштовної фонотеки, у VideoKey він не йде");
        const place = row.querySelector("ytmus-download-button");
        if (place?.parentElement) place.parentElement.insertBefore(label, place); else row.append(label);
        continue;
      }
      skip?.remove();
      if (button && button.dataset.id === track.artTrackVideoId) { paint(button, track.artTrackVideoId); continue; }
      button?.remove();
      button = document.createElement("button");
      button.type = "button"; button.className = "mb-videokey-send"; button.dataset.id = track.artTrackVideoId;
      button.title = vkT("Додати трек у бібліотеку музики VideoKey Studio");
      button.addEventListener("click", event => { event.stopPropagation(); event.preventDefault(); send(row, button); });
      const anchor = row.querySelector("ytmus-download-button");
      if (anchor?.parentElement) anchor.parentElement.insertBefore(button, anchor); else row.append(button);
      paint(button, track.artTrackVideoId);
    }
  }
  // the tracks the library already has stay «✓ VideoKey» after a reload (user, 2 December 2026: «оновив сторінку… треки,
  // які в мене вже були додані, вони не відмічені»)
  window.addEventListener("message", event => {
    if (event.source !== window || event.data?.type !== "mb-videokey-music-known") return;
    for (const id of event.data.ids || []) if (states.get(id) !== "busy") states.set(id, "done");
    decorate();
  });
  let lastPath = location.pathname;
  setInterval(() => { if (location.pathname !== lastPath) { lastPath = location.pathname; if (lastPath.includes("/creator_music")) window.postMessage({ type: "mb-videokey-music-ask" }, "*"); } }, 1500);
  window.postMessage({ type: "mb-videokey-music-ask" }, "*");
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; decorate(); }, 400); })
    .observe(document.documentElement, { childList: true, subtree: true });
  decorate();
})();
