// The popup of VideoKey Extension: the switches of the YouTube manager. Every switch is kept in chrome.storage.local
// and the page scripts (yt-filter.js, yt-studio-*.js) follow it at once.

// Сам фильтр живёт в yt-filter.js на странице YouTube, попап только хранит
// настройки: галочку и число. Обмен через chrome.storage, контент-скрипт
// слушает изменения и перерисовывает выдачу сразу.
const ytfOnEl = document.getElementById("ytfOn");
const ytfLimitEl = document.getElementById("ytfLimit");
const ytfLimitRow = document.getElementById("ytfLimitRow");
const YTF_DEF = 15000, YTF_MAX = 30000;   // значение по умолчанию и потолок

// Разряды разделяем пробелом: 5 000 читается быстрее, чем 5000
// (пользователь, 2026-08-24). Пробел неразрывный, иначе число может
// перенестись по строке. Из-за разделителя поле стало текстовым.
const ytfNum = (v) => +String(v).replace(/\D/g, "") || 0;
const ytfFmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

// Больше тридцати тысяч вводить нельзя (пользователь, 2026-08-21): фильтр
// задуман под мелкие каналы, а с большим порогом он просто ничего не прячет.
function ytfClamp() {
  const n = ytfNum(ytfLimitEl.value);
  return n > YTF_MAX ? YTF_MAX : n;
}

// Перерисовываем поле с разделителем и возвращаем курсор на место. Считаем,
// сколько цифр стояло левее курсора, и после переформатирования ставим его
// после того же по счёту разряда: иначе курсор прыгал бы в конец на каждой
// набранной цифре и число посреди строки было бы не поправить.
function ytfPaint() {
  const el = ytfLimitEl;
  const dig = el.value.slice(0, el.selectionStart ?? el.value.length)
                      .replace(/\D/g, "").length;
  const n = ytfClamp();
  el.value = n ? ytfFmt(n) : "";
  let i = 0, seen = 0;
  while (i < el.value.length && seen < dig) {
    if (/\d/.test(el.value[i])) seen++;
    i++;
  }
  el.setSelectionRange(i, i);
}

// Поле и «Применить» показываем только при поставленной галочке: без неё
// настраивать нечего (пользователь, 2026-08-21).

// Значок красит и фоновый воркер, и попап. Воркер в Chrome засыпает, и если
// галочку поставили, пока он спал, воронка не загоралась (пользователь 2026-08-21:
// «зашёл на ютуб, но не светится фильтр»). Попап делает то же самое при открытии
// и при каждом переключении, так что состояние сходится в любом случае.
async function ytfIcon(on) {
  // Красим ТОЛЬКО текущую вкладку и только если это YouTube: на остальных
  // вкладках должен остаться обычный значок.
  try {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!t) return;
    const yt = /^https?:\/\/(www\.)?youtube\.com\//.test(t.url || "");
    const p = (on && yt)
      ? { 16: "icons/filter16.png", 32: "icons/filter32.png", 48: "icons/filter48.png", 128: "icons/filter128.png" }
      : { 16: "icons/videokey-16.png", 32: "icons/videokey-32.png", 48: "icons/videokey-48.png", 128: "icons/videokey-128.png" };
    await chrome.action.setIcon({ tabId: t.id, path: p });
    await chrome.action.setTitle({ tabId: t.id,
      title: (on && yt) ? "Фильтр YouTube включён" : "VideoKey Extension" });
  } catch (e) {}
}

function ytfRows() {
  ytfLimitRow.hidden = !ytfOnEl.checked;
}

chrome.storage.local.get(["ytfOn", "ytfLimit"], (r) => {
  r = r || {};
  ytfOnEl.checked = !!r.ytfOn;
  const v = Math.min(ytfNum(r.ytfLimit), YTF_MAX) || (r.ytfOn ? YTF_DEF : 0);
  ytfLimitEl.value = v ? ytfFmt(v) : "";
  ytfRows(); ytfIcon(ytfOnEl.checked);
});
// Кнопки «Применить» нет, фильтр применяется сразу: пользователь 2026-08-21
// «кнопку применить не надо, оно и так применяет норм». От дёрганья на каждую
// нажатую цифру спасает задержка в контент-скрипте.
ytfOnEl.addEventListener("change", () => {
  // Поставили галочку с пустым полем — сразу подставляем пятнадцать тысяч,
  // чтобы не приходилось вбивать число руками (пользователь, 2026-08-21).
  if (ytfOnEl.checked && !ytfClamp()) ytfLimitEl.value = ytfFmt(YTF_DEF);
  chrome.storage.local.set({ ytfOn: ytfOnEl.checked, ytfLimit: ytfClamp() });
  ytfRows(); ytfIcon(ytfOnEl.checked);
});
ytfLimitEl.addEventListener("input", () => {
  ytfPaint();
  chrome.storage.local.set({ ytfLimit: ytfClamp() });
});

