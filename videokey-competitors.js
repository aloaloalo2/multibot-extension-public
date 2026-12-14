// texts go through the extension's translator (i18n.js); without it they stay as written
globalThis.vkT ??= text => text;
// A «+ у конкуренти» button on YouTube: beside «Підписатися» on a channel page, on video cards and beside the author on a
// watch page (user, 3 December 2026). It sends the channel's address to the studio; YouTube's markup changes now and then,
// so every place is found by what it holds (a channel link), not by one fragile selector.
(() => {
  const LABEL = '+ у конкуренти';
  const CARDS = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model,ytd-playlist-video-renderer';

  const channelUrl = href => {
    try {
      const url = new URL(href, location.origin);
      if (url.hostname !== 'www.youtube.com') return null;
      const parts = url.pathname.split('/').filter(Boolean);   // a handle may hold letters like «é»: it stays percent-encoded
      if (parts[0] && /^@[^\s/?#]{1,300}$/.test(parts[0])) return 'https://www.youtube.com/' + parts[0];
      if (parts[0] === 'channel' && /^UC[\w-]{22}$/.test(parts[1] || '')) return 'https://www.youtube.com/channel/' + parts[1];
    } catch {}
    return null;
  };
  // channels already in the studio's competitors: their buttons say «✓ конкурент» and do nothing (user, 14 December 2026:
  // «нема такого що канал вже додано і кнопка галочка висить»)
  const known = new Set();
  const key = url => { try { return decodeURIComponent(url).replace(/\/$/, '').toLowerCase(); } catch { return String(url).toLowerCase(); } };
  const mark = button => {
    if (!known.has(key(button.dataset.vk)) || button.dataset.state === 'added') return;
    button.dataset.state = 'added'; button.disabled = true;
    button.textContent = vkT(button.classList.contains('vk-mini') ? '✓ конкурент' : '✓ у конкурентах');
  };
  const markAll = () => document.querySelectorAll('.vk-comp').forEach(mark);
  const refreshKnown = () => {
    try {
      chrome.runtime.sendMessage({type: 'videokeyCompetitorKnown'}, answer => {
        if (chrome.runtime.lastError || !answer) return;
        known.clear(); for (const url of answer.urls || []) known.add(key(url));
        markAll();
      });
    } catch {}
  };
  const channelLink = root => [...root.querySelectorAll('a[href]')].map(a => channelUrl(a.getAttribute('href'))).find(Boolean) || null;

  function press(button, url) {
    if (button.dataset.state === 'busy' || button.dataset.state === 'added') return;
    const before = button.textContent;
    button.dataset.state = 'busy'; button.textContent = '…';
    let finished = false;
    const finish = (state, text) => {
      if (finished) return; finished = true;
      button.dataset.state = state; button.textContent = text; button.title = state === 'error' ? text : '';
      setTimeout(() => { button.dataset.state = ''; button.textContent = before; button.title = ''; }, state === 'error' ? 4500 : 3000);
    };
    try {
      chrome.runtime.sendMessage({type: 'videokeyCompetitorAdd', url}, answer => {
        if (chrome.runtime.lastError || !answer) finish('error', vkT('Студія не відповідає'));
        else if (answer.ok) { finished = true; known.add(key(url)); markAll(); }
        else finish('error', answer.error || vkT('Не вдалося'));
      });
    } catch { finish('error', vkT('Перезавантажте сторінку')); }
  }
  function make(url, mini) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'vk-comp' + (mini ? ' vk-mini' : ''); button.textContent = vkT(mini ? '+ конкурент' : LABEL);
    button.dataset.vk = url;
    queueMicrotask(() => mark(button));
    button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); press(button, url); }, true);
    return button;
  }

  function channelHeader() {
    const url = channelUrl(location.href);
    // YouTube keeps the headers of channels opened before, hidden: the button goes into the one on screen, and a button
    // left in an old header (another channel) is removed
    for (const old of document.querySelectorAll('.vk-comp[data-where=header]')) if (old.dataset.vk !== url || !old.offsetParent) old.remove();
    if (!url) return;
    const visible = element => element && element.offsetParent !== null && element.getBoundingClientRect().width > 0;
    // beside the channel's name (user, 3 December 2026: «біля заголовка можна кнопку»)
    const title = [...document.querySelectorAll('yt-page-header-view-model h1,#page-header h1,ytd-c4-tabbed-header-renderer #channel-name')].find(visible);
    if (!title || document.querySelector('.vk-comp[data-where=header]')) return;
    const button = make(url, false); button.dataset.where = 'header'; button.classList.add('vk-title');
    title.append(button);
  }
  function watchOwner() {
    if (location.pathname !== '/watch') return;
    const owner = document.querySelector('ytd-watch-metadata #owner,#owner ytd-video-owner-renderer,#owner');
    if (!owner || owner.querySelector('.vk-comp')) return;
    const url = channelLink(owner); if (!url) return;
    (owner.querySelector('#subscribe-button')?.parentElement || owner).append(make(url, false));
  }
  function cards() {
    for (const card of document.querySelectorAll(CARDS)) {
      if (card.parentElement?.closest(CARDS)) continue;   // the home page nests a lockup inside a rich item: one button per video
      if (card.querySelector(':scope .vk-comp')) continue;
      const url = channelLink(card); if (!url) continue;
      // beside the channel's name under the video: on the picture YouTube's hover preview covered it (user, 3 December 2026)
      const link = [...card.querySelectorAll('a[href]')].reverse().find(a => channelUrl(a.getAttribute('href')) && a.textContent.trim());
      if (!link) continue;
      link.after(make(url, true));
    }
  }
  let queued = false;
  const scan = () => { queued = false; channelHeader(); watchOwner(); cards(); };
  new MutationObserver(() => { if (!queued) { queued = true; setTimeout(scan, 400); } }).observe(document.documentElement, {childList: true, subtree: true});
  scan();
  refreshKnown();
  // a channel added or removed in the studio meanwhile shows when the tab comes back
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshKnown(); });
})();
