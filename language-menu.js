// The popup's language switch, as on the VideoKey site (user, 13 December 2026: «додай букви і як зазвичай», «дизайн…
// як на сайт», «справа зверху»): a small round button with the flag and the code in the top right corner, the list of
// languages under it with a flag, the name and the code. Flags are drawn as SVG, as on the site, so Windows shows them too;
// Russian has a globe.
(() => {
  'use strict';
  const i18n = globalThis.vkI18n;
  if (!i18n) return;
  const button = document.getElementById('vkLanguage');
  const list = document.getElementById('vkLanguageList');
  if (!button || !list) return;
  const SHORT = { uk: 'UA', en: 'EN', ru: 'RU', pl: 'PL', de: 'DE', fr: 'FR', it: 'IT', es: 'ES' };
  const FLAG = (body, box = '0 0 30 20') => `<svg class="flag" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
  const stripes = (colours, across) => colours.map((c, i) => across
    ? `<rect x="${i * 30 / colours.length}" width="${30 / colours.length + .1}" height="20" fill="${c}"/>`
    : `<rect y="${i * 20 / colours.length}" width="30" height="${20 / colours.length + .1}" fill="${c}"/>`).join('');
  const FLAGS = {
    en: FLAG('<rect width="60" height="30" fill="#012169"/><path d="M0 0l60 30M60 0L0 30" stroke="#fff" stroke-width="6"/>' +
      '<path d="M0 0l60 30M60 0L0 30" stroke="#C8102E" stroke-width="2"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/>' +
      '<path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/>', '0 0 60 30'),
    pl: FLAG(stripes(['#fff', '#DC143C'])),
    de: FLAG(stripes(['#000', '#DD0000', '#FFCE00'])),
    fr: FLAG(stripes(['#0055A4', '#fff', '#EF4135'], true)),
    it: FLAG(stripes(['#009246', '#fff', '#CE2B37'], true)),
    es: FLAG(stripes(['#AA151B', '#F1BF00', '#F1BF00', '#AA151B'])),
    uk: FLAG(stripes(['#0057B7', '#FFD700'])),
    ru: '<svg class="flag globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/></svg>',
  };
  list.innerHTML = i18n.languages.map(item =>
    `<button type="button" role="menuitemradio" data-language="${item.code}">${FLAGS[item.code]}<span>${item.name}</span><small>${SHORT[item.code]}</small></button>`).join('');
  function paint() {
    button.innerHTML = `<span class="vkLanguageCurrent">${FLAGS[i18n.lang] || ''}${SHORT[i18n.lang] || i18n.lang.toUpperCase()}</span>`;
    const current = i18n.languages.find(item => item.code === i18n.lang);
    button.title = current ? current.name : '';
    button.setAttribute('aria-label', button.title);
    for (const option of list.querySelectorAll('[data-language]')) option.setAttribute('aria-checked', String(option.dataset.language === i18n.lang));
  }
  const close = () => { list.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  button.addEventListener('click', event => {
    event.stopPropagation();
    list.hidden = !list.hidden;
    button.setAttribute('aria-expanded', String(!list.hidden));
  });
  list.addEventListener('click', event => {
    const option = event.target.closest('[data-language]');
    if (!option) return;
    i18n.choose(option.dataset.language);
    close();
  });
  document.addEventListener('click', event => { if (!list.hidden && !list.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !list.hidden) { close(); button.focus(); } });
  i18n.onChange(paint);
  paint();
  // the studio's language on this computer, for an author who has not picked one here
  fetch('http://127.0.0.1:8770/api/ui-language').then(response => response.ok ? response.json() : null)
    .then(data => { if (data?.language) i18n.studio(data.language); }).catch(() => {});
})();
