// JJ 旅游计划：纯静态单页应用，数据和账号都在 Supabase（表和规则：supabase/schema.sql，设置步骤：docs/SUPABASE.md）。
// 页面地址用 # 路由：#/ 计划列表，#/plan/<id> 计划详情，#/plan/<id>/edit，#/plan/<id>/access，#/new，
// #/admin/users，#/admin/groups，#/me，#/login，#/register，#/forgot，#/reset。
// 网页只负责显示；谁能看到什么、谁能改什么全部由数据库规则（RLS）把关。
(() => {
  "use strict";
  const CFG = window.JJ_CONFIG || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const main = $("#main");
  const nav = $("#nav");

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const I18N = window.JJI18n;
  const t = I18N.t;
  // 加载中：一架小飞机在云里飞
  const PLANE_PATH = "M32 6 C34 6 35 8 35 10 V22 L53 32 V36 L35 31 V42 L40 46 V49 L32 47 L24 49 V46 L29 42 V31 L11 36 V32 L29 22 V10 C29 8 30 6 32 6 Z";
  const loaderHtml = (text = t("loading")) => `
    <div class="loader" role="status" aria-live="polite">
      <div class="loader-sky" aria-hidden="true">
        <span class="loader-cloud c1"></span><span class="loader-cloud c2"></span><span class="loader-cloud c3"></span>
        <span class="loader-trail"></span>
        <svg class="loader-plane" viewBox="0 0 64 64"><path d="${PLANE_PATH}" transform="rotate(90 32 32)"/></svg>
      </div>
      <div class="loader-text">${esc(text)}</div>
    </div>`;
  const gName = I18N.groupName;
  const gDesc = I18N.groupDesc;
  const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || "");

  // ───────── 小工具 ─────────
  let toastTimer;
  function toast(msg, isError = false) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (isError ? " error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), isError ? 5000 : 2500);
  }

  const ERRORS = [
    [/Invalid login credentials/i, "errLogin"],
    [/Email not confirmed/i, "errNotConfirmed"],
    [/User already registered/i, "errRegistered"],
    [/Password should be at least/i, "errPwShort"],
    [/rate limit|too many/i, "errRate"],
    [/new password should be different/i, "errPwSame"],
    [/至少要保留一个管理员/, "errLastAdmin"],
    [/row-level security|permission denied|42501|没有权限|只有管理员/i, "errDenied"],
    [/Failed to fetch|NetworkError/i, "errNetwork"],
    [/JWT expired/i, "errExpired"],
    [/不能把行程段移到别的计划/, "errMoveSeg"],
    [/只能修改留言内容/, "errCommentEdit"],
    [/Could not find the '\w+' column|column .* does not exist|Bucket not found/i, "errSchemaOld"],
  ];
  function errText(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e || t("errUnknown"));
    for (const [re, key] of ERRORS) if (re.test(m)) return t(key);
    return m;
  }
  function fail(e) {
    console.error(e);
    toast(errText(e), true);
  }
  // supabase 调用：出错就抛异常，方便统一 try/catch
  async function q(promise) {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  }

  function parseDate(d) {
    if (!d) return null;
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day);
  }
  function fmtDate(d, withWeek = true) {
    const dt = parseDate(d);
    if (!dt) return "";
    const opts = { year: "numeric", month: I18N.lang === "en" ? "short" : "long", day: "numeric" };
    if (withWeek) opts.weekday = "short";
    return new Intl.DateTimeFormat(I18N.locale(), opts).format(dt);
  }
  function fmtRange(a, b) {
    // 一定带年份。同一年时只写一次：中文写在前面（2027年5月8日 – 5月16日），英文写在后面（May 8 – May 16, 2027）；跨年时两边都写
    if (a && b && a !== b && a.slice(0, 4) === b.slice(0, 4))
      return I18N.lang === "en" ? `${fmtShort(a)} – ${fmtDate(b, false)}` : `${fmtDate(a, false)} – ${fmtShort(b)}`;
    if (a && b) return a === b ? fmtDate(a) : `${fmtDate(a, false)} – ${fmtDate(b, false)}`;
    return a ? t("dateFrom", { d: fmtDate(a, false) }) : b ? t("dateUntil", { d: fmtDate(b, false) }) : t("datesTbd");
  }
  const fmtTime = (t) => (t ? t.slice(0, 5) : "");
  // 短日期「2月1日」/「Feb 1」
  const fmtShort = (d) => (d ? new Intl.DateTimeFormat(I18N.locale(), { month: "short", day: "numeric" }).format(parseDate(d)) : "");
  // 一段日期：天数、要请几天假、包含哪些新加坡假期（js/sg-holidays.js），显示成一行小字 + 标签
  function rangeInfoHtml(a, b) {
    const H = window.JJHolidays;
    const s = H && H.summary(a, b);
    if (!s) return "";
    const tags = [
      ...s.ph.map((h) => `<span class="badge red">${esc(H.baseName(h))}</span>`),
      ...s.school.map((x) => `<span class="badge sch">${esc(H.name(x))}</span>`),
    ].join("");
    const known = H.covered(a) && H.covered(b);
    return `<div class="range-info small">
      <span>${t("daysN", { n: s.total })}</span> ·
      <span>${s.leave ? t("leaveN", { n: s.leave }) : t("noLeave")}</span>
      ${tags ? `<div class="range-tags">${tags}</div>` : ""}
      ${known ? "" : `<div class="muted">${t("holidaysUnknown")}</div>`}
    </div>`;
  }
  // 某一天的新加坡假期标签（行程每天的标题用）
  function dayHolidayTags(d) {
    const H = window.JJHolidays;
    if (!H || !d) return "";
    const h = H.on(d);
    return (h.ph ? `<span class="badge red">${esc(H.name(h.ph))}</span>` : "") + (h.school ? `<span class="badge sch">${esc(H.name(h.school))}</span>` : "");
  }
  const dateOptions = (plan) => (Array.isArray(plan.date_options) ? plan.date_options.filter((o) => o && o.start && o.end) : []);
  function fmtDateTime(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function dayIndex(start, d) {
    const a = parseDate(start), b = parseDate(d);
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000) + 1;
  }
  // 地图：谷歌地图或高德地图（高德在手机上会打开高德 App，没装就开网页版）
  const MAPS = {
    google: (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
    amap: (q) => `https://uri.amap.com/search?keyword=${encodeURIComponent(q)}&src=jjtour&callnative=1`,
  };
  const DAY_COLORS = ["#0ea5e9", "#f97316", "#16a34a", "#db2777", "#7c3aed", "#ca8a04", "#0891b2", "#dc2626", "#4f46e5", "#059669"];
  // 用一个字串（例如计划 id）当种子打乱顺序：看起来随机，但每次打开都一样
  const shuffled = (arr, seed) => {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
      const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const VIEW_KEY = "jj-tour-view";  // 计划页：详细 / 时间表
  const getView = () => { try { const v = localStorage.getItem(VIEW_KEY); return v === "timetable" || v === "map" ? v : "detail"; } catch (e) { return "detail"; } };
  // 地图（Leaflet，放在 vendor/ 里），只有打开「行程图」时才加载
  let leafletP = null;
  const loadLeaflet = () => leafletP || (leafletP = new Promise((res, rej) => {
    const v = encodeURIComponent((window.JJ_CONFIG && JJ_CONFIG.version) || "");
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = `vendor/leaflet/leaflet.css?v=${v}`;
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = `vendor/leaflet/leaflet.js?v=${v}`;
    js.onload = () => res(window.L);
    js.onerror = () => { leafletP = null; rej(new Error("map")); };
    document.head.appendChild(js);
  }));
  const hasCoord = (s) => !!s && s.lat !== null && s.lat !== undefined && s.lat !== "" && s.lng !== null && s.lng !== undefined && s.lng !== ""
    && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng));
  // 用 OpenStreetMap 的免费查询把地点名称换成坐标（每次点按钮查一次）
  async function geocode(q) {
    const u = "https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=" + (I18N.lang === "en" ? "en" : "zh") + "&q=" + encodeURIComponent(q);
    const r = await fetch(u, { headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error(t("geoFail"));
    const d = await r.json();
    return d && d[0] ? { lat: Number(d[0].lat), lng: Number(d[0].lon), name: d[0].display_name } : null;
  }
  const setView = (v) => { try { localStorage.setItem(VIEW_KEY, v); } catch (e) { /* 读写不了也没关系 */ } };
  const MAP_KEY = "jj-tour-map";   // 新行程段默认用上次选的地图
  const ORIGIN_KEY = "jj-tour-origin"; // 新建计划时，出发地点默认填上次用的
  const lastOrigin = () => { try { return localStorage.getItem(ORIGIN_KEY) || ""; } catch (e) { return ""; } };
  // 「新加坡 → 台湾」；只填了一个时就只显示那一个
  const routeText = (x) => x.origin && x.destination ? `${x.origin} → ${x.destination}`
    : x.destination || (x.origin ? t("fromOrigin", { o: x.origin }) : "");
  // ───────── 预算 ─────────
  const CURRENCIES = ["SGD", "TWD", "MYR", "CNY", "HKD", "JPY", "KRW", "THB", "USD", "EUR", "GBP", "AUD"];
  const CUR_SIGN = { SGD: "S$", TWD: "NT$", MYR: "RM", CNY: "¥", HKD: "HK$", JPY: "JP¥", KRW: "₩", THB: "฿", USD: "US$", EUR: "€", GBP: "£", AUD: "A$" };
  const hasAmt = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  const fmtMoney = (v, cur) => {
    const n = Number(v);
    const num = new Intl.NumberFormat(I18N.locale(), { maximumFractionDigits: Number.isInteger(n) ? 0 : 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
    return (CUR_SIGN[cur] || (cur || "") + " ") + num;
  };
  // 「2,000」「2000.5」→ 数字；空的 → null；不对 → NaN
  const parseAmt = (str) => {
    const x = String(str || "").replace(/[,\s]/g, "");
    if (!x) return null;
    return /^\d+(\.\d{1,2})?$/.test(x) && Number(x) < 1e10 ? Number(x) : NaN;
  };
  const lastMap = () => { try { return localStorage.getItem(MAP_KEY) === "amap" ? "amap" : "google"; } catch (e) { return "google"; } };
  // 地点链接：用这个行程段选的地图打开，旁边一个小链接可以换另一个地图
  const mapLink = (place, provider = "google") => {
    if (!place) return "";
    const main = provider === "amap" ? "amap" : "google", other = main === "amap" ? "google" : "amap";
    return `<a href="${MAPS[main](place)}" target="_blank" rel="noopener">📍 ${esc(place)}</a>
      <span class="map-tag">${t(main === "amap" ? "mapAmap" : "mapGoogle")}</span>
      <a class="map-alt" href="${MAPS[other](place)}" target="_blank" rel="noopener">${t(other === "amap" ? "openInAmap" : "openInGoogle")}</a>`;
  };
  // ───────── 分组颜色 ─────────
  const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgbToHex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  // 把 a 往 b 混 w（0–1）
  const mix = (a, b, w) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => v * (1 - w) + y[i] * w)); };
  const lum = (h) => {
    const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // 把颜色调深（或调亮）到在背景上看得清（对比度 ≥ 4.5）
  const readable = (c, bg, toward) => { for (let i = 0; i < 25 && contrast(c, bg) < 4.6; i++) c = mix(c, toward, 0.12); return c; };
  // 浅色 / 深色主题：默认浅色，右上角按钮切换，每个浏览器记住自己的选择
  const THEME_KEY = "jj-tour-theme";
  const darkMode = () => document.documentElement.dataset.theme === "dark";
  function setDark(on) {
    if (on) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(THEME_KEY, on ? "dark" : "light"); } catch (e) { /* 隐私模式读写不了也没关系 */ }
  }
  // 分组标签：用分组颜色的浅底 + 看得清的字
  function groupBadge(name, color, extra = "", logo = null) {
    const url = logoUrl(logo);
    const icon = url ? `<img class="badge-logo" src="${esc(url)}" alt="" loading="lazy">` : "";
    const cls = `badge${url ? " has-logo" : ""} ${extra}`;
    if (!isHex(color)) return `<span class="${cls}">${icon}${esc(gName(name))}</span>`;
    const bg = darkMode() ? mix(color, "#13233a", 0.7) : mix(color, "#ffffff", 0.85);
    const fg = readable(color, bg, darkMode() ? "#ffffff" : "#000000");
    return `<span class="${cls}" style="background:${bg};color:${fg}">${icon}${esc(gName(name))}</span>`;
  }
  const groupDot = (color) => (isHex(color) ? `<span class="gdot" style="background:${color}"></span>` : "");
  // 分组前面的小标记：有 logo 用 logo，没有就用颜色圆点
  const groupMark = (g) => (logoUrl(g.logo_path) ? `<img class="gmark" src="${esc(logoUrl(g.logo_path))}" alt="" loading="lazy">` : groupDot(g.color));
  // 喜好气泡：同一个词永远是同一种颜色，不同的词颜色各不相同
  const BUBBLE_COLORS = ["#0ea5e9", "#16a34a", "#ea580c", "#db2777", "#7c3aed", "#0891b2", "#ca8a04", "#dc2626", "#4f46e5", "#059669"];
  // 第 n 个气泡用第 n 种颜色，挨着的两个颜色一定不同；不给序号时按文字算（头像用）
  function interestColor(text, index) {
    let h = 0;
    for (const ch of String(text).toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    const c = BUBBLE_COLORS[(index ?? h) % BUBBLE_COLORS.length];
    const bg = darkMode() ? mix(c, "#13233a", 0.7) : mix(c, "#ffffff", 0.84);
    return { bg, fg: readable(c, bg, darkMode() ? "#ffffff" : "#000000") };
  }
  const interestChip = (text, index, extra = "") => {
    const { bg, fg } = interestColor(text, index);
    return `<span class="chip" style="background:${bg};color:${fg}">${esc(text)}${extra}</span>`;
  };
  const PRESET_COLORS = ["#0369a1", "#0891b2", "#16a34a", "#ea580c", "#dc2626", "#db2777", "#7c3aed", "#a16207", "#64748b"];

  const siteUrl = () => location.origin + location.pathname;
  const go = (hash) => {
    if (location.hash === hash) route();
    else location.hash = hash;
  };
  function busy(btn, on) {
    if (!btn) return;
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = t("wait"); }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }

  // ───────── 启动 ─────────
  // 管理后台有没保存的修改时，离开页面或切换语言前先问一下
  let unsaved = 0;
  const leaveOk = () => !unsaved || confirm(t("leaveUnsaved"));
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a && unsaved && !confirm(t("leaveUnsaved"))) { e.preventDefault(); e.stopPropagation(); }
    else if (a) unsaved = 0;
  }, true);
  window.addEventListener("beforeunload", (e) => { if (unsaved) { e.preventDefault(); e.returnValue = ""; } });

  // 页面上固定的文字（网站名、版本号、语言按钮），切换语言时重画
  function paintChrome() {
    $("#site-name").textContent = t("siteName");
    document.title = t("siteName");
    if (CFG.version) $("#version").textContent = `${t("siteName")} v${CFG.version}`;
    const tb = $("#theme-btn");
    const dark = darkMode();
    // 显示要切换到的那一边：现在是浅色就显示月亮
    tb.innerHTML = dark
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
    tb.title = dark ? t("themeToLight") : t("themeToDark");
    tb.setAttribute("aria-label", tb.title);
    const lb = $("#lang-btn");
    lb.textContent = t("langSwitch");
    lb.title = t("langSwitchTitle");
  }
  paintChrome();
  let started = false;
  $("#theme-btn").onclick = () => {
    setDark(!darkMode());
    paintChrome();
    if (!started) return;
    applyTheme(theme.color, theme.logo);       // 分组颜色按新的底色重新算
    renderNav(navActive);
    if (!unsaved) route();                      // 重画页面上的彩色标签（有没保存的修改时不重画，免得丢掉修改）
  };
  $("#lang-btn").onclick = () => {
    if (!leaveOk()) return;
    unsaved = 0;
    I18N.set(I18N.lang === "zh" ? "en" : "zh");
    paintChrome();
    if (started) { renderNav(navActive); route(); }
    else location.reload();
  };

  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
    main.innerHTML = `<div class="card narrow"><h1>${t("noDbTitle")}</h1><p>${t("noDbBody")}</p></div>`;
    return;
  }
  if (!window.supabase || !window.supabase.createClient) {
    main.innerHTML = `<div class="card narrow notice error">${t("noSdk")}</div>`;
    return;
  }

  // 邮件链接回来时，地址里带着 #access_token=…&type=recovery 或 #error=…；先记下来，再交给 supabase 处理。
  const startHash = location.hash;
  let recoveryMode = /type=recovery/.test(startHash);
  const hashParams = new URLSearchParams(startHash.replace(/^#/, ""));
  const linkError = hashParams.get("error_description");
  const cameFromEmail = /access_token=|error=/.test(startHash);

  const sb = window.supabase.createClient(CFG.supabaseUrl.replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/, ""), CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "jj-tour-auth" },
  });

  let session = null;
  let me = null; // { id, display_name, is_admin, perms }
  let meFor = null;

  // ───────── 分组主题：网站颜色和左上角 logo 跟着自己所在的分组 ─────────
  // ───────── 行程段图片：不公开的 Storage 桶，看图要用有时效的签名链接 ─────────
  const PHOTO_BUCKET = "segment-photos";
  const PHOTO_MAX = 3;
  const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  // 手机照片通常好几 MB：先缩小到最长边 1600px、存成 JPEG，上传快、也省免费空间
  async function shrinkImage(file, max = 1600) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size <= (max >= 1600 ? 1.5e6 : 2e5) && PHOTO_TYPES[file.type]) return { blob: file, type: file.type };
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";   // 透明的 PNG 转 JPEG 时垫白底
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", max >= 1600 ? 0.82 : 0.75));
      if (!blob) throw new Error("toBlob");
      return { blob, type: "image/jpeg" };
    } catch (e) {
      // 浏览器打不开的格式（例如有些电脑上的 HEIC）：是允许的格式又不太大就原样上传
      if (PHOTO_TYPES[file.type] && file.size <= 5 * 1024 * 1024) return { blob: file, type: file.type };
      throw new Error(t("photoUnreadable"));
    }
  }
  // ── 图片加载优化 ──
  // 1) 每张图片上传时多存一张小图「…_t.jpg」，列表和缩略图都用小图，点开才加载原图；旧图片没有小图就用原图
  // 2) 签名链接存起来重复用（6 小时有效），同一张图片的网址不变，浏览器就能直接用缓存，不用每次重新下载
  // 3) 上传时告诉浏览器这张图片可以缓存一年（文件名每次都不一样，不会拿到旧图）
  const thumbOf = (p) => p.replace(/\.(jpg|png|webp)$/, "_t.jpg");
  const SIGN_TTL = 6 * 3600, SIGN_KEY = "jj-tour-signed";
  let signCache = {};
  try { signCache = JSON.parse(localStorage.getItem(SIGN_KEY) || "{}") || {}; } catch (e) { signCache = {}; }
  const saveSignCache = () => {
    const now = Date.now();
    const keep = Object.entries(signCache).filter(([, v]) => v.exp > now).sort((a, b) => b[1].exp - a[1].exp).slice(0, 600);
    signCache = Object.fromEntries(keep);
    try { localStorage.setItem(SIGN_KEY, JSON.stringify(signCache)); } catch (e) { /* 存不了也没关系 */ }
  };
  const clearSignCache = () => { signCache = {}; try { localStorage.removeItem(SIGN_KEY); } catch (e) { /* 没关系 */ } };
  // 一次拿到多张图片的链接；还有半小时以上有效的就直接用存起来的。拿不到（例如没有小图）就当作没有
  async function signPhotos(paths) {
    const list = [...new Set(paths.filter(Boolean))];
    if (!list.length) return {};
    const now = Date.now();
    const need = list.filter((p) => !(signCache[p] && signCache[p].exp - now > 30 * 60 * 1000));
    if (need.length) {
      try {
        const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(need, SIGN_TTL);
        if (error) throw error;
        need.forEach((p, i) => { signCache[p] = { url: (data && data[i] && data[i].signedUrl) || "", exp: now + SIGN_TTL * 1000 }; });
        saveSignCache();
      } catch (e) { console.warn(e); }
    }
    return Object.fromEntries(list.filter((p) => signCache[p] && signCache[p].url).map((p) => [p, signCache[p].url]));
  }
  // 原图和小图的链接：小图没有就用原图
  async function signWithThumbs(paths) {
    const urls = await signPhotos([...paths, ...paths.map(thumbOf)]);
    const full = {}, small = {};
    for (const p of paths) if (urls[p]) { full[p] = urls[p]; small[p] = urls[thumbOf(p)] || urls[p]; }
    return { full, small };
  }
  // 上传一张图片（原图 + 小图）
  async function uploadImage(path, file, thumbMax = 480) {
    const { blob, type } = await shrinkImage(file);
    const realPath = path.replace(/\.jpg$/, "." + PHOTO_TYPES[type]);
    await q(sb.storage.from(PHOTO_BUCKET).upload(realPath, blob, { contentType: type, upsert: false, cacheControl: "31536000" }));
    try {
      const small = await shrinkImage(file, thumbMax);
      await sb.storage.from(PHOTO_BUCKET).upload(thumbOf(realPath), small.blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
    } catch (e) { /* 小图传不上没关系，会用原图 */ }
    return { path: realPath, blob };
  }
  // 行程段的图片网址（最多 5 张）；旧资料只有封面网址时就用封面
  const IMG_MAX = 5;
  const segImages = (s) => {
    const list = (Array.isArray(s.image_urls) ? s.image_urls : []).map(safeHttpsUrl).filter(Boolean);
    if (list.length) return list.slice(0, IMG_MAX);
    const c = safeHttpsUrl(s.cover_url);
    return c ? [c] : [];
  };
  // Wikimedia 的图片用较小的尺寸（960px 足够显示封面）
  const lighterImage = (u) => (/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(u) ? u.replace(/\/(\d{4,})px-/, (m, w) => (Number(w) > 960 ? "/960px-" : m)) : u);
  const newId = () => (crypto.randomUUID ? crypto.randomUUID()
    : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const cssUrl = (u) => `url("${String(u).replace(/["\\\n\r]/g, "")}")`;
  const removePhotos = (paths) => { if (paths.length) sb.storage.from(PHOTO_BUCKET).remove([...paths, ...paths.map(thumbOf)]).catch(() => {}); };
  // 点缩略图看大图
  // 只放行 http(s) 网址，免得出现 javascript: 之类的链接
  const safeHttpsUrl = (u) => (typeof u === "string" && /^https:\/\/[^\s<>"]+$/i.test(u.trim()) ? u.trim() : "");
  const safeUrl = (u) => (typeof u === "string" && /^https?:\/\/[^\s<>"]+$/i.test(u.trim()) ? u.trim() : "");
  // 文字里的网址变成可以点的链接（先转义再加链接）
  const linkify = (text) => esc(text).replace(/https?:\/\/[A-Za-z0-9\-._~:/?#@!$&%+=,*;]+/g, (m) => {
    const tail = (m.match(/[.,;:!?]+$/) || [""])[0], url = tail ? m.slice(0, -tail.length) : m;
    return `<a href="${url}" target="_blank" rel="noopener">${url}</a>${tail}`;
  });
  // 签证流程弹窗
  let infoBox = null;
  function showVisa(plan, canEdit) {
    if (!infoBox) {
      infoBox = document.createElement("dialog");
      infoBox.className = "info-dialog";
      infoBox.addEventListener("click", (e) => { if (e.target === infoBox || e.target.closest("[data-close]")) infoBox.close(); });
      document.body.appendChild(infoBox);
    }
    const text = (plan.visa_info || "").trim();
    infoBox.innerHTML = `
      <div class="spread"><h2 style="margin:0">🛂 ${t("visaTitle")}</h2>
        <button type="button" class="lightbox-x info-x" data-close aria-label="${esc(t("close"))}">×</button></div>
      <div class="muted small">${esc(plan.title)}${routeText(plan) ? " · " + esc(routeText(plan)) : ""}</div>
      ${text ? `<div class="pre visa-text">${linkify(text)}</div><p class="muted small">${t("visaDisclaimer")}</p>`
        : `<p class="muted">${t("visaEmpty")}</p>`}
      <div class="row" style="justify-content:flex-end">
        ${canEdit ? `<a class="btn sm" href="#/plan/${plan.id}/edit" data-close>✏️ ${t("visaEdit")}</a>` : ""}
        <button type="button" class="btn sm primary" data-close>${t("close")}</button></div>`;
    infoBox.showModal();
  }
  let lightbox = null;
  function openPhoto(url, alt) {
    if (!lightbox) {
      lightbox = document.createElement("dialog");
      lightbox.className = "lightbox";
      lightbox.innerHTML = `<img alt=""><button type="button" class="lightbox-x">×</button>`;
      lightbox.addEventListener("click", (e) => { if (e.target === lightbox || e.target.closest(".lightbox-x")) lightbox.close(); });
      document.body.appendChild(lightbox);
    }
    $(".lightbox-x", lightbox).setAttribute("aria-label", t("close"));
    const img = $("img", lightbox);
    img.src = url;
    img.alt = alt || "";
    lightbox.showModal();
  }

  const LOGO_BUCKET = "group-logos";
  // 网站自带的分组图标（site/img/group-logos/*.svg），在数据库里记成「preset:图标名」
  const PRESET_LOGOS = ["compass", "flag", "megaphone", "backpack", "family", "ticket", "hourglass",
    "camera", "bus", "palm", "mountain", "food", "plane"];
  const isPresetLogo = (path) => typeof path === "string" && path.startsWith("preset:");
  const logoUrl = (path) => {
    if (!path) return "";
    if (isPresetLogo(path)) {
      const name = path.slice(7);
      return PRESET_LOGOS.includes(name) ? `img/group-logos/${name}.svg` : "";
    }
    return sb.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl;
  };
  let theme = { color: null, logo: null };
  function applyTheme(color, logo) {
    theme = { color: isHex(color) ? color : null, logo: logo || null };
    const root = document.documentElement.style;
    const vars = ["--brand", "--brand-soft", "--accent", "--on-brand", "--cloud"];
    if (!theme.color) vars.forEach((v) => root.removeProperty(v));
    else if (darkMode()) {
      root.setProperty("--brand", readable(mix(theme.color, "#ffffff", 0.2), "#13233a", "#ffffff"));
      root.setProperty("--brand-soft", mix(theme.color, "#13233a", 0.72));
      root.setProperty("--accent", mix(theme.color, "#ffffff", 0.15));
      root.setProperty("--on-brand", "#0b1726");
      root.setProperty("--cloud", mix(theme.color, "#13233a", 0.6));
    } else {
      root.setProperty("--brand", readable(theme.color, "#ffffff", "#000000"));
      root.setProperty("--brand-soft", mix(theme.color, "#ffffff", 0.86));
      root.setProperty("--accent", theme.color);
      root.setProperty("--on-brand", "#ffffff");
      root.setProperty("--cloud", mix(theme.color, "#ffffff", 0.7));
    }
    const meta = $("meta[name=theme-color]");
    if (meta) meta.content = theme.color || "#0ea5e9";
    // 分组 logo 只用在页面里的分组标签上，不换网站 logo 和标签页图标
  }

  sb.auth.onAuthStateChange((event, s) => {
    const prevUser = session?.user?.id || null;
    session = s;
    if (event === "PASSWORD_RECOVERY") recoveryMode = true;
    if (event === "SIGNED_OUT") { me = null; meFor = null; clearSignCache(); }
    // 切回这个标签页时 supabase 也会发 SIGNED_IN，那时用户没变就不要刷新页面（免得打了一半的留言被清掉）。
    const userChanged = (s?.user?.id || null) !== prevUser;
    // 不能在这个回调里直接 await supabase（会卡住），所以放到下一轮再刷新页面。
    if (event === "PASSWORD_RECOVERY" || ((event === "SIGNED_IN" || event === "SIGNED_OUT") && userChanged)) {
      setTimeout(() => { if (started) route(); }, 0);
    }
  });

  (async () => {
    const { data } = await sb.auth.getSession();
    session = data.session;
    if (cameFromEmail) history.replaceState(null, "", location.pathname + location.search + (recoveryMode ? "#/reset" : "#/"));
    if (linkError) toast(t("linkInvalid", { msg: linkError }), true);
    else if (cameFromEmail && session && !recoveryMode) toast(t("emailConfirmed"));
    started = true;
    window.addEventListener("hashchange", route);
    // 右下角「回到顶部」：往下滚一段才出现
    const topBtn = document.getElementById("to-top");
    if (topBtn) {
      topBtn.setAttribute("aria-label", t("toTop")); topBtn.title = t("toTop");
      topBtn.onclick = () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
        topBtn.classList.add("flying");                       // 小飞机往上飞走
        setTimeout(() => topBtn.classList.remove("flying"), 700);
      };
      const showTop = () => topBtn.classList.toggle("show", window.scrollY > 400);
      window.addEventListener("scroll", showTop, { passive: true }); showTop();
    }
    route();
  })();

  async function loadMe() {
    if (me && meFor === session.user.id) return me;
    const [profile, perms] = await Promise.all([
      q(sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle()),
      q(sb.rpc("my_permissions")),
    ]);
    me = { ...(profile || { id: session.user.id, display_name: "" }), perms };
    meFor = session.user.id;
    // 分组颜色只用在分组标签上，不改网站的主题颜色
    applyTheme(null, null);
    return me;
  }

  let navActive = null;
  function renderNav(active) {
    navActive = active;
    if (!session || !me) {
      nav.innerHTML = `<a href="#/login" class="${active === "login" ? "active" : ""}">${t("login")}</a>
        <a href="#/register" class="${active === "register" ? "active" : ""}">${t("register")}</a>`;
      return;
    }
    const p = me.perms;
    nav.innerHTML = `
      <a href="#/" class="${active === "plans" ? "active" : ""}">${t("navPlans")}</a>
      ${p.is_admin ? `<a href="#/admin/users" class="${active === "admin" ? "active" : ""}">${t("navAdmin")}</a>` : ""}
      <a href="#/me" class="${active === "me" ? "active" : ""}">👤 ${esc(me.display_name || session.user.email)}</a>
      <button type="button" id="nav-out">${t("signOut")}</button>`;
    $("#nav-out").onclick = async () => {
      await sb.auth.signOut();
      go("#/login");
    };
  }

  // ───────── 路由 ─────────
  let routeSeq = 0;
  async function route() {
    const seq = ++routeSeq;
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const [a, b, c] = parts;
    main.onclick = null;
    main.onchange = null;
    unsaved = 0;
    try {
      if (recoveryMode && session) {
        renderNav("me");
        return viewReset();
      }
      if (!session) {
        me = null;
        if (theme.color || theme.logo) applyTheme(null, null);
        renderNav(a);
        if (a === "register") return viewRegister();
        if (a === "forgot") return viewForgot();
        return viewLogin();
      }
      await loadMe();
      if (seq !== routeSeq) return;
      if (a === "login" || a === "register" || a === "forgot" || a === "reset") return go("#/");
      if (a === "plan" && isUuid(b)) {
        renderNav("plans");
        if (c === "edit") return viewPlanForm(b);
        if (c === "access") return viewAccess(b);
        return viewPlan(b);
      }
      if (a === "new") { renderNav("plans"); return viewPlanForm(null); }
      if (a === "admin") { renderNav("admin"); return viewAdmin(b === "groups" ? "groups" : "users"); }
      if (a === "me") { renderNav("me"); return viewMe(); }
      if (a === "user" && isUuid(b)) { renderNav(b === me.id ? "me" : "plans"); return viewUser(b); }
      renderNav("plans");
      return viewPlans();
    } catch (e) {
      console.error(e);
      if (/JWT|session/i.test(e.message || "")) {
        await sb.auth.signOut();
        return;
      }
      main.innerHTML = `<div class="notice error">${esc(t("errorPrefix", { msg: errText(e) }))}</div>
        <button class="btn" onclick="location.reload()">${t("reload")}</button>`;
    }
  }

  // ───────── 登录 / 注册 / 忘记密码 ─────────
  function viewLogin() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>${t("login")}</h1>
        <p class="muted small">${t("loginHint")}</p>
        <form id="f">
          <label for="email">${t("email")}</label>
          <input id="email" type="email" autocomplete="email" required>
          <label for="pw">${t("password")}</label>
          <input id="pw" type="password" autocomplete="current-password" required>
          <button class="btn primary block" type="submit">${t("login")}</button>
        </form>
        <p class="small row" style="justify-content:space-between;margin-top:14px">
          <a href="#/register">${t("noAccount")}</a><a href="#/forgot">${t("forgot")}</a>
        </p>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { error } = await sb.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#pw").value });
      busy(btn, false);
      if (error) return fail(error);
      go("#/");
    };
  }

  function viewRegister() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>${t("registerTitle")}</h1>
        <p class="muted small">${t("registerHint")}</p>
        <form id="f">
          <label for="name">${t("displayNameLabel")}</label>
          <input id="name" type="text" maxlength="60" required autocomplete="nickname">
          <label for="email">${t("email")}</label>
          <input id="email" type="email" required autocomplete="email">
          <label for="pw">${t("passwordMin")}</label>
          <input id="pw" type="password" minlength="6" required autocomplete="new-password">
          <label for="pw2">${t("passwordAgain")}</label>
          <input id="pw2" type="password" minlength="6" required autocomplete="new-password">
          <button class="btn primary block" type="submit">${t("register")}</button>
        </form>
        <div id="msg"></div>
        <p class="small" style="margin-top:14px"><a href="#/login">${t("haveAccount")}</a></p>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast(t("pwMismatch"), true);
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { data, error } = await sb.auth.signUp({
        email: $("#email").value.trim(),
        password: $("#pw").value,
        options: { emailRedirectTo: siteUrl(), data: { display_name: $("#name").value.trim() } },
      });
      busy(btn, false);
      if (error) return fail(error);
      if (data.session) return go("#/"); // 项目关掉了邮箱确认时，注册后直接登录
      $("#f").classList.add("hidden");
      $("#msg").innerHTML = `<div class="notice ok">${t("confirmSent", { email: `<b>${esc($("#email").value)}</b>` })}</div>`;
    };
  }

  function viewForgot() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>${t("forgot")}</h1>
        <form id="f">
          <label for="email">${t("forgotEmail")}</label>
          <input id="email" type="email" required autocomplete="email">
          <button class="btn primary block" type="submit">${t("forgotSend")}</button>
        </form>
        <div id="msg"></div>
        <p class="small" style="margin-top:14px"><a href="#/login">${t("backToLogin")}</a></p>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { error } = await sb.auth.resetPasswordForEmail($("#email").value.trim(), { redirectTo: siteUrl() });
      busy(btn, false);
      if (error) return fail(error);
      $("#f").classList.add("hidden");
      $("#msg").innerHTML = `<div class="notice ok">${t("forgotSent")}</div>`;
    };
  }

  function viewReset() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>${t("resetTitle")}</h1>
        <form id="f">
          <label for="pw">${t("newPasswordMin")}</label>
          <input id="pw" type="password" minlength="6" required autocomplete="new-password">
          <label for="pw2">${t("againShort")}</label>
          <input id="pw2" type="password" minlength="6" required autocomplete="new-password">
          <button class="btn primary block" type="submit">${t("resetSave")}</button>
        </form>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast(t("pwMismatch"), true);
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { error } = await sb.auth.updateUser({ password: $("#pw").value });
      busy(btn, false);
      if (error) return fail(error);
      recoveryMode = false;
      toast(t("pwUpdated"));
      go("#/");
    };
  }

  // ───────── 计划列表 ─────────
  async function viewPlans() {
    const p = me.perms;
    main.innerHTML = `${loaderHtml()}`;
    const plans = await q(sb.from("plans").select("*")
      .order("start_date", { ascending: true, nullsFirst: false }).order("created_at"));
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = plans.filter((x) => !x.end_date || x.end_date >= today);
    const past = plans.filter((x) => x.end_date && x.end_date < today);
    const noAccess = p.pending && plans.length === 0;
    const bgUrls = (await signWithThumbs(plans.filter((x) => !safeHttpsUrl(x.bg_url)).map((x) => x.bg_path).filter(Boolean))).small;
    const bgOf = (x) => (safeHttpsUrl(x.bg_url) ? lighterImage(safeHttpsUrl(x.bg_url)) : bgUrls[x.bg_path] || "");
    // 我加入了哪些团（数据库还没加这张表时当作没有）
    // 跟团：每个计划有几个人、我加入了哪些（数据库还没加这张表时 memberRows = null）
    const memberRows = await sb.from("plan_members").select("plan_id, user_id")
      .then((r) => { if (r.error) console.warn("plan_members:", r.error); return r.error ? null : r.data || []; }, () => null);
    const joined = new Set((memberRows || []).filter((m) => m.user_id === me.id).map((m) => m.plan_id));
    const memberCount = {};
    for (const m of memberRows || []) memberCount[m.plan_id] = (memberCount[m.plan_id] || 0) + 1;
    const card = (x) => `
      <a class="card plan-card${bgOf(x) ? " has-bg" : ""}" href="#/plan/${x.id}"${bgOf(x) ? ` style="--plan-bg:${esc(cssUrl(bgOf(x)))}"` : ""}>
        <h3>${esc(x.title)}${joined.has(x.id) ? ` <span class="badge joined">✅ ${t("joinedBadge")}</span>` : ""}</h3>
        <div class="muted small">${!x.start_date && dateOptions(x).length ? esc(t("nOptions", { n: dateOptions(x).length })) : esc(fmtRange(x.start_date, x.end_date))}${routeText(x) ? " · " + esc(routeText(x)) : ""}</div>
        ${memberRows ? `<div class="card-join-row">
          <span class="small">👥 ${t("memberCount", { n: memberCount[x.id] || 0 })}</span>
          ${joined.has(x.id) ? "" : `<button type="button" class="btn sm primary" data-card-join="${x.id}">➕ ${t("joinShort")}</button>`}
        </div>` : ""}
        ${x.description ? `<p class="small" style="margin:.5rem 0 0">${esc(x.description.slice(0, 90))}${x.description.length > 90 ? "…" : ""}</p>` : ""}
      </a>`;
    main.innerHTML = `
      <div class="spread">
        <div>
          <h1>${t("navPlans")}</h1>
          <div>${p.is_admin ? `<span class="badge red">${t("admin")}</span>` : ""}${p.groups.map((g) => groupBadge(g.name, g.color, "", g.logo_path)).join("")}</div>
        </div>
        ${p.can_manage_plans ? `<a class="btn primary" href="#/new">${t("newPlan")}</a>` : ""}
      </div>
      ${noAccess ? `<div class="notice" style="margin-top:14px">${t("pendingNotice")}</div>` : ""}
      ${plans.length === 0 && !noAccess ? `<p class="muted" style="margin-top:14px">${t("noPlans")}</p>` : ""}
      ${upcoming.length ? `<h2>${t("upcoming")}</h2><div class="plan-list">${upcoming.map(card).join("")}</div>` : ""}
      ${past.length ? `<h2>${t("past")}</h2><div class="plan-list">${past.map(card).join("")}</div>` : ""}`;
    // 卡片上的「跟团」：直接加入，不用点进计划
    main.onclick = async (e) => {
      const b = e.target.closest("[data-card-join]");
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      busy(b, true);
      try {
        await q(sb.from("plan_members").insert({ plan_id: b.dataset.cardJoin, user_id: me.id }));
        toast(t("joinedToast"));
        viewPlans();
      } catch (err) { fail(err); busy(b, false); }
    };
  }

  // ───────── 新建 / 修改计划 ─────────
  async function viewPlanForm(id) {
    if (!me.perms.can_manage_plans) return (main.innerHTML = `<div class="notice error">${t("onlyManagersPlans")}</div>`);
    let plan = { title: "", origin: lastOrigin(), destination: "", start_date: "", end_date: "", description: "" };
    const planId = id || newId();   // 新计划先定好 id，背景图才能先上传
    if (id) {
      plan = await q(sb.from("plans").select("*").eq("id", id).maybeSingle());
      if (!plan) return (main.innerHTML = `<div class="notice error">${t("planNotFound")}</div>`);
    }
    main.innerHTML = `
      <p><a href="${id ? `#/plan/${id}` : "#/"}">${t("back")}</a></p>
      <div class="card">
        <h1>${id ? t("editPlan") : t("newPlanTitle")}</h1>
        <form id="f">
          <label for="title">${t("planTitle")}</label>
          <input id="title" type="text" maxlength="120" required value="${esc(plan.title)}" placeholder="${esc(t("planTitlePh"))}">
          <div class="grid2">
            <div><label for="origin">${t("origin")}</label>
              <input id="origin" type="text" maxlength="120" value="${esc(plan.origin || "")}" placeholder="${esc(t("originPh"))}"></div>
            <div><label for="dest">${t("destination")}</label>
              <input id="dest" type="text" maxlength="120" value="${esc(plan.destination)}" placeholder="${esc(t("destinationPh"))}"></div>
          </div>
          <div class="grid2">
            <div><label id="sd-label">${t("startDate")}</label>
              <input id="sd" name="start_date" type="hidden" value="${esc(plan.start_date || "")}" data-datepicker data-optional
                data-quick="today,week,month" data-placeholder="${esc(t("dateNotSet"))}" data-labelledby="sd-label"></div>
            <div><label id="ed-label">${t("endDate")}</label>
              <input id="ed" name="end_date" type="hidden" value="${esc(plan.end_date || "")}" data-datepicker data-optional
                data-min-field="start_date" data-quick="min,week" data-min-label="${esc(t("sameDayAsStart"))}"
                data-placeholder="${esc(t("dateNotSet"))}" data-labelledby="ed-label"></div>
          </div>
          <div class="spread" style="align-items:flex-start">
            <div id="main-range-info"></div>
            <button type="button" class="linkbtn small hidden" id="clear-dates" style="margin-top:6px">${t("clearDates")}</button>
          </div>
          <div class="opts-box">
            <div class="spread"><b>${t("dateOptions")}</b><span class="muted small">${t("holidayRef")}</span></div>
            <p class="muted small" style="margin:.2rem 0 .6rem">${t("dateOptionsHint")}</p>
            <div id="opts"></div>
            <button type="button" class="btn sm" id="add-opt">＋ ${t("addDateOption")}</button>
          </div>
          <label for="desc">${t("planDesc")}</label>
          <textarea id="desc" maxlength="5000" rows="5">${esc(plan.description)}</textarea>
          <label>🖼️ ${t("planBg")}</label>
          <input id="bg-url" type="text" inputmode="url" maxlength="500" value="${esc(plan.bg_url || "")}" placeholder="https://…">
          <div class="bg-edit" style="margin-top:8px">
            <div class="bg-prev" id="bg-prev"><span class="muted small">${t("noBg")}</span></div>
            <button type="button" class="btn sm danger hidden" id="bg-remove">${t("removeBg")}</button>
          </div>
          <div class="muted small">${t("planBgHint")}</div>
          <label>🗺️ ${t("routeImage")}</label>
          <input id="route-url" type="text" inputmode="url" maxlength="500" value="${esc(plan.route_map_url || "")}" placeholder="https://…">
          <div class="bg-edit" style="margin-top:8px">
            <div class="bg-prev" id="route-prev"><span class="muted small">${t("noRouteImage")}</span></div>
            <div class="row">
              <label class="btn sm">${t("uploadRouteImage")}<input type="file" accept="image/*" hidden id="route-file"></label>
              <button type="button" class="btn sm danger hidden" id="route-remove">${t("removeBg")}</button>
            </div>
          </div>
          <div class="muted small">${t("routeImageHint")}</div>
          <label for="visa">🛂 ${t("visaTitle")}</label>
          <textarea id="visa" maxlength="5000" rows="6" placeholder="${esc(t("visaPh"))}">${esc(plan.visa_info || "")}</textarea>
          <div class="muted small">${t("visaHint")}</div>
          <label for="acard">🛬 ${t("arrivalCard")}</label>
          <input id="acard" type="text" inputmode="url" autocomplete="off" maxlength="500" value="${esc(plan.arrival_card_url || "")}" placeholder="https://…">
          <div class="muted small">${t("arrivalCardHint")}</div>
          <label for="budget">💰 ${t("budgetTotal")}</label>
          <div class="budget-row">
            <select id="budget-cur" aria-label="${esc(t("currency"))}">${CURRENCIES.map((c) =>
              `<option value="${c}" ${(plan.budget_currency || "SGD") === c ? "selected" : ""}>${c}</option>`).join("")}</select>
            <input id="budget" type="text" inputmode="decimal" maxlength="16" value="${hasAmt(plan.budget_total) ? esc(String(Number(plan.budget_total))) : ""}" placeholder="${esc(t("budgetPh"))}">
            <select id="budget-basis" aria-label="${esc(t("budgetBasis"))}">
              <option value="person" ${plan.budget_per_person === false ? "" : "selected"}>${t("perPerson")}</option>
              <option value="group" ${plan.budget_per_person === false ? "selected" : ""}>${t("wholeGroup")}</option></select>
          </div>
          <div class="muted small">${t("budgetHint")}</div>
          <label for="fx-rate">💱 ${t("fxRate")}</label>
          <div class="fx-row">
            <span id="fx-base">1 ${esc(plan.budget_currency || "SGD")} =</span>
            <input id="fx-rate" type="text" inputmode="decimal" maxlength="14" value="${hasAmt(plan.fx_rate) ? esc(String(Number(plan.fx_rate))) : ""}" placeholder="${esc(t("fxRatePh"))}">
            <select id="fx-cur" aria-label="${esc(t("currency"))}">${CURRENCIES.map((c) =>
              `<option value="${c}" ${(plan.fx_currency || "TWD") === c ? "selected" : ""}>${c}</option>`).join("")}</select>
            <button type="button" class="btn sm" id="fx-fetch">🔄 ${t("fxFetch")}</button>
          </div>
          <div class="muted small" id="fx-note">${t("fxHint")}</div>
          <div class="row" style="margin-top:14px">
            <button class="btn primary" type="submit">${id ? t("save") : t("create")}</button>
            ${id ? `<button class="btn danger" type="button" id="del">${t("deletePlan")}</button>` : ""}
          </div>
        </form>
        ${id ? "" : `<p class="muted small">${t("afterCreateHint")}</p>`}
      </div>`;
    // ── 可选时间段：每行一个开始 / 结束日期 + 备注，下面显示天数、请假天数、包含的新加坡假期 ──
    let optSeq = 0;
    const optRow = (o = {}) => {
      const k = ++optSeq;
      return `<div class="opt-row" data-opt>
        <div class="opt-head"><b class="opt-no"></b>
          <button type="button" class="linkbtn small" data-opt-use>${t("useAsDates")}</button>
          <button type="button" class="linkbtn danger small" data-opt-del aria-label="${esc(t("removeOption"))}">${t("remove")}</button></div>
        <div class="grid2">
          <div><input type="hidden" name="opt_start_${k}" value="${esc(o.start || "")}" data-datepicker data-optional data-opt-start
            data-quick="today,week,month" data-placeholder="${esc(t("optStart"))}"></div>
          <div><input type="hidden" name="opt_end_${k}" value="${esc(o.end || "")}" data-datepicker data-optional data-opt-end
            data-min-field="opt_start_${k}" data-quick="min,week" data-min-label="${esc(t("sameDayAsStart"))}" data-placeholder="${esc(t("optEnd"))}"></div>
        </div>
        <input type="text" data-opt-note maxlength="60" value="${esc(o.note || "")}" placeholder="${esc(t("optNotePh"))}" style="margin-top:8px">
        <div data-opt-info></div>
      </div>`;
    };
    const paintOpt = (row) => {
      const a = $("[data-opt-start]", row).value, b = $("[data-opt-end]", row).value;
      if (a && b && b < a) { $("[data-opt-end]", row).value = ""; JJDatePicker.refresh($("[data-opt-end]", row)); }
      $("[data-opt-info]", row).innerHTML = rangeInfoHtml(a, $("[data-opt-end]", row).value);
    };
    const paintOpts = () => {
      $$("[data-opt]").forEach((row, i) => { $(".opt-no", row).textContent = t("optionN", { n: i + 1 }); paintOpt(row); });
      $("#add-opt").classList.toggle("hidden", $$("[data-opt]").length >= 10);
    };
    const addOpt = (o) => {
      $("#opts").insertAdjacentHTML("beforeend", optRow(o));
      JJDatePicker.enhance($("#opts").lastElementChild);
      paintOpts();
    };
    dateOptions(plan).forEach(addOpt);
    $("#add-opt").onclick = () => { addOpt(); $("#opts").lastElementChild.querySelector(".dp-btn")?.click(); };
    $("#opts").addEventListener("change", (e) => { const row = e.target.closest("[data-opt]"); if (row) paintOpt(row); });
    $("#opts").addEventListener("click", (e) => {
      const row = e.target.closest("[data-opt]");
      if (!row) return;
      if (e.target.closest("[data-opt-del]")) { row.remove(); paintOpts(); }
      if (e.target.closest("[data-opt-use]")) {
        const a = $("[data-opt-start]", row).value, b = $("[data-opt-end]", row).value;
        if (!a || !b) return toast(t("optIncomplete"), true);
        $("#sd").value = a; $("#ed").value = b;
        JJDatePicker.refresh($("#sd")); JJDatePicker.refresh($("#ed"));
        paintMain();
        toast(t("usedAsDates"));
      }
    });
    const paintMain = () => {
      $("#main-range-info").innerHTML = rangeInfoHtml($("#sd").value, $("#ed").value);
      $("#clear-dates").classList.toggle("hidden", !$("#sd").value && !$("#ed").value);
    };
    // 日期定了又有变：一次清空出发和返回日期，改回「未定」。原来的日期如果不在可选时间段里，就先放进去，免得丢掉
    $("#clear-dates").onclick = () => {
      const a = $("#sd").value, b = $("#ed").value;
      const listed = $$("[data-opt]").some((r) => $("[data-opt-start]", r).value === a && $("[data-opt-end]", r).value === b);
      if (a && b && !listed && $$("[data-opt]").length < 10) {
        addOpt({ start: a, end: b, note: t("originalDates") });
        toast(t("datesClearedKept"));
      } else toast(t("datesCleared"));
      $("#sd").value = ""; $("#ed").value = "";
      JJDatePicker.refresh($("#sd")); JJDatePicker.refresh($("#ed"));
      paintMain();
    };

    JJDatePicker.enhance(main);
    paintMain();
    // 汇率：预算币种换算成当地币种（例如 1 SGD = 23.5 TWD）；可以按「查当前汇率」自动填
    $("#budget-cur").addEventListener("change", () => { $("#fx-base").textContent = `1 ${$("#budget-cur").value} =`; });
    $("#fx-fetch").onclick = async (e) => {
      const from = $("#budget-cur").value, to = $("#fx-cur").value;
      if (from === to) return toast(t("fxSame"), true);
      const b = e.currentTarget; busy(b, true);
      try {
        const r = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
        const d = await r.json();
        const rate = d && d.rates && d.rates[to];
        if (!rate) throw new Error("fx");
        $("#fx-rate").value = String(Math.round(rate * 10000) / 10000);
        $("#fx-note").textContent = t("fxFetched", { d: (d.time_last_update_utc || "").slice(5, 16) });
      } catch (err) { toast(t("fxFail"), true); } finally { busy(b, false); }
    };
    // 背景图：只填网址。以前上传的背景图（bg_path）在没填网址时照旧显示，换成网址或移除时删掉旧文件
    const startBg = plan.bg_path || "";
    let bgPath = startBg;
    const paintBg = async () => {
      const box = $("#bg-prev");
      const typed = $("#bg-url").value.trim();
      let url = safeHttpsUrl(typed) ? lighterImage(typed) : "";
      if (!url && !typed && bgPath) url = (await signWithThumbs([bgPath])).small[bgPath] || "";
      box.classList.toggle("has-bg", !!url);
      box.style.setProperty("--plan-bg", url ? cssUrl(url) : "none");
      box.innerHTML = url ? "" : `<span class="muted small">${typed ? t("coverBad") : t("noBg")}</span>`;
      $("#bg-remove").classList.toggle("hidden", !typed && !bgPath);
    };
    paintBg();
    $("#bg-url").addEventListener("input", paintBg);
    $("#bg-remove").onclick = () => { $("#bg-url").value = ""; bgPath = ""; paintBg(); };
    // 行程路线图：可以贴网址，也可以上传（上传的存在不公开的存储里）
    const startRoute = plan.route_map_path || "";
    let routePath = startRoute, routeBusy = false;
    const uploadedRoute = [], routeLocal = {};
    const paintRoute = async () => {
      const box = $("#route-prev");
      const typed = $("#route-url").value.trim();
      let url = safeHttpsUrl(typed) ? typed : "";
      if (!url && !typed && routePath) url = routeLocal[routePath] || (await signWithThumbs([routePath])).small[routePath] || "";
      box.classList.toggle("has-bg", !!url);
      box.style.setProperty("--plan-bg", url ? cssUrl(url) : "none");
      box.innerHTML = routeBusy ? `<span class="small">${t("photoUploading")}</span>` : url ? "" : `<span class="muted small">${typed ? t("coverBad") : t("noRouteImage")}</span>`;
      $("#route-remove").classList.toggle("hidden", !typed && !routePath);
    };
    paintRoute();
    $("#route-url").addEventListener("input", paintRoute);
    $("#route-remove").onclick = () => { $("#route-url").value = ""; routePath = ""; paintRoute(); };
    $("#route-file").onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      routeBusy = true; paintRoute();
      try {
        const { path, blob } = await uploadImage(`${planId}/route-${newId()}.jpg`, file, 960);
        uploadedRoute.push(path);
        routeLocal[path] = URL.createObjectURL(blob);
        routePath = path;
        $("#route-url").value = "";
      } catch (err) { fail(err); }
      finally { routeBusy = false; paintRoute(); }
    };
    // 出发日期改到返回日期之后时，把返回日期清掉，免得留下不合理的日期
    $("#sd").addEventListener("change", () => {
      if ($("#ed").value && $("#sd").value && $("#ed").value < $("#sd").value) { $("#ed").value = ""; JJDatePicker.refresh($("#ed")); }
      paintMain();
    });
    $("#ed").addEventListener("change", paintMain);
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      const row = {
        title: $("#title").value.trim(),
        destination: $("#dest").value.trim(),
        start_date: $("#sd").value || null,
        end_date: $("#ed").value || null,
        description: $("#desc").value,
      };
      if (row.start_date && row.end_date && row.end_date < row.start_date) return toast(t("endBeforeStart"), true);
      // 可选时间段：两个日期都填了才算；只填了一个的提醒补上
      const opts = [];
      for (const r of $$("[data-opt]")) {
        const o = { start: $("[data-opt-start]", r).value, end: $("[data-opt-end]", r).value, note: $("[data-opt-note]", r).value.trim() };
        if (!o.start && !o.end) continue;
        if (!o.start || !o.end) return toast(t("optIncomplete"), true);
        opts.push(o);
      }
      // 没用过这个功能、而且数据库还没加这一栏时，不发这个字段，旧数据库也能照常保存
      if (opts.length || dateOptions(plan).length || "date_options" in plan) row.date_options = opts;
      // 出发地点同理：数据库还没加这一栏时，没填就不发
      const origin = $("#origin").value.trim();
      if (origin || (id && "origin" in plan)) row.origin = origin;
      const visa = $("#visa").value.trim();
      if (visa || (id && "visa_info" in plan)) row.visa_info = visa;
      const budget = parseAmt($("#budget").value);
      if (Number.isNaN(budget)) return toast(t("budgetBad"), true);
      const cur = $("#budget-cur").value, perPerson = $("#budget-basis").value !== "group";
      // 和别的新栏一样：没用预算、数据库也还没有这几栏时不发
      if (budget !== null || cur !== "SGD" || !perPerson || (id && "budget_total" in plan)) Object.assign(row, { budget_total: budget, budget_currency: cur, budget_per_person: perPerson });
      const fxRaw = $("#fx-rate").value.replace(/[,\s]/g, ""), fxCur = $("#fx-cur").value;
      const fx = fxRaw ? Number(fxRaw) : null;
      if (fxRaw && !(fx > 0 && fx < 1e8)) return toast(t("fxBad"), true);
      if (fx !== null || (id && "fx_rate" in plan)) Object.assign(row, { fx_rate: fx, fx_currency: fx !== null ? fxCur : "" });
      let acard = $("#acard").value.trim();
      if (acard && !/^https?:\/\//i.test(acard)) acard = "https://" + acard;
      if (acard && !/^https?:\/\/[^\s<>"]+$/i.test(acard)) return toast(t("arrivalCardBad"), true);
      if (acard || (id && "arrival_card_url" in plan)) row.arrival_card_url = acard;
      const bgUrl = $("#bg-url").value.trim();
      if (bgUrl && !safeHttpsUrl(bgUrl)) return toast(t("coverBad"), true);
      if (bgUrl) bgPath = "";                       // 改用网址后，旧的上传图片不再需要
      if (bgUrl || (id && "bg_url" in plan)) row.bg_url = bgUrl;
      if (startBg && bgPath !== startBg) row.bg_path = bgPath;
      if (routeBusy) return toast(t("photoWait"), true);
      const routeUrl = $("#route-url").value.trim();
      if (routeUrl && !safeHttpsUrl(routeUrl)) return toast(t("coverBad"), true);
      if (routeUrl) routePath = "";
      if (routeUrl || (id && "route_map_url" in plan)) row.route_map_url = routeUrl;
      if (routePath || startRoute) row.route_map_path = routePath;
      if (!id && routePath) row.id = planId;
      const cleanBg = () => {
        if (startBg && bgPath !== startBg) removePhotos([startBg]);
        removePhotos([startRoute, ...uploadedRoute].filter((x) => x && x !== routePath));
      };
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      try {
        const remember = () => { try { if (origin) localStorage.setItem(ORIGIN_KEY, origin); } catch (e) {} };
        if (id) {
          await q(sb.from("plans").update(row).eq("id", id));
          remember(); cleanBg();
          toast(t("saved"));
          go(`#/plan/${id}`);
        } else {
          const created = await q(sb.from("plans").insert(row).select("id").single());
          remember(); cleanBg();
          toast(t("createdSetAccess"));
          go(`#/plan/${created.id}/access`);
        }
      } catch (e) { fail(e); } finally { busy(btn, false); }
    };
    if (id) $("#del").onclick = async () => {
      if (!confirm(t("confirmDeletePlan", { title: plan.title }))) return;
      try {
        // 先记下这个计划所有行程段的图片，计划删掉后一起删
        const segs = await q(sb.from("segments").select("*").eq("plan_id", id)).catch(() => []);
        await q(sb.from("plans").delete().eq("id", id));
        removePhotos([...(plan.bg_path ? [plan.bg_path] : []), ...(plan.route_map_path ? [plan.route_map_path] : []), ...segs.flatMap((x) => (Array.isArray(x.photos) ? x.photos : []))]);
        toast(t("deleted"));
        go("#/");
      } catch (e) { fail(e); }
    };
  }

  // ───────── 计划详情：行程段 + 留言 ─────────
  // load.soft：同一个计划重新加载，不先清空页面（页面不会跳到最上面）；load.focus：加载完滚到这个行程段
  async function viewPlan(id, load = {}) {
    const keepY = window.scrollY;
    if (!load.soft) main.innerHTML = `${loaderHtml()}`;
    const [plan, perm] = await Promise.all([
      q(sb.from("plans").select("*").eq("id", id).maybeSingle()),
      q(sb.rpc("plan_permissions", { p: id })),
    ]);
    if (!plan) return (main.innerHTML = `<p><a href="#/">${t("allPlans")}</a></p><div class="notice error">${t("planNotFoundOrDenied")}</div>`);
    const [segments, leaders] = await Promise.all([
      q(sb.from("segments").select("*").eq("plan_id", id)
        .order("day_date", { ascending: true, nullsFirst: false }).order("start_time", { ascending: true, nullsFirst: true })
        .order("sort_order").order("created_at")),
      q(sb.from("plan_leaders").select("user_id, profile:profiles(display_name)").eq("plan_id", id)),
    ]);
    // 跟团成员（数据库还没加这张表时 members = null，整个区块不显示）
    // （plan_members 连到 profiles 两次：成员本人和添加的人，所以名字另外查，避免关系不明确而整块不显示）
    const members = await sb.from("plan_members").select("user_id, joined_at").eq("plan_id", id).order("joined_at")
      .then((r) => { if (r.error) console.warn("plan_members:", r.error); return r.error ? null : r.data || []; }, () => null);
    if (members && members.length) {
      const { data: names } = await sb.from("profiles").select("id, display_name").in("id", members.map((m) => m.user_id));
      const byId = Object.fromEntries((names || []).map((n) => [n.id, n]));
      for (const m of members) m.profile = byId[m.user_id] || null;
    }
    const iJoined = !!members && members.some((m) => m.user_id === me.id);
    const segIds = segments.map((s) => s.id);
    const comments = segIds.length
      ? await q(sb.from("comments").select("id, segment_id, user_id, body, created_at, updated_at, author:profiles(display_name)")
          .in("segment_id", segIds).order("created_at"))
      : [];
    const bySeg = {};
    for (const c of comments) (bySeg[c.segment_id] ||= []).push(c);
    const { full: photoUrls, small: photoSmall } = await signWithThumbs([...(plan.bg_path ? [plan.bg_path] : []), ...(plan.route_map_path ? [plan.route_map_path] : []), ...segments.flatMap((s) => (Array.isArray(s.photos) ? s.photos : []))]);
    const planBg = safeHttpsUrl(plan.bg_url) ? lighterImage(safeHttpsUrl(plan.bg_url)) : plan.bg_path ? photoSmall[plan.bg_path] : "";

    // 按日期分组
    const days = [];
    for (const s of segments) {
      const key = s.day_date || "";
      let d = days.find((x) => x.key === key);
      if (!d) days.push((d = { key, items: [] }));
      d.items.push(s);
    }

    const commentHtml = (c) => `
      <div class="comment" data-cid="${c.id}">
        <div class="comment-head">${c.author ? `<a class="author" href="#/user/${c.user_id}">${esc(c.author.display_name || t("noName"))}</a>` : `<b>${esc(t("deletedUser"))}</b>`}
          <span>${fmtDateTime(c.created_at)}${c.updated_at && c.updated_at !== c.created_at && new Date(c.updated_at) - new Date(c.created_at) > 1000 ? t("edited") : ""}</span>
          ${c.user_id === me.id ? `<button class="linkbtn small" data-act="cedit">${t("edit")}</button>` : ""}
          ${c.user_id === me.id || perm.can_edit ? `<button class="linkbtn danger small" data-act="cdel">${t("delete")}</button>` : ""}
        </div>
        <div class="pre cbody">${esc(c.body)}</div>
      </div>`;

    const view = getView();
    // 每天一个颜色：颜色顺序按计划随机打乱（同一个计划每次都一样），相邻的几天颜色一定不同
    const dayColors = shuffled(DAY_COLORS, id);
    const dayStyle = (i) => {
      const c = dayColors[i % dayColors.length];
      const bg = darkMode() ? "#13233a" : "#ffffff";
      return `--day:${c};--day-text:${readable(c, bg, darkMode() ? "#ffffff" : "#000000")};--day-soft:${mix(c, bg, darkMode() ? 0.78 : 0.9)}`;
    };
    // 行程图：自己的路线图（网址或上传）+ 真实地图（每天一种颜色，按时间连线）
    const routeImg = safeHttpsUrl(plan.route_map_url) ? safeHttpsUrl(plan.route_map_url) : plan.route_map_path ? (photoUrls[plan.route_map_path] || "") : "";
    const dayLabel = (d) => (d.key ? (dayIndex(plan.start_date, d.key) > 0 ? t("dayN", { n: dayIndex(plan.start_date, d.key) }) : fmtDate(d.key, false)) : t("datesTbd"));
    const mapViewHtml = () => {
      const withCoord = segments.filter(hasCoord).length;
      return `<div class="card route-card">
        ${routeImg ? `<h3 style="margin-top:0">🗺️ ${t("routeImage")}</h3>
          <button type="button" class="route-img-btn" data-photo="${esc(routeImg)}" aria-label="${esc(t("routeImage"))}">
            <img src="${esc(routeImg)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>` : ""}
        <h3${routeImg ? "" : ' style="margin-top:0"'}>📍 ${t("routeMap")}</h3>
        ${withCoord ? `<div class="route-days">
          <button type="button" class="chip on" data-rday="all">${t("allDays")}</button>
          ${days.map((d, i) => (d.items.some(hasCoord) ? `<button type="button" class="chip" data-rday="${i}" style="${dayStyle(i)}"><span class="gdot" style="background:var(--day)"></span>${esc(dayLabel(d))}</button>` : "")).join("")}
        </div>
        <div id="route-map" class="route-map"></div>
        <div id="route-stops" class="route-stops"></div>` : `<p class="muted">${t("noCoords")}</p>`}
        <p class="muted small">${t("routeHint")}</p>
      </div>`;
    };
    // 跟团：大家可以加入 / 退出；管理的人可以手动加人、移除
    const membersCard = () => `
      <div class="card members-card" id="members">
        <div class="spread">
          <h2 style="margin:0">👥 ${t("membersTitle", { n: members.length })}</h2>
          ${iJoined ? `<button type="button" class="btn sm leave-btn" data-mact="leave">🚪 ${t("leavePlan")}</button>`
            : `<button type="button" class="btn sm primary" data-mact="join">➕ ${t("joinPlan")}</button>`}
        </div>
        ${members.length ? `<div class="member-list">${members.map((m) => {
          const name = m.profile?.display_name || t("noName");
          const c = interestColor(name);
          return `<span class="member${m.user_id === me.id ? " me" : ""}">
            <a href="#/user/${m.user_id}"><span class="avatar sm" style="background:${c.bg};color:${c.fg}" aria-hidden="true">${esc([...name][0] || "?")}</span>${esc(name)}</a>
            ${perm.can_manage ? `<button type="button" class="member-x" data-mact="remove" data-uid="${m.user_id}" aria-label="${esc(t("removeMember", { name }))}">×</button>` : ""}
          </span>`;
        }).join("")}</div>` : `<p class="muted small">${t("noMembers")}</p>`}
        ${perm.can_manage ? `<div class="member-add"><select id="member-pick" aria-label="${esc(t("addMember"))}"><option value="">${t("loadingUsers")}</option></select>
          <button type="button" class="btn sm" data-mact="add">${t("addMember")}</button></div>` : ""}
      </div>`;
    // 预算（仅供参考）
    const bCur = plan.budget_currency || "SGD";
    const bSuffix = plan.budget_per_person === false ? t("groupShort") : t("perPersonShort");
    const fxRate = hasAmt(plan.fx_rate) && Number(plan.fx_rate) > 0 && plan.fx_currency && plan.fx_currency !== bCur ? Number(plan.fx_rate) : 0;
    const fxCur = plan.fx_currency || "";
    const local = (v) => (fxRate ? fmtMoney(Math.round(Number(v) * fxRate), fxCur) : "");
    const money = (v) => `${fmtMoney(v, bCur)}${bSuffix}`;
    const moneyFx = (v) => `${money(v)}${fxRate ? `（≈ ${local(v)}）` : ""}`;
    const sumBudget = (list) => list.filter((x) => hasAmt(x.budget)).reduce((a, x) => a + Number(x.budget), 0);
    const segBudgetCount = segments.filter((x) => hasAmt(x.budget)).length;
    const segTotal = sumBudget(segments);
    let budgetHtml = "";
    if (hasAmt(plan.budget_total) || segBudgetCount) {
      const parts = [];
      if (hasAmt(plan.budget_total)) parts.push(`<b>${t("budgetTotal")}</b> ${t("approx")} ${esc(moneyFx(plan.budget_total))}`);
      if (segBudgetCount) parts.push(`${t("budgetSegSum")} ${esc(moneyFx(segTotal))}`);
      if (hasAmt(plan.budget_total) && segBudgetCount) {
        const diff = Number(plan.budget_total) - segTotal;
        parts.push(diff >= 0 ? `<span class="ok">${t("budgetLeft", { m: esc(fmtMoney(diff, bCur)) })}</span>`
          : `<span class="no">${t("budgetOver", { m: esc(fmtMoney(-diff, bCur)) })}</span>`);
      }
      budgetHtml = `<div class="budget-box">💰 ${parts.join(" · ")} <span class="muted small">${t("forReference")}</span>
        ${fxRate ? `<div class="small fx-line">💱 ${t("fxRate")}：${esc(fmtMoney(1, bCur))} ≈ ${esc(fmtMoney(fxRate, fxCur))}</div>` : ""}</div>`;
    }
    // 集合时间 / 地点
    const meetHtml = (s) => (s.meet_time || s.meet_point
      ? `<div class="small meet">🚩 ${t("meetLabel")}${s.meet_time ? `<b>${esc(fmtTime(s.meet_time))}</b>` : ""}${s.meet_time && s.meet_point ? " · " : ""}${esc(s.meet_point || "")}</div>` : "");
    // 时间表模式：一行一个，只有时间、去哪里、在哪里集合
    const ttRow = (s) => {
      return `<div class="tt-row${s.start_time ? "" : " tt-untimed"}">
        <div class="tt-time">${s.start_time ? `${esc(fmtTime(s.start_time))}${s.end_time ? `<span class="tt-end">–${esc(fmtTime(s.end_time))}</span>` : ""}` : "—"}</div>
        <div class="tt-main">
          <button type="button" class="linkbtn tt-title" data-goto="${s.id}">${esc(s.title)}</button>
          ${s.location ? `<div class="small"><a href="${MAPS[s.map_provider === "amap" ? "amap" : "google"](s.location)}" target="_blank" rel="noopener">📍 ${esc(s.location)}</a></div>` : ""}
          ${meetHtml(s)}
          ${s.tt_note ? `<div class="small tt-note">📝 ${esc(s.tt_note)}</div>` : ""}
        </div></div>`;
    };
    const segHtml = (s) => {
      const cs = bySeg[s.id] || [];
      const time = s.start_time ? `${fmtTime(s.start_time)}${s.end_time ? "–" + fmtTime(s.end_time) : ""}` : "";
      // 图片网址：全部用封面的样子显示，多张可以左右滑
      const imgs = segImages(s).map(lighterImage);
      return `
      <div class="card seg" id="seg-${s.id}" data-sid="${s.id}">
        ${imgs.length ? `<div class="seg-covers${imgs.length > 1 ? " multi" : ""}">${imgs.map((u, i) => `<figure class="seg-cover">
          <button type="button" class="seg-cover-btn" data-photo="${esc(u)}" aria-label="${esc(t("photoN", { title: s.title, n: i + 1 }))}">
            <img src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>
          ${imgs.length > 1 ? `<span class="cover-count">${i + 1} / ${imgs.length}</span>` : ""}
        </figure>`).join("")}</div>` : ""}
        <div class="spread">
          <div>
            <h3>${time ? `<span class="seg-time">${esc(time)}</span>` : ""}${esc(s.title)}</h3>
            ${s.location ? `<div class="small">${mapLink(s.location, s.map_provider)}</div>` : ""}
            ${hasAmt(s.budget) ? `<div class="small seg-budget">💰 ${t("approx")} ${esc(moneyFx(s.budget))}</div>` : ""}
            ${meetHtml(s)}
          </div>
          ${perm.can_edit ? `<div class="seg-actions"><button class="btn sm" data-act="sedit">${t("edit")}</button>
            <button class="btn sm danger" data-act="sdel">${t("delete")}</button></div>` : ""}
        </div>
        ${s.details ? `<div class="pre" style="margin-top:8px">${esc(s.details)}</div>` : ""}
        ${(s.photos || []).some((p) => photoUrls[p]) ? `<div class="seg-photos">${(s.photos || []).filter((p) => photoUrls[p]).map((p, i) =>
          `<button type="button" class="seg-photo" data-photo="${esc(photoUrls[p])}" aria-label="${esc(t("photoN", { title: s.title, n: i + 1 }))}">
            <img src="${esc(photoSmall[p])}" alt="" loading="lazy" decoding="async" width="240" height="180"></button>`).join("")}</div>` : ""}
        <div class="comments">
          <div class="muted small">💬 ${t("commentsCount", { n: cs.length })}</div>
          ${cs.map(commentHtml).join("")}
          ${perm.can_comment ? `<form class="comment-form" data-act="cadd">
              <textarea maxlength="2000" placeholder="${esc(t("commentPh"))}" required></textarea>
              <button class="btn sm primary" type="submit">${t("send")}</button></form>`
            : `<div class="muted small" style="margin-top:6px">${t("cannotComment")}</div>`}
        </div>
      </div>`;
    };

    const dayHead = (key, items = []) => {
      const sub = items.some((x) => hasAmt(x.budget)) ? `<span class="badge day-budget" title="${esc(t("budgetDay"))}">💰 ${esc(money(sumBudget(items)))}</span>` : "";
      if (!key) return `<div class="day-head"><h2>${t("datesTbd")}</h2>${sub}</div>`;
      const n = dayIndex(plan.start_date, key);
      return `<div class="day-head"><h2>${n && n > 0 ? t("dayN", { n }) : esc(fmtDate(key, false))}</h2>
        <span class="muted">${esc(fmtDate(key))}</span>${dayHolidayTags(key)}${sub}</div>`;
    };
    // 可选时间段（日期还没定时列几个方案；和正式日期一样的那个标「已定」）
    const opts = dateOptions(plan);
    const optsCard = opts.length ? `
      <div class="card">
        <div class="spread"><h2 style="margin:0">${t("dateOptions")}</h2><span class="muted small">${t("holidayRef")}</span></div>
        <div class="opt-list">${opts.map((o, i) => {
          const chosen = o.start === plan.start_date && o.end === plan.end_date;
          return `<div class="opt-item${chosen ? " chosen" : ""}">
            <div><b>${t("optionN", { n: i + 1 })}</b> · ${esc(fmtRange(o.start, o.end))}
              ${chosen ? `<span class="badge">${t("chosen")}</span>` : ""}
              ${o.note ? `<div class="small">${esc(o.note)}</div>` : ""}</div>
            ${rangeInfoHtml(o.start, o.end)}
          </div>`;
        }).join("")}</div>
      </div>` : "";

    main.innerHTML = `
      <p><a href="#/">${t("allPlans")}</a></p>
      <div class="card">
        <div class="plan-head${planBg ? " has-bg" : ""}"${planBg ? ` style="--plan-bg:${esc(cssUrl(planBg))}"` : ""}>
        <div class="spread">
          <div>
            <h1>${esc(plan.title)}</h1>
            <div class="muted">${!plan.start_date && opts.length ? esc(t("nOptions", { n: opts.length })) : esc(fmtRange(plan.start_date, plan.end_date))}${routeText(plan) ? " · " + esc(routeText(plan)) : ""}</div>
            ${plan.start_date && plan.end_date ? rangeInfoHtml(plan.start_date, plan.end_date) : ""}
            ${leaders.length ? `<div class="small" style="margin-top:6px">${t("leadersLabel")}${leaders.map((l) => `<a class="badge" href="#/user/${l.user_id}">${esc(l.profile?.display_name || "?")}</a>`).join("")}</div>` : ""}
          </div>
          ${perm.can_manage || (plan.visa_info || "").trim() || safeUrl(plan.arrival_card_url) ? `<div class="row">
            ${safeUrl(plan.arrival_card_url) ? `<a class="btn sm" href="${esc(safeUrl(plan.arrival_card_url))}" target="_blank" rel="noopener">🛬 ${t("arrivalCardBtn")}</a>` : ""}
            ${(plan.visa_info || "").trim() || perm.can_manage ? `<button type="button" class="btn sm" id="visa-btn">🛂 ${t("visaBtn")}</button>` : ""}
            ${perm.can_manage ? `<a class="btn sm" href="#/plan/${id}/edit">✏️ ${t("editPlanBtn")}</a>
            <a class="btn sm" href="#/plan/${id}/access">👥 ${t("accessTitle")}</a>` : ""}</div>` : ""}
        </div>
        ${budgetHtml}
        </div>
        ${plan.description ? `<div class="pre" style="margin-top:12px">${linkify(plan.description)}</div>` : ""}
      </div>
      ${members ? membersCard() : ""}
      ${optsCard}
      ${perm.can_edit ? `<div class="row"><button class="btn primary" id="add-seg">＋ ${t("addSegment")}</button></div><div id="seg-form-top"></div>` : ""}
      ${segments.length === 0 ? `<p class="muted">${t("noSegments")}${perm.can_edit ? t("noSegmentsHint") : ""}</p>` : ""}
      ${segments.length ? `<div class="view-switch" role="tablist" aria-label="${esc(t("viewMode"))}">
        <button type="button" role="tab" data-view="detail" aria-selected="${view === "detail"}">📋 ${t("viewDetail")}</button>
        <button type="button" role="tab" data-view="timetable" aria-selected="${view === "timetable"}">🕒 ${t("viewTimetable")}</button>
        <button type="button" role="tab" data-view="map" aria-selected="${view === "map"}">🗺️ ${t("viewMap")}</button></div>` : ""}
      ${view === "map" ? mapViewHtml() : view === "timetable"
        ? `<div class="card timetable">${days.map((d, i) => `<section class="tt-day" style="${dayStyle(i)}">${dayHead(d.key, d.items)}${d.items.map(ttRow).join("")}</section>`).join("")}</div>`
        : days.map((d, i) => `<section class="day" style="${dayStyle(i)}">${dayHead(d.key, d.items)}${d.items.map(segHtml).join("")}</section>`).join("")}`;

    const reload = (o = {}) => viewPlan(id, { soft: true, ...o });
    // 重新加载后回到原来的位置：有指定行程段就滚到那一段，没有就回到原来的高度
    if (load.soft) {
      const el = load.focus && document.getElementById("seg-" + load.focus);
      if (el) {
        el.scrollIntoView({ block: "center" });
        el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1600);
      } else window.scrollTo(0, keepY);
    }
    const vb = $("#visa-btn");
    if (vb) vb.onclick = () => showVisa(plan, perm.can_manage);
    if (view === "map" && $("#route-map")) drawRouteMap();
    const mcard = $("#members");
    if (mcard) {
      const scrollToMembers = () => reload({}).then(() => document.getElementById("members")?.scrollIntoView({ block: "center" }));
      // 管理的人：可以加的人（还没在团里的）
      const pick = $("#member-pick");
      if (pick) sb.rpc("admin_list_users").then(({ data }) => {
        const inTeam = new Set(members.map((m) => m.user_id));
        const rest = (data || []).filter((u) => !inTeam.has(u.id)).sort((a, b) => (a.display_name || "").localeCompare(b.display_name || ""));
        pick.innerHTML = `<option value="">${esc(t("pickMember"))}</option>` + rest.map((u) => `<option value="${u.id}">${esc(u.display_name || u.email)}</option>`).join("");
      });
      mcard.onclick = async (e) => {
        const b = e.target.closest("[data-mact]");
        if (!b) return;
        const act = b.dataset.mact;
        try {
          if (act === "join") { await q(sb.from("plan_members").insert({ plan_id: id, user_id: me.id })); toast(t("joinedToast")); }
          else if (act === "leave") {
            if (!confirm(t("confirmLeave"))) return;
            await q(sb.from("plan_members").delete().eq("plan_id", id).eq("user_id", me.id)); toast(t("leftToast"));
          } else if (act === "add") {
            const uid = pick.value;
            if (!uid) return toast(t("pickMember"), true);
            await q(sb.from("plan_members").insert({ plan_id: id, user_id: uid })); toast(t("memberAdded"));
          } else if (act === "remove") {
            if (!confirm(t("confirmRemoveMember"))) return;
            await q(sb.from("plan_members").delete().eq("plan_id", id).eq("user_id", b.dataset.uid)); toast(t("memberRemoved"));
          }
          scrollToMembers();
        } catch (err) { fail(err); }
      };
    }
    async function drawRouteMap() {
      let L;
      try { L = await loadLeaflet(); } catch (e) { $("#route-map").innerHTML = `<p class="muted">${t("mapLoadFail")}</p>`; return; }
      const box = $("#route-map");
      if (!box || box.dataset.ready) return;
      box.dataset.ready = "1";
      const map = L.map(box, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      const layers = days.map((d, i) => {
        const pts = d.items.filter(hasCoord);
        const color = dayColors[i % dayColors.length];
        const g = L.layerGroup();
        pts.forEach((s, k) => {
          const icon = L.divIcon({ className: "route-pin", html: `<span style="background:${color}">${k + 1}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
          L.marker([Number(s.lat), Number(s.lng)], { icon, title: s.title })
            .bindPopup(`<b>${esc(dayLabel(d))} · ${esc(s.start_time ? fmtTime(s.start_time) + " " : "")}${esc(s.title)}</b>${s.location ? `<br>${esc(s.location)}` : ""}`).addTo(g);
        });
        if (pts.length > 1) L.polyline(pts.map((s) => [Number(s.lat), Number(s.lng)]), { color, weight: 4, opacity: 0.75, dashArray: "6 8" }).addTo(g);
        return { g, pts, i };
      });
      const show = (which) => {
        layers.forEach((x) => map.removeLayer(x.g));
        const sel = which === "all" ? layers : layers.filter((x) => String(x.i) === String(which));
        sel.forEach((x) => x.g.addTo(map));
        const all = sel.flatMap((x) => x.pts.map((s) => [Number(s.lat), Number(s.lng)]));
        if (all.length === 1) map.setView(all[0], 13); else if (all.length) map.fitBounds(all, { padding: [30, 30] });
        // 选了某一天：按时间列出地点，并给一个谷歌地图路线链接
        const stops = $("#route-stops");
        if (which === "all" || !sel[0]) { stops.innerHTML = ""; return; }
        const x = sel[0];
        const ll = (s) => `${Number(s.lat)},${Number(s.lng)}`;
        const gm = x.pts.length > 1 ? `https://www.google.com/maps/dir/?api=1&origin=${ll(x.pts[0])}&destination=${ll(x.pts[x.pts.length - 1])}${x.pts.length > 2 ? "&waypoints=" + x.pts.slice(1, -1).slice(0, 8).map(ll).join("%7C") : ""}&travelmode=driving` : "";
        stops.innerHTML = `<ol>${x.pts.map((s) => `<li>${s.start_time ? `<b>${esc(fmtTime(s.start_time))}</b> ` : ""}${esc(s.title)}</li>`).join("")}</ol>
          ${gm ? `<a class="btn sm" href="${esc(gm)}" target="_blank" rel="noopener">🧭 ${t("openRouteGoogle")}</a>` : ""}`;
      };
      show("all");
      $$("[data-rday]").forEach((b) => { b.onclick = () => {
        $$("[data-rday]").forEach((x) => x.classList.toggle("on", x === b));
        show(b.dataset.rday);
      }; });
      setTimeout(() => map.invalidateSize(), 50);
    }

    // 行程段表单（新建或修改）
    const segForm = (s, mount) => {
      const lastDay = segments.length ? segments.filter((x) => x.day_date).map((x) => x.day_date).sort().pop() : null;
      const v = s || { day_date: lastDay || plan.start_date || "", start_time: "", end_time: "", title: "", location: "", details: "", sort_order: 0 };
      const box = document.createElement("div");
      box.className = "card";
      box.innerHTML = `
        <h3>${s ? t("editSegment") : t("addSegment")}</h3>
        <form>
          <label id="seg-date-label">${t("segDate")}</label>
          <input name="day_date" type="hidden" value="${esc(v.day_date || "")}" data-datepicker data-optional
            data-min="${esc(plan.start_date || "")}" data-max="${esc(plan.end_date || "")}"
            data-quick="${plan.start_date ? "min" : "today"}" data-min-label="${esc(t("dayN", { n: 1 }))}"
            data-placeholder="${esc(t("datesTbd"))}" data-labelledby="seg-date-label">
          <div class="grid2">
            <div><label>${t("startTime")}</label><input name="start_time" type="time" value="${esc(fmtTime(v.start_time))}"></div>
            <div><label>${t("endTime")}</label><input name="end_time" type="time" value="${esc(fmtTime(v.end_time))}"></div>
          </div>
          <label>${t("segTitle")}</label>
          <input name="title" type="text" maxlength="120" required value="${esc(v.title)}" placeholder="${esc(t("segTitlePh"))}">
          <label>${t("location")}</label>
          <input name="location" type="text" maxlength="200" value="${esc(v.location)}" placeholder="${esc(t("locationPh"))}">
          <div class="coord-row">
            <input name="lat" type="text" inputmode="decimal" maxlength="12" value="${hasCoord(v) ? esc(String(Number(v.lat))) : ""}" placeholder="${esc(t("lat"))}" aria-label="${esc(t("lat"))}">
            <input name="lng" type="text" inputmode="decimal" maxlength="12" value="${hasCoord(v) ? esc(String(Number(v.lng))) : ""}" placeholder="${esc(t("lng"))}" aria-label="${esc(t("lng"))}">
            <button type="button" class="btn sm" data-geocode>📍 ${t("geocode")}</button>
          </div>
          <div class="muted small">${t("coordHint")}</div>
          <div class="map-choice" role="radiogroup" aria-label="${esc(t("mapChoice"))}">
            <span class="muted small">${t("mapChoice")}</span>
            <label class="inline"><input type="radio" name="map_provider" value="google" ${(v.map_provider || lastMap()) !== "amap" ? "checked" : ""}> ${t("mapGoogle")}</label>
            <label class="inline"><input type="radio" name="map_provider" value="amap" ${(v.map_provider || lastMap()) === "amap" ? "checked" : ""}> ${t("mapAmap")}</label>
            <a class="small map-test" target="_blank" rel="noopener" href="#">${t("mapPreview")}</a>
          </div>
          <div class="grid2">
            <div><label>🚩 ${t("meetTime")}</label><input name="meet_time" type="time" value="${esc(fmtTime(v.meet_time))}"></div>
            <div><label>🚩 ${t("meetPoint")}</label><input name="meet_point" type="text" maxlength="120" value="${esc(v.meet_point || "")}" placeholder="${esc(t("meetPointPh"))}"></div>
          </div>
          <label>📝 ${t("ttNote")}</label>
          <input name="tt_note" type="text" maxlength="120" value="${esc(v.tt_note || "")}" placeholder="${esc(t("ttNotePh"))}">
          <label>${t("details")}</label>
          <textarea name="details" maxlength="5000" rows="4">${esc(v.details)}</textarea>
          ${perm.can_manage ? `<label>💰 ${t("segBudget", { c: bCur, b: plan.budget_per_person === false ? t("wholeGroup") : t("perPerson") })}</label>
          <input name="budget" type="text" inputmode="decimal" maxlength="16" value="${hasAmt(v.budget) ? esc(String(Number(v.budget))) : ""}" placeholder="${esc(t("segBudgetPh"))}">` : ""}
          <label>🖼️ ${t("imageUrls")}</label>
          <textarea name="image_urls" rows="3" maxlength="2600" placeholder="https://…&#10;https://…">${esc(segImages(v).join("\n"))}</textarea>
          <div class="muted small">${t("imageUrlsHint")}</div>
          <div class="photo-edit${(v.photos || []).length ? "" : " hidden"}"></div>
          <div class="row" style="margin-top:12px">
            <button class="btn primary" type="submit">${t("save")}</button>
            <button class="btn" type="button" data-cancel>${t("cancel")}</button>
          </div>
        </form>`;
      mount.replaceChildren(box);
      JJDatePicker.enhance(box);
      // 「预览」链接：用现在选的地图打开输入的地点，保存前可以先确认找对了地方
      const paintMapTest = () => {
        const place = $("input[name=location]", box).value.trim();
        const provider = $("input[name=map_provider]:checked", box)?.value === "amap" ? "amap" : "google";
        const a = $(".map-test", box);
        a.href = place ? MAPS[provider](place) : "#";
        a.classList.toggle("hidden", !place);
      };
      box.addEventListener("input", paintMapTest);
      box.addEventListener("change", paintMapTest);
      paintMapTest();

      // ── 图片：最多 3 张。选了马上缩小、上传；点「保存」才挂到行程段上 ──
      const startPhotos = Array.isArray(v.photos) ? [...v.photos] : [];
      let photos = [...startPhotos];
      const uploadedNow = [];                       // 这次上传的，没保存就删掉
      const localUrl = { ...photoSmall };           // 路径 → 可以显示的链接（小图）
      let uploading = 0;
      const paintPhotos = () => {
        $(".photo-edit", box).innerHTML = photos.map((p, i) => `
          <div class="photo-tile">${localUrl[p] ? `<img src="${esc(localUrl[p])}" alt="">` : ""}
            <button type="button" class="photo-x" data-rm-photo="${i}" aria-label="${esc(t("removePhoto"))}">×</button></div>`).join("")
          + (uploading ? `<div class="photo-tile busy">${t("photoUploading")}</div>` : "")
          + "";   // 现在只用图片网址，不再上传；以前上传的图片还可以在这里移除
      };
      paintPhotos();
      // 自动定位：按「地点」查坐标
      $("[data-geocode]", box).onclick = async (e) => {
        const q = $("input[name=location]", box).value.trim() || $("input[name=title]", box).value.trim();
        if (!q) return toast(t("geoNeedPlace"), true);
        const b = e.currentTarget; busy(b, true);
        try {
          const r = await geocode(q);
          if (!r) return toast(t("geoNotFound"), true);
          $("input[name=lat]", box).value = r.lat.toFixed(6);
          $("input[name=lng]", box).value = r.lng.toFixed(6);
          toast(t("geoFound", { name: r.name.split(",").slice(0, 3).join(",") }));
        } catch (err) { toast(t("geoFail"), true); } finally { busy(b, false); }
      };
      $(".photo-edit", box).addEventListener("click", (e) => {
        const x = e.target.closest("[data-rm-photo]");
        if (x) { photos.splice(Number(x.dataset.rmPhoto), 1); paintPhotos(); }
      });
      $(".photo-edit", box).addEventListener("change", async (e) => {
        if (!e.target.matches("[data-photo-file]")) return;
        const files = [...e.target.files];
        const room = PHOTO_MAX - photos.length - uploading;
        if (files.length > room) toast(t("photoTooMany", { n: PHOTO_MAX }), true);
        for (const file of files.slice(0, Math.max(0, room))) {
          uploading++; paintPhotos();
          try {
            const { path, blob } = await uploadImage(`${id}/${newId()}.jpg`, file);
            uploadedNow.push(path);
            localUrl[path] = URL.createObjectURL(blob);
            photos.push(path);
          } catch (err) { fail(err); }
          finally { uploading--; paintPhotos(); }
        }
      });

      box.scrollIntoView({ behavior: "smooth", block: "center" });
      $("input[name=title]", box).focus();
      $("[data-cancel]", box).onclick = () => {
        removePhotos(uploadedNow);                  // 取消了：这次上传的图片删掉
        s ? reload({ focus: s.id }) : box.remove();
      };
      $("form", box).onsubmit = async (ev) => {
        ev.preventDefault();
        const f = ev.target.elements;
        const row = {
          day_date: f.day_date.value || null,
          start_time: f.start_time.value || null,
          end_time: f.end_time.value || null,
          title: f.title.value.trim(),
          location: f.location.value.trim(),
          details: f.details.value,
        };
        // 还没运行新 schema 的数据库没有这一栏：选谷歌地图（默认）时就不发，免得保存失败
        const provider = f.map_provider.value === "amap" ? "amap" : "google";
        if (provider === "amap" || (s && "map_provider" in s)) row.map_provider = provider;
        try { localStorage.setItem(MAP_KEY, provider); } catch (e) { /* 读写不了也没关系 */ }
        if (perm.can_manage && f.budget) {
          const b = parseAmt(f.budget.value);
          if (Number.isNaN(b)) return toast(t("budgetBad"), true);
          if (b !== null || (s && "budget" in s)) row.budget = b;
        }
        const urls = f.image_urls.value.split(/\s+/).map((x) => x.trim()).filter(Boolean);
        if (urls.some((u) => !safeHttpsUrl(u) || u.length > 500)) return toast(t("coverBad"), true);
        if (urls.length > IMG_MAX) return toast(t("imageUrlsTooMany", { n: IMG_MAX }), true);
        // 第一张也存成封面网址（旧版本网页也看得到）；数据库还没加图片网址这一栏时只存封面
        if (urls.length || (s && ("image_urls" in s || "cover_url" in s))) {
          if (!s || "image_urls" in s || urls.length > 1) row.image_urls = urls;
          row.cover_url = urls[0] || "";
          if (s && s.cover_url !== row.cover_url) Object.assign(row, { cover_credit: "", cover_source: "" });
        }
        const mt = f.meet_time.value || null, mp = f.meet_point.value.trim();
        if (mt || mp || (s && "meet_point" in s)) Object.assign(row, { meet_time: mt, meet_point: mp });
        const la = f.lat.value.trim(), lo = f.lng.value.trim();
        if ((la || lo) && !(la !== "" && lo !== "" && Math.abs(Number(la)) <= 90 && Math.abs(Number(lo)) <= 180)) return toast(t("coordBad"), true);
        if (la || lo || (s && "lat" in s)) Object.assign(row, { lat: la ? Number(la) : null, lng: lo ? Number(lo) : null });
        const tn = f.tt_note.value.trim();
        if (tn || (s && "tt_note" in s)) row.tt_note = tn;
        if (uploading) return toast(t("photoWait"), true);
        // 同样：没用图片功能、数据库也还没有这一栏时不发
        if (photos.length || startPhotos.length || (s && "photos" in s)) row.photos = photos;
        const btn = $("button[type=submit]", box);
        busy(btn, true);
        try {
          let focus = s?.id;
          if (s) await q(sb.from("segments").update(row).eq("id", s.id));
          else focus = (await q(sb.from("segments").insert({ ...row, plan_id: id }).select("id").single()))?.id;
          // 不再用的图片文件删掉：移除的旧图，和这次上传了又移除的
          removePhotos([...startPhotos, ...uploadedNow].filter((p) => !photos.includes(p)));
          toast(t("saved"));
          reload({ focus });
        } catch (e) { fail(e); busy(btn, false); }
      };
    };

    if (perm.can_edit) $("#add-seg").onclick = () => segForm(null, $("#seg-form-top"));

    main.onclick = async (ev) => {
      const vs = ev.target.closest("[data-view]");
      if (vs) { setView(vs.dataset.view); return reload(); }
      const go2 = ev.target.closest("[data-goto]");
      if (go2) {
        setView("detail");
        return reload({ focus: go2.dataset.goto });
      }
      const ph = ev.target.closest("[data-photo]");
      if (ph) return openPhoto(ph.dataset.photo, ph.getAttribute("aria-label"));
      const btn = ev.target.closest("[data-act]");
      if (!btn || btn.tagName === "FORM") return;
      const segEl = btn.closest("[data-sid]");
      const seg = segEl && segments.find((s) => s.id === segEl.dataset.sid);
      const act = btn.dataset.act;
      try {
        if (act === "sedit" && seg) {
          const holder = document.createElement("div");
          segEl.replaceWith(holder);
          segForm(seg, holder);
        } else if (act === "sdel" && seg) {
          if (!confirm(t("confirmDeleteSeg", { title: seg.title }))) return;
          await q(sb.from("segments").delete().eq("id", seg.id));
          removePhotos(seg.photos || []);
          toast(t("deleted"));
          reload();
        } else if (act === "cdel") {
          const cid = btn.closest("[data-cid]").dataset.cid;
          if (!confirm(t("confirmDeleteComment"))) return;
          await q(sb.from("comments").delete().eq("id", cid));
          reload({ focus: seg?.id });
        } else if (act === "cedit") {
          const cEl = btn.closest("[data-cid]");
          const c = comments.find((x) => x.id === cEl.dataset.cid);
          const body = $(".cbody", cEl);
          body.innerHTML = `<form class="comment-form"><textarea maxlength="2000" required>${esc(c.body)}</textarea>
            <button class="btn sm primary" type="submit">${t("save")}</button><button class="btn sm" type="button">${t("cancel")}</button></form>`;
          $("button[type=button]", body).onclick = reload;
          $("form", body).onsubmit = async (e2) => {
            e2.preventDefault();
            try {
              await q(sb.from("comments").update({ body: $("textarea", body).value.trim() }).eq("id", c.id));
              reload({ focus: seg?.id });
            } catch (e) { fail(e); }
          };
        }
      } catch (e) { fail(e); }
    };

    $$("form[data-act=cadd]").forEach((form) => {
      const ta = $("textarea", form);
      ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const body = ta.value.trim();
        if (!body) return;
        const sid = form.closest("[data-sid]").dataset.sid;
        const btn = $("button", form);
        busy(btn, true);
        try {
          await q(sb.from("comments").insert({ segment_id: sid, body }));
          await reload({ focus: sid });
        } catch (e) { fail(e); busy(btn, false); }
      };
    });
  }

  // ───────── 计划可见范围 + 领队 ─────────
  async function viewAccess(id) {
    if (!me.perms.can_manage_plans) return (main.innerHTML = `<div class="notice error">${t("onlyManagersAccess")}</div>`);
    main.innerHTML = `${loaderHtml()}`;
    const [plan, groups, users, access, leaders] = await Promise.all([
      q(sb.from("plans").select("id, title").eq("id", id).maybeSingle()),
      q(sb.from("groups").select("*").order("sort_order").order("name")),
      q(sb.rpc("admin_list_users")),
      q(sb.from("plan_access").select("*").eq("plan_id", id)),
      q(sb.from("plan_leaders").select("user_id").eq("plan_id", id)),
    ]);
    if (!plan) return (main.innerHTML = `<div class="notice error">${t("planNotFound")}</div>`);
    const gState = {}, uState = {};
    for (const a of access) {
      if (a.group_id) gState[a.group_id] = a.effect;
      if (a.user_id) uState[a.user_id] = a.effect;
    }
    const leaderSet = new Set(leaders.map((l) => l.user_id));
    const gById = Object.fromEntries(groups.map((g) => [g.id, g]));
    const isManager = (u) => u.is_admin || u.group_ids.some((g) => gById[g]?.can_manage_plans);
    const leaderCapable = (u) => u.group_ids.some((g) => gById[g]?.can_edit_assigned);

    // 和数据库 can_view_plan() 一样的判断，用来预览结果
    function result(u) {
      if (isManager(u)) return [t("resManager"), "ok"];
      if (leaderSet.has(u.id)) return [t("resLeader"), "ok"];
      if (uState[u.id]) return uState[u.id] === "allow" ? [t("resUserAllow"), "ok"] : [t("resUserDeny"), "no"];
      if (u.group_ids.some((g) => gState[g] === "deny")) return [t("resGroupDeny"), "no"];
      if (u.group_ids.some((g) => gState[g] === "allow")) return [t("resGroupAllow"), "ok"];
      return [t("resNone"), "no"];
    }
    const groupBadges = (u) => u.group_ids.filter((g) => gById[g])
      .sort((a, b) => gById[a].sort_order - gById[b].sort_order)
      .map((g) => groupBadge(gById[g].name, gById[g].color, "", gById[g].logo_path)).join("") || "—";

    main.innerHTML = `
      <p><a href="#/plan/${id}">${t("backToPlan")}</a></p>
      <h1>${t("accessTitle")}</h1>
      <p class="muted">${esc(t("quoted", { s: plan.title }))}</p>
      <div class="notice small">${t("accessRules")}</div>
      <div class="card">
        <h2 style="margin-top:0">${t("byGroup")}</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>${t("group")}</th><th>${t("permissions")}</th><th>${t("members")}</th><th>${t("setting")}</th></tr></thead>
          <tbody>${groups.map((g) => `
            <tr><td>${groupBadge(g.name, g.color, "", g.logo_path)}<div class="muted small">${esc(gDesc(g.name, g.description))}</div></td>
              <td class="small">${g.can_manage_plans ? t("permManageAll") : g.can_edit_assigned ? t("permLeader") : g.can_comment ? t("permViewComment") : t("permViewOnly")}</td>
              <td>${users.filter((u) => u.group_ids.includes(g.id)).length}</td>
              <td><select data-g="${g.id}" ${g.can_manage_plans ? `disabled title="${esc(t("managerAlwaysSees"))}"` : ""}>
                <option value="">${t("notSet")}</option>
                <option value="allow" ${gState[g.id] === "allow" ? "selected" : ""}>✅ ${t("allowView")}</option>
                <option value="deny" ${gState[g.id] === "deny" ? "selected" : ""}>⛔ ${t("denyView")}</option>
              </select></td></tr>`).join("")}
          </tbody></table></div>
      </div>
      <div class="card">
        <div class="spread"><h2 style="margin-top:0">${t("byUser")}</h2>
          <input type="search" id="usearch" placeholder="${esc(t("searchUser"))}" style="max-width:240px"></div>
        <p class="muted small">${t("leaderHint")}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>${t("user")}</th><th>${t("group")}</th><th>${t("individual")}</th><th>${t("leader")}</th><th>${t("result")}</th></tr></thead>
          <tbody id="utbody">${users.map((u) => `
            <tr data-u="${u.id}" data-search="${esc((u.display_name + " " + u.email).toLowerCase())}">
              <td><b>${esc(u.display_name || t("noName"))}</b><div class="muted small">${esc(u.email)}</div></td>
              <td class="small">${u.is_admin ? `<span class="badge red">${t("admin")}</span>` : ""}${groupBadges(u)}</td>
              <td><select data-uset="${u.id}">
                <option value="">${t("followGroup")}</option>
                <option value="allow" ${uState[u.id] === "allow" ? "selected" : ""}>✅ ${t("allowView")}</option>
                <option value="deny" ${uState[u.id] === "deny" ? "selected" : ""}>⛔ ${t("denyView")}</option>
              </select></td>
              <td><label class="inline"><input type="checkbox" data-lead="${u.id}" ${leaderSet.has(u.id) ? "checked" : ""}>
                ${leaderCapable(u) || isManager(u) ? "" : `<span class="muted small" title="${esc(t("notLeaderGroup"))}">⚠️</span>`}</label></td>
              <td class="small" data-res="${u.id}"></td>
            </tr>`).join("")}
          </tbody></table></div>
      </div>
      <div class="row"><button class="btn primary" id="save">${t("saveSettings")}</button><a class="btn" href="#/plan/${id}">${t("cancel")}</a></div>`;

    const paint = () => {
      for (const u of users) {
        const [txt, cls] = result(u);
        const cell = $(`[data-res="${u.id}"]`);
        cell.innerHTML = `<span class="badge ${cls === "ok" ? "" : "gray"}">${esc(txt)}</span>`;
      }
    };
    paint();
    main.onchange = (ev) => {
      const t = ev.target;
      if (t.dataset.g) gState[t.dataset.g] = t.value || undefined;
      if (t.dataset.uset) uState[t.dataset.uset] = t.value || undefined;
      if (t.dataset.lead) t.checked ? leaderSet.add(t.dataset.lead) : leaderSet.delete(t.dataset.lead);
      paint();
    };
    main.onclick = null;
    $("#usearch").oninput = (ev) => {
      const s = ev.target.value.trim().toLowerCase();
      $$("#utbody tr").forEach((tr) => tr.classList.toggle("hidden", !!s && !tr.dataset.search.includes(s)));
    };
    $("#save").onclick = async (ev) => {
      const entries = [
        ...Object.entries(gState).filter(([, e]) => e).map(([group_id, effect]) => ({ group_id, effect })),
        ...Object.entries(uState).filter(([, e]) => e).map(([user_id, effect]) => ({ user_id, effect })),
      ];
      busy(ev.target, true);
      try {
        await q(sb.rpc("set_plan_access", { p: id, entries, leader_ids: [...leaderSet] }));
        toast(t("saved"));
        go(`#/plan/${id}`);
      } catch (e) { fail(e); busy(ev.target, false); }
    };
  }

  // ───────── 管理后台 ─────────
  async function viewAdmin(tab) {
    if (!me.perms.is_admin) return (main.innerHTML = `<div class="notice error">${t("onlyAdmin")}</div>`);
    main.innerHTML = `
      <h1>${t("navAdmin")}</h1>
      <div class="tabs">
        <a href="#/admin/users" class="${tab === "users" ? "active" : ""}">${t("tabUsers")}</a>
        <a href="#/admin/groups" class="${tab === "groups" ? "active" : ""}">${t("tabGroups")}</a>
      </div>
      <div id="tab">${loaderHtml()}</div>`;
    main.onclick = null;
    main.onchange = null;
    if (tab === "groups") return adminGroups($("#tab"));
    return adminUsers($("#tab"));
  }

  // 页面底部的「保存全部」条
  const saveBarHtml = () => `
      <div class="savebar">
        <span class="muted small" data-dirty-count>${t("noChanges")}</span>
        <button class="btn primary" type="button" data-save-all disabled>${t("saveAll")}</button>
      </div>`;
  function paintSaveBar(box, n) {
    unsaved = n;
    $("[data-dirty-count]", box).textContent = n ? t("unsavedN", { n }) : t("noChanges");
    $("[data-save-all]", box).disabled = !n;
  }

  async function adminUsers(box) {
    const [groups, users] = await Promise.all([
      q(sb.from("groups").select("*").order("sort_order").order("name")),
      q(sb.rpc("admin_list_users")),
    ]);
    // 和数据库 admin_group_id() 同样的选法
    const adminGroupId = (groups.filter((g) => g.can_manage_plans)
      .sort((a, b) => (b.name === "管理") - (a.name === "管理") || a.sort_order - b.sort_order)[0] || {}).id;
    const pending = users.filter((u) => !u.is_admin && u.group_ids.every((g) => groups.find((x) => x.id === g)?.is_default));
    box.innerHTML = `
      ${pending.length ? `<div class="notice">${esc(t("pendingUsers", { n: pending.length, names: pending.map((u) => u.display_name || u.email).join(t("listSep")) }))}</div>` : ""}
      <div class="spread"><p class="muted small" style="margin:0">${t("usersHint")}</p>
        <input type="search" id="usearch" placeholder="${esc(t("searchUser"))}" style="max-width:240px"></div>
      <div class="card table-wrap" style="margin-top:10px"><table>
        <thead><tr><th>${t("user")}</th><th>${t("group")}</th></tr></thead>
        <tbody>${users.map((u) => `
          <tr data-u="${u.id}" data-search="${esc((u.display_name + " " + u.email).toLowerCase())}">
            <td><b>${esc(u.display_name || t("noName"))}</b>${u.id === me.id ? ` <span class="badge gray">${t("me")}</span>` : ""}
              <div class="muted small">${esc(u.email)}</div>
              <div class="muted small">${t("registeredAt", { d: fmtDateTime(u.created_at) })}${u.last_sign_in_at ? ` · ${t("lastSignIn", { d: fmtDateTime(u.last_sign_in_at) })}` : ` · ${t("neverSignedIn")}`}</div></td>
            <td><div class="checks">${groups.map((g) => {
              const locked = u.is_admin && g.id === adminGroupId; // 管理员自动在「管理」分组，不能取消
              return `<label class="inline"${locked ? ` title="${esc(t("adminLockedGroup"))}"` : ""}><input type="checkbox" value="${g.id}"
                ${u.group_ids.includes(g.id) || locked ? "checked" : ""} ${locked ? "disabled" : ""}>${groupMark(g)}${esc(gName(g.name))}${locked ? " 🔒" : ""}</label>`;
            }).join("")}
            </div></td>
          </tr>`).join("")}
        </tbody></table></div>
      ${saveBarHtml()}`;
    const rowIds = (tr) => $$("input[type=checkbox][value]", tr).filter((c) => c.checked).map((c) => c.value);
    // 起点就是画出来的勾选（管理员锁定的「管理」也算在内）
    const original = Object.fromEntries($$("tr[data-u]", box).map((tr) => [tr.dataset.u, rowIds(tr).sort().join(",")]));
    const changed =() => $$("tr[data-u]", box).filter((tr) => rowIds(tr).sort().join(",") !== original[tr.dataset.u]);
    $("#usearch").oninput = (ev) => {
      const s = ev.target.value.trim().toLowerCase();
      $$("tbody tr", box).forEach((tr) => tr.classList.toggle("hidden", !!s && !tr.dataset.search.includes(s)));
    };
    box.onchange = (ev) => {
      if (!ev.target.closest("tr[data-u]")) return;
      const dirty = changed();
      $$("tr[data-u]", box).forEach((tr) => tr.classList.toggle("changed", dirty.includes(tr)));
      paintSaveBar(box, dirty.length);
    };
    box.onclick = async (ev) => {
      const btn = ev.target.closest("[data-save-all]");
      if (!btn) return;
      const rows = changed();
      if (!rows.length) return;
      const changes = rows.map((tr) => ({ user_id: tr.dataset.u, group_ids: rowIds(tr) }));
      busy(btn, true);
      try {
        await q(sb.rpc("admin_save_user_groups", { changes }));
        unsaved = 0;
        toast(t("savedChanges", { n: changes.length }));
        if (changes.some((c) => c.user_id === me.id)) { me = null; return route(); }
        adminUsers(box);
      } catch (e) { fail(e); busy(btn, false); }
    };
  }

  async function adminGroups(box) {
    const [groups, users] = await Promise.all([
      q(sb.from("groups").select("*").order("sort_order").order("name")),
      q(sb.rpc("admin_list_users")),
    ]);
    const counts = {};
    for (const u of users) for (const g of u.group_ids) counts[g] = (counts[g] || 0) + 1;
    const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
    let newSeq = 0;
    const flag = (name, on, label, title) =>
      `<label class="inline" title="${esc(title)}"><input type="checkbox" name="${name}" ${on ? "checked" : ""}>${label}</label>`;
    const rowHtml = (g) => `
      <tr data-g="${g ? g.id : `new-${++newSeq}`}">
        <td><input type="text" name="name" maxlength="40" value="${esc(g?.name || "")}" placeholder="${esc(t("groupNamePh"))}">
          ${g && gName(g.name) !== g.name ? `<div class="muted small">${esc(gName(g.name))}</div>` : ""}
          <span class="badge red del-badge">${t("willDelete")}</span></td>
        <td><input type="text" name="description" maxlength="200" value="${esc(g?.description || "")}" placeholder="${esc(t("descriptionPh"))}">
          ${g && gDesc(g.name, g.description) !== g.description ? `<div class="muted small">${esc(gDesc(g.name, g.description))}</div>` : ""}</td>
        <td><div class="checks" style="flex-direction:column">
          ${flag("can_manage_plans", g?.can_manage_plans, t("flagManage"), t("flagManageTip"))}
          ${flag("can_edit_assigned", g?.can_edit_assigned, t("flagLeader"), t("flagLeaderTip"))}
          ${flag("can_comment", g ? g.can_comment : true, t("flagComment"), t("flagCommentTip"))}
          ${flag("is_default", g?.is_default, t("flagDefault"), t("flagDefaultTip"))}
        </div></td>
        <td><div class="look">
          <div class="row" style="gap:8px">
            <input type="color" name="color" value="${isHex(g?.color) ? g.color : "#0ea5e9"}" data-set="${isHex(g?.color) ? "1" : ""}"
              class="${isHex(g?.color) ? "" : "unset"}" aria-label="${esc(t("themeColor"))}">
            <button type="button" class="linkbtn small" data-nocolor>${t("noColor")}</button>
          </div>
          <div class="swatches">${PRESET_COLORS.map((c) => `<button type="button" class="swatch" data-swatch="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div>
          <div class="row logo-row" style="gap:8px">
            <img class="logo-prev ${g?.logo_path ? "" : "hidden"}" src="${esc(logoUrl(g?.logo_path))}" alt="${esc(t("groupLogo"))}">
            <label class="btn sm">${t("uploadLogo")}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden data-logo-file></label>
            <button type="button" class="linkbtn danger small ${g?.logo_path ? "" : "hidden"}" data-nologo>${t("removeLogo")}</button>
          </div>
          <div class="preset-logos" role="group" aria-label="${esc(t("presetLogos"))}">${PRESET_LOGOS.map((n) => `
            <button type="button" class="preset-logo${g?.logo_path === "preset:" + n ? " on" : ""}" data-preset="${n}"
              title="${esc(t("logo_" + n))}" aria-label="${esc(t("logo_" + n))}"><img src="img/group-logos/${n}.svg" alt=""></button>`).join("")}
          </div>
        </div></td>
        <td><input type="number" name="sort_order" value="${g?.sort_order ?? 50}" style="width:70px"></td>
        <td>${g ? counts[g.id] || 0 : ""}</td>
        <td><button class="btn sm danger" type="button" data-del>${g ? t("delete") : t("remove")}</button></td>
      </tr>`;
    const LOGO_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
    const uploaded = new Set(); // 这次打开页面后上传的 logo，没用上的保存后删掉
    const rowLogo = (tr) => (tr.dataset.logo === undefined ? byId[tr.dataset.g]?.logo_path || null : tr.dataset.logo || null);
    const setLogo = (tr, path) => {
      tr.dataset.logo = path || "";
      const img = $(".logo-prev", tr);
      img.classList.toggle("hidden", !path);
      if (path) img.src = logoUrl(path); else img.removeAttribute("src");
      $("[data-nologo]", tr).classList.toggle("hidden", !path);
      $$("[data-preset]", tr).forEach((b) => b.classList.toggle("on", path === "preset:" + b.dataset.preset));
    };
    const setColor = (tr, color) => {
      const input = $("[name=color]", tr);
      if (color) input.value = color;
      input.dataset.set = color ? "1" : "";
      input.classList.toggle("unset", !color);
    };
    box.innerHTML = `
      <p class="muted small">${t("groupsHint")}</p>
      <div class="card table-wrap"><table>
        <thead><tr><th>${t("name")}</th><th>${t("description")}</th><th>${t("permissions")}</th><th>${t("look")}</th><th>${t("order")}</th><th>${t("members")}</th><th></th></tr></thead>
        <tbody id="gbody">${groups.map(rowHtml).join("")}</tbody>
      </table>
      <button class="btn" type="button" data-add style="margin-top:10px">＋ ${t("addGroupRow")}</button></div>
      ${saveBarHtml()}`;

    const read = (tr) => {
      const v = (n) => $(`[name=${n}]`, tr);
      return {
        name: v("name").value.trim(),
        description: v("description").value.trim(),
        can_manage_plans: v("can_manage_plans").checked,
        can_edit_assigned: v("can_edit_assigned").checked,
        can_comment: v("can_comment").checked,
        is_default: v("is_default").checked,
        sort_order: Number(v("sort_order").value) || 0,
        color: v("color").dataset.set ? v("color").value.toLowerCase() : null,
        logo_path: rowLogo(tr),
      };
    };
    const isDirty = (tr) => {
      const g = byId[tr.dataset.g];
      if (!g) return !!read(tr).name;                // 新的一行：填了名字才算
      if (tr.classList.contains("to-delete")) return true;
      const v = read(tr);
      const was = { ...g, description: g.description.trim(), color: g.color ? g.color.toLowerCase() : null, logo_path: g.logo_path || null };
      return Object.keys(v).some((k) => v[k] !== was[k]);
    };
    // 选了 logo 文件：马上上传到 Storage，点「保存全部」时才真正换上
    const onLogoFile = async (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      const tr = ev.target.closest("tr");
      ev.target.value = "";
      const ext = LOGO_TYPES[file.type];
      if (!ext) return toast(t("logoType"), true);
      if (file.size > 1024 * 1024) return toast(t("logoTooBig"), true);
      const label = ev.target.closest("label");
      label.classList.add("busy-label");
      try {
        const path = `${(crypto.randomUUID ? crypto.randomUUID() : String(Date.now()))}.${ext}`;
        await q(sb.storage.from(LOGO_BUCKET).upload(path, file, { contentType: file.type, upsert: false }));
        uploaded.add(path);
        setLogo(tr, path);
        refresh();
      } catch (e) { fail(e); } finally { label.classList.remove("busy-label"); }
    };
    const refresh = () => {
      const rows = $$("#gbody tr", box);
      rows.forEach((tr) => tr.classList.toggle("changed", isDirty(tr) && !tr.classList.contains("to-delete")));
      paintSaveBar(box, rows.filter(isDirty).length);
    };
    box.oninput = (ev) => {
      if (ev.target.name === "color") setColor(ev.target.closest("tr"), ev.target.value); // 用取色器选了颜色
      refresh();
    };
    box.onchange = (ev) => (ev.target.matches("[data-logo-file]") ? onLogoFile(ev) : box.oninput(ev));
    box.onclick = async (ev) => {
      if (ev.target.closest("[data-add]")) {
        $("#gbody", box).insertAdjacentHTML("beforeend", rowHtml(null));
        $("#gbody tr:last-child [name=name]", box).focus();
        return;
      }
      const sw = ev.target.closest("[data-swatch]");
      if (sw) { setColor(sw.closest("tr"), sw.dataset.swatch); return refresh(); }
      if (ev.target.closest("[data-nocolor]")) { setColor(ev.target.closest("tr"), null); return refresh(); }
      if (ev.target.closest("[data-nologo]")) { setLogo(ev.target.closest("tr"), null); return refresh(); }
      const preset = ev.target.closest("[data-preset]");
      if (preset) { setLogo(preset.closest("tr"), "preset:" + preset.dataset.preset); return refresh(); }
      const del = ev.target.closest("[data-del]");
      if (del) {
        const tr = del.closest("tr");
        if (!byId[tr.dataset.g]) tr.remove();             // 还没保存的新行，直接拿掉
        else {
          const on = tr.classList.toggle("to-delete");     // 已有的分组：标记删除，保存时才删
          del.textContent = on ? t("undoDelete") : t("delete");
          $$("input, button:not([data-del])", tr).forEach((i) => (i.disabled = on));
        }
        return refresh();
      }
      const btn = ev.target.closest("[data-save-all]");
      if (!btn) return;
      const rows = $$("#gbody tr", box).filter(isDirty);
      if (!rows.length) return;
      const kept = $$("#gbody tr", box).filter((tr) => !tr.classList.contains("to-delete") && (byId[tr.dataset.g] || read(tr).name));
      if (kept.some((tr) => !read(tr).name)) return toast(t("groupNameRequired"), true);
      const names = kept.map((tr) => read(tr).name);
      if (new Set(names).size !== names.length) return toast(t("groupExists"), true);
      const deleting = rows.filter((tr) => tr.classList.contains("to-delete")).map((tr) => byId[tr.dataset.g]);
      if (deleting.length && !confirm(t("confirmDeleteGroups", {
        names: deleting.map((g) => `${gName(g.name)} (${counts[g.id] || 0})`).join(t("listSep")),
      }))) return;
      const newManage = rows.filter((tr) => !tr.classList.contains("to-delete") && read(tr).can_manage_plans && !byId[tr.dataset.g]?.can_manage_plans);
      for (const tr of newManage) if (!confirm(t("confirmManageFlag", { name: read(tr).name }))) return;
      const changes = rows.map((tr) => {
        const g = byId[tr.dataset.g];
        if (g && tr.classList.contains("to-delete")) return { id: g.id, delete: true };
        return g ? { id: g.id, ...read(tr) } : read(tr);
      });
      busy(btn, true);
      try {
        await q(sb.rpc("admin_save_groups", { changes }));
        unsaved = 0;
        toast(t("savedChanges", { n: changes.length }));
        // 删掉不再用的 logo 文件（换掉的、移除的、被删分组的、上传了却没用上的）
        const inUse = new Set($$("#gbody tr", box).filter((tr) => !tr.classList.contains("to-delete")).map(rowLogo).filter(Boolean));
        const unused = [...new Set([...groups.map((g) => g.logo_path), ...uploaded])].filter((p) => p && !isPresetLogo(p) && !inUse.has(p)); // 自带图标不是上传的文件，不删
        if (unused.length) sb.storage.from(LOGO_BUCKET).remove(unused).catch(() => {});
        me = null; // 自己的权限可能变了
        await loadMe();
        renderNav("admin");
        adminGroups(box);
      } catch (e) {
        busy(btn, false);
        if (/duplicate key|unique/i.test(e.message || "")) toast(t("groupExists"), true);
        else fail(e);
      }
    };
  }

  // ───────── 我的账号 ─────────
  function viewMe() {
    main.onclick = null;
    main.onchange = null;
    const p = me.perms;
    main.innerHTML = `
      <h1>${t("myAccount")}</h1>
      <div class="card">
        <div class="muted small">${t("email")}</div><div>${esc(session.user.email)}</div>
        <div class="muted small" style="margin-top:8px">${t("group")}</div>
        <div>${p.is_admin ? `<span class="badge red">${t("admin")}</span>` : ""}${p.groups.map((g) => groupBadge(g.name, g.color, "", g.logo_path)).join("") || "—"}</div>
        <div class="muted small" style="margin-top:8px">${t("whatICanDo")}</div>
        <ul class="small" style="margin:.3rem 0 0">
          <li>${t("canView")}</li>
          <li>${p.can_comment ? t("canComment") : t("cannotCommentShort")}</li>
          ${p.is_leader ? `<li>${t("canLead")}</li>` : ""}
          ${p.can_manage_plans ? `<li>${t("canManage")}</li>` : ""}
          ${p.is_admin ? `<li>${t("canAdmin")}</li>` : ""}
        </ul>
      </div>
      <div class="card">
        <div class="spread">
          <h2 style="margin-top:0">${t("profile")}</h2>
          <a class="small" href="#/user/${me.id}">${t("viewMyProfile")}</a>
        </div>
        <form id="fprofile">
          <label for="dname">${t("displayName")}</label>
          <input id="dname" type="text" maxlength="60" required value="${esc(me.display_name)}">
          <label for="bio">${t("bio")}</label>
          <textarea id="bio" maxlength="500" rows="4" placeholder="${esc(t("bioPh"))}">${esc(me.bio || "")}</textarea>
          <div class="muted small" id="bio-count" style="text-align:right"></div>
          <div class="row" style="justify-content:space-between;margin-top:10px">
            <label for="interest-input" style="margin:0">${t("interests")}</label>
            <span class="muted small" id="interest-status" role="status" aria-live="polite"></span>
          </div>
          <div class="chips" id="chips" style="margin-top:4px"></div>
          <div class="row" style="margin-top:8px">
            <input id="interest-input" type="text" maxlength="200" placeholder="${esc(t("interestsPh"))}" style="flex:1;min-width:160px">
            <button class="btn" type="button" id="add-interest">＋ ${t("addInterest")}</button>
          </div>
          <div class="muted small" style="margin-top:4px">${t("interestsHint")}</div>
          <button class="btn primary" type="submit" style="margin-top:14px">${t("saveProfile")}</button>
        </form>
      </div>
      <div class="card">
        <h2 style="margin-top:0">${t("changePassword")}</h2>
        <form id="fpw">
          <div class="grid2">
            <div><label for="pw">${t("newPassword")}</label><input id="pw" type="password" minlength="6" required autocomplete="new-password"></div>
            <div><label for="pw2">${t("againShort")}</label><input id="pw2" type="password" minlength="6" required autocomplete="new-password"></div>
          </div>
          <button class="btn primary" type="submit" style="margin-top:12px">${t("changePassword")}</button>
        </form>
      </div>`;
    // 喜好：一个个气泡，× 删除；输入框按回车或点「添加」加一个。每次加或删都马上自动保存。
    let interests = Array.isArray(me.interests) ? [...me.interests] : [];
    let savedInterests = [...interests];
    let saveChain = Promise.resolve();   // 一次存完再存下一次，快速连点也不会乱序
    const status = (text, cls = "") => {
      const el = $("#interest-status");
      if (!el) return;
      el.textContent = text;
      el.className = `small ${cls || "muted"}`;
    };
    const autoSave = () => {
      const want = [...interests];
      status(t("autoSaving"));
      saveChain = saveChain.then(async () => {
        try {
          await q(sb.from("profiles").update({ interests: want }).eq("id", me.id));
          savedInterests = want;
          me.interests = want;
          if (JSON.stringify(interests) === JSON.stringify(want)) status(t("autoSaved"), "ok-text");
        } catch (e) {
          console.error(e);
          // 没存进去：气泡恢复成数据库里的样子，并显示原因
          interests = [...savedInterests];
          if ($("#chips")) paintChips();
          status(t("autoSaveFailed", { msg: errText(e) }), "error-text");
          toast(t("autoSaveFailed", { msg: errText(e) }), true);
        }
      });
    };
    const paintChips = () => {
      $("#chips").innerHTML = interests.length
        ? interests.map((x, i) => interestChip(x, i, `<button type="button" class="chip-x" data-rm="${i}" aria-label="${esc(t("removeInterest", { x }))}">×</button>`)).join("")
        : `<span class="muted small">${t("noInterestsYet")}</span>`;
    };
    const addInterest = () => {
      const input = $("#interest-input");
      // 可以一次输入好几个，用逗号、顿号分开
      const parts = input.value.split(/[,，、;；\n]/).map((x) => x.trim()).filter(Boolean);
      for (const x of parts) {
        if ([...x].length > 20) { toast(t("interestTooLong"), true); continue; }
        if (interests.some((y) => y.toLowerCase() === x.toLowerCase())) continue;
        if (interests.length >= 20) { toast(t("interestsMax"), true); break; }
        interests.push(x);
      }
      input.value = "";
      paintChips();
      input.focus();
      if (JSON.stringify(interests) !== JSON.stringify(savedInterests)) autoSave();
    };
    const paintCount = () => ($("#bio-count").textContent = `${[...$("#bio").value].length} / 500`);
    paintChips();
    paintCount();
    $("#bio").oninput = paintCount;
    $("#add-interest").onclick = addInterest;
    $("#interest-input").onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addInterest(); }
    };
    $("#chips").onclick = (e) => {
      const b = e.target.closest("[data-rm]");
      if (b) { interests.splice(Number(b.dataset.rm), 1); paintChips(); autoSave(); }
    };
    // 下面的按钮只存名称和简介（喜好已经自动保存了）
    $("#fprofile").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#interest-input").value.trim()) addInterest(); // 输入框里还有没加进去的，也加上（会自动保存）
      const row = { display_name: $("#dname").value.trim(), bio: $("#bio").value.trim() };
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      try {
        await q(sb.from("profiles").update(row).eq("id", me.id));
        Object.assign(me, row);
        renderNav("me");
        toast(t("saved"));
      } catch (e) { fail(e); } finally { busy(btn, false); }
    };
    $("#fpw").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast(t("pwMismatch"), true);
      const { error } = await sb.auth.updateUser({ password: $("#pw").value });
      if (error) return fail(error);
      ev.target.reset();
      toast(t("pwChanged"));
    };
  }

  // ───────── 个人资料页（登录的人都能看） ─────────
  async function viewUser(id) {
    main.innerHTML = `${loaderHtml()}`;
    const u = await q(sb.from("profiles").select("*").eq("id", id).maybeSingle());
    if (!u) return (main.innerHTML = `<div class="notice error">${t("userNotFound")}</div>`);
    const name = u.display_name || t("noName");
    const interests = Array.isArray(u.interests) ? u.interests : [];
    const mine = u.id === me.id;
    main.innerHTML = `
      <p><button type="button" class="linkbtn" id="back">${t("back")}</button></p>
      <div class="card profile-card">
        <div class="profile-head">
          <div class="avatar" style="background:${interestColor(name).bg};color:${interestColor(name).fg}" aria-hidden="true">${esc([...name][0] || "?")}</div>
          <div>
            <h1 style="margin:0">${esc(name)}</h1>
            ${u.is_admin ? `<span class="badge red">${t("admin")}</span>` : ""}
            ${mine ? me.perms.groups.map((g) => groupBadge(g.name, g.color, "", g.logo_path)).join("") : ""}
          </div>
          ${mine ? `<a class="btn sm" href="#/me" style="margin-left:auto">✏️ ${t("editProfile")}</a>` : ""}
        </div>
        <h2>${t("bio")}</h2>
        ${u.bio ? `<p class="pre" style="margin:0">${esc(u.bio)}</p>` : `<p class="muted" style="margin:0">${t("noBio")}</p>`}
        <h2>${t("interests")}</h2>
        <div class="chips">${interests.length ? interests.map((x, i) => interestChip(x, i)).join("") : `<span class="muted">${t("noInterests")}</span>`}</div>
      </div>`;
    $("#back").onclick = () => (history.length > 1 ? history.back() : go("#/"));
  }
})();