// «Показать доход». Раньше этот ползунок стоял в шапке блока и выключал весь
// менеджер целиком. Пользователь 2026-08-24 попросил убрать его из шапки
// и поставить к RPM, чтобы доход включался отдельно. Поле RPM открывается
// вместе с ним, как «Подписчиков до» открывается вместе с прятанием каналов.
// Ключ в хранилище остался прежний, ytmOn, чтобы не терять настройку.
const ytmOnEl = document.getElementById("ytmOn");
const ytfRpmRowEl = document.getElementById("ytfRpmRow");

function ytmPaint(on) {
  ytmOnEl.checked = on;
  ytfRpmRowEl.hidden = !on;
}

// По умолчанию включено: у кого расширение уже стояло, ничего не пропадает.
chrome.storage.local.get(["ytmOn"], (r) => {
  ytmPaint((r || {}).ytmOn !== false);
});

ytmOnEl.addEventListener("change", () => {
  const on = ytmOnEl.checked;
  ytmPaint(on);
  chrome.storage.local.set({ ytmOn: on });
});

// «Аналитика канала» включает и выключает табличку средних показателей
// рядом с заголовком страниц «Инсайты» в YouTube Studio
// (yt-studio-summary.js). По умолчанию включено, как и было до появления
// переключателя.
const ytsOnEl = document.getElementById("ytsOn");
chrome.storage.local.get(["ytsOn"], (r) => {
  ytsOnEl.checked = (r || {}).ytsOn !== false;
});
ytsOnEl.addEventListener("change", () => {
  chrome.storage.local.set({ ytsOn: ytsOnEl.checked });
});
// «CTR роликов»: колонки CTR в списке роликов «Контент»
// (yt-studio-efficiency.js). По умолчанию включено.
const ytsEffEl = document.getElementById("ytsEff");
chrome.storage.local.get(["ytsEff"], (r) => {
  ytsEffEl.checked = (r || {}).ytsEff !== false;
});
ytsEffEl.addEventListener("change", () => {
  chrome.storage.local.set({ ytsEff: ytsEffEl.checked });
});


// ── RPM и доход ──────────────────────────────────────────────────────────
// Доход считается как просмотры за месяц, делённые на тысячу и умноженные
// на RPM. Значение по умолчанию два доллара, шаг переключателя полдоллара
// (пользователь, 2026-08-22). Число уходит в хранилище, а показывает его
// контент-скрипт прямо в шапке канала рядом с просмотрами.
const ytfRpmEl = document.getElementById("ytfRpm");
const RPM_DEF = 2, RPM_STEP = 0.5, RPM_MAX = 50;

function ytfRpmSet(v) {
  v = Math.min(RPM_MAX, Math.max(0, Math.round(v / RPM_STEP) * RPM_STEP));
  ytfRpmEl.value = v % 1 ? v.toFixed(1) : String(v);
  chrome.storage.local.set({ ytfRpm: v });
}
chrome.storage.local.get(["ytfRpm"], (r) => {
  const v = (r || {}).ytfRpm;
  ytfRpmEl.value = v === undefined ? RPM_DEF : v;
  if (v === undefined) chrome.storage.local.set({ ytfRpm: RPM_DEF });
});
document.getElementById("ytfRpmUp").addEventListener("click", (e) => {
  e.preventDefault(); ytfRpmSet((+ytfRpmEl.value || 0) + RPM_STEP);
});
document.getElementById("ytfRpmDown").addEventListener("click", (e) => {
  e.preventDefault(); ytfRpmSet((+ytfRpmEl.value || 0) - RPM_STEP);
});
ytfRpmEl.addEventListener("change", () => ytfRpmSet(+ytfRpmEl.value || 0));
