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
    [/Invalid login credentials/i, "邮箱或密码不对"],
    [/Email not confirmed/i, "邮箱还没有确认，请先点击确认邮件里的链接"],
    [/User already registered/i, "这个邮箱已经注册过了，请直接登录"],
    [/Password should be at least/i, "密码太短（至少 6 位）"],
    [/rate limit|too many/i, "操作太频繁，请稍后再试"],
    [/new password should be different/i, "新密码不能和旧密码一样"],
    [/row-level security|permission denied|42501/i, "没有权限做这个操作"],
    [/Failed to fetch|NetworkError/i, "连不上服务器，请检查网络"],
    [/JWT expired/i, "登录已过期，请重新登录"],
  ];
  function errText(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e || "未知错误");
    for (const [re, zh] of ERRORS) if (re.test(m)) return zh;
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

  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  function parseDate(d) {
    if (!d) return null;
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day);
  }
  function fmtDate(d, withWeek = true) {
    const dt = parseDate(d);
    if (!dt) return "";
    return `${dt.getFullYear()}年${dt.getMonth() + 1}月${dt.getDate()}日` + (withWeek ? ` ${WEEK[dt.getDay()]}` : "");
  }
  function fmtRange(a, b) {
    if (a && b) return a === b ? fmtDate(a) : `${fmtDate(a, false)} – ${fmtDate(b, false)}`;
    return a ? `${fmtDate(a, false)} 起` : b ? `至 ${fmtDate(b, false)}` : "日期未定";
  }
  const fmtTime = (t) => (t ? t.slice(0, 5) : "");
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
  const mapLink = (place) =>
    place ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}" target="_blank" rel="noopener">📍 ${esc(place)}</a>` : "";
  const siteUrl = () => location.origin + location.pathname;
  const go = (hash) => {
    if (location.hash === hash) route();
    else location.hash = hash;
  };
  function busy(btn, on) {
    if (!btn) return;
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = "请稍候…"; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }

  // ───────── 启动 ─────────
  $("#site-name").textContent = CFG.siteName || "JJ 旅游计划";
  document.title = CFG.siteName || document.title;
  if (CFG.version) $("#version").textContent = `${CFG.siteName || "JJ 旅游计划"} v${CFG.version}`;

  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
    main.innerHTML = `<div class="card narrow"><h1>还没有连接数据库</h1>
      <p>请按照 <code>docs/SUPABASE.md</code> 建好 Supabase 项目，然后把 Project URL 和 publishable key 填进
      <code>site/js/config.js</code>。</p></div>`;
    return;
  }
  if (!window.supabase || !window.supabase.createClient) {
    main.innerHTML = `<div class="card narrow notice error">Supabase 组件加载失败，请检查网络后刷新页面。</div>`;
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

  sb.auth.onAuthStateChange((event, s) => {
    const prevUser = session?.user?.id || null;
    session = s;
    if (event === "PASSWORD_RECOVERY") recoveryMode = true;
    if (event === "SIGNED_OUT") { me = null; meFor = null; }
    // 切回这个标签页时 supabase 也会发 SIGNED_IN，那时用户没变就不要刷新页面（免得打了一半的留言被清掉）。
    const userChanged = (s?.user?.id || null) !== prevUser;
    // 不能在这个回调里直接 await supabase（会卡住），所以放到下一轮再刷新页面。
    if (event === "PASSWORD_RECOVERY" || ((event === "SIGNED_IN" || event === "SIGNED_OUT") && userChanged)) {
      setTimeout(() => { if (started) route(); }, 0);
    }
  });

  let started = false;
  (async () => {
    const { data } = await sb.auth.getSession();
    session = data.session;
    if (cameFromEmail) history.replaceState(null, "", location.pathname + location.search + (recoveryMode ? "#/reset" : "#/"));
    if (linkError) toast(`链接无效或已过期：${linkError}`, true);
    else if (cameFromEmail && session && !recoveryMode) toast("邮箱已确认，欢迎！");
    started = true;
    window.addEventListener("hashchange", route);
    route();
  })();

  async function loadMe() {
    if (me && meFor === session.user.id) return me;
    const [profile, perms] = await Promise.all([
      q(sb.from("profiles").select("id, display_name, is_admin").eq("id", session.user.id).maybeSingle()),
      q(sb.rpc("my_permissions")),
    ]);
    me = { ...(profile || { id: session.user.id, display_name: "" }), perms };
    meFor = session.user.id;
    return me;
  }

  function renderNav(active) {
    if (!session || !me) {
      nav.innerHTML = `<a href="#/login" class="${active === "login" ? "active" : ""}">登录</a>
        <a href="#/register" class="${active === "register" ? "active" : ""}">注册</a>`;
      return;
    }
    const p = me.perms;
    nav.innerHTML = `
      <a href="#/" class="${active === "plans" ? "active" : ""}">旅游计划</a>
      ${p.is_admin ? `<a href="#/admin/users" class="${active === "admin" ? "active" : ""}">管理后台</a>` : ""}
      <a href="#/me" class="${active === "me" ? "active" : ""}">👤 ${esc(me.display_name || session.user.email)}</a>
      <button type="button" id="nav-out">退出</button>`;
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
    try {
      if (recoveryMode && session) {
        renderNav("me");
        return viewReset();
      }
      if (!session) {
        me = null;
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
      renderNav("plans");
      return viewPlans();
    } catch (e) {
      console.error(e);
      if (/JWT|session/i.test(e.message || "")) {
        await sb.auth.signOut();
        return;
      }
      main.innerHTML = `<div class="notice error">出错了：${esc(errText(e))}</div>
        <button class="btn" onclick="location.reload()">刷新</button>`;
    }
  }

  // ───────── 登录 / 注册 / 忘记密码 ─────────
  function viewLogin() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>登录</h1>
        <p class="muted small">登录后才能看到分享给你的旅游计划。</p>
        <form id="f">
          <label for="email">邮箱</label>
          <input id="email" type="email" autocomplete="email" required>
          <label for="pw">密码</label>
          <input id="pw" type="password" autocomplete="current-password" required>
          <button class="btn primary block" type="submit">登录</button>
        </form>
        <p class="small row" style="justify-content:space-between;margin-top:14px">
          <a href="#/register">还没有账号？注册</a><a href="#/forgot">忘记密码</a>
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
        <h1>注册账号</h1>
        <p class="muted small">注册后需要管理员把你加入分组，才能看到旅游计划。</p>
        <form id="f">
          <label for="name">名字（别人看到的称呼）</label>
          <input id="name" type="text" maxlength="60" required autocomplete="nickname">
          <label for="email">邮箱</label>
          <input id="email" type="email" required autocomplete="email">
          <label for="pw">密码（至少 6 位）</label>
          <input id="pw" type="password" minlength="6" required autocomplete="new-password">
          <label for="pw2">再输一次密码</label>
          <input id="pw2" type="password" minlength="6" required autocomplete="new-password">
          <button class="btn primary block" type="submit">注册</button>
        </form>
        <div id="msg"></div>
        <p class="small" style="margin-top:14px"><a href="#/login">已有账号？登录</a></p>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast("两次输入的密码不一样", true);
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
      $("#msg").innerHTML = `<div class="notice ok">已发送确认邮件到 <b>${esc($("#email").value)}</b>。
        请打开邮件里的链接完成注册（找不到的话看看垃圾邮件）。</div>`;
    };
  }

  function viewForgot() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>忘记密码</h1>
        <form id="f">
          <label for="email">注册时用的邮箱</label>
          <input id="email" type="email" required autocomplete="email">
          <button class="btn primary block" type="submit">发送重设密码邮件</button>
        </form>
        <div id="msg"></div>
        <p class="small" style="margin-top:14px"><a href="#/login">返回登录</a></p>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { error } = await sb.auth.resetPasswordForEmail($("#email").value.trim(), { redirectTo: siteUrl() });
      busy(btn, false);
      if (error) return fail(error);
      $("#f").classList.add("hidden");
      $("#msg").innerHTML = `<div class="notice ok">如果这个邮箱注册过，你会收到一封重设密码的邮件。</div>`;
    };
  }

  function viewReset() {
    main.innerHTML = `
      <div class="card narrow">
        <h1>设置新密码</h1>
        <form id="f">
          <label for="pw">新密码（至少 6 位）</label>
          <input id="pw" type="password" minlength="6" required autocomplete="new-password">
          <label for="pw2">再输一次</label>
          <input id="pw2" type="password" minlength="6" required autocomplete="new-password">
          <button class="btn primary block" type="submit">保存新密码</button>
        </form>
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast("两次输入的密码不一样", true);
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      const { error } = await sb.auth.updateUser({ password: $("#pw").value });
      busy(btn, false);
      if (error) return fail(error);
      recoveryMode = false;
      toast("密码已更新");
      go("#/");
    };
  }

  // ───────── 计划列表 ─────────
  async function viewPlans() {
    const p = me.perms;
    main.innerHTML = `<p class="muted">加载中…</p>`;
    const plans = await q(sb.from("plans").select("id, title, destination, start_date, end_date, description")
      .order("start_date", { ascending: true, nullsFirst: false }).order("created_at"));
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = plans.filter((x) => !x.end_date || x.end_date >= today);
    const past = plans.filter((x) => x.end_date && x.end_date < today);
    const noAccess = p.pending && plans.length === 0;
    const card = (x) => `
      <a class="card plan-card" href="#/plan/${x.id}">
        <h3>${esc(x.title)}</h3>
        <div class="muted small">${esc(fmtRange(x.start_date, x.end_date))}${x.destination ? " · " + esc(x.destination) : ""}</div>
        ${x.description ? `<p class="small" style="margin:.5rem 0 0">${esc(x.description.slice(0, 90))}${x.description.length > 90 ? "…" : ""}</p>` : ""}
      </a>`;
    main.innerHTML = `
      <div class="spread">
        <div>
          <h1>旅游计划</h1>
          <div>${p.is_admin ? `<span class="badge red">管理员</span>` : ""}${p.groups.map((g) => `<span class="badge">${esc(g)}</span>`).join("")}</div>
        </div>
        ${p.can_manage_plans ? `<a class="btn primary" href="#/new">＋ 新建旅游计划</a>` : ""}
      </div>
      ${noAccess ? `<div class="notice" style="margin-top:14px">你的账号已注册成功，正在等待管理员分配分组。分配之后这里就会出现分享给你的旅游计划。</div>` : ""}
      ${plans.length === 0 && !noAccess ? `<p class="muted" style="margin-top:14px">暂时没有可以查看的旅游计划。</p>` : ""}
      ${upcoming.length ? `<h2>进行中 / 即将出发</h2><div class="plan-list">${upcoming.map(card).join("")}</div>` : ""}
      ${past.length ? `<h2>已结束</h2><div class="plan-list">${past.map(card).join("")}</div>` : ""}`;
  }

  // ───────── 新建 / 修改计划 ─────────
  async function viewPlanForm(id) {
    if (!me.perms.can_manage_plans) return (main.innerHTML = `<div class="notice error">只有管理员或「管理」分组可以创建、修改旅游计划。</div>`);
    let plan = { title: "", destination: "", start_date: "", end_date: "", description: "" };
    if (id) {
      plan = await q(sb.from("plans").select("*").eq("id", id).maybeSingle());
      if (!plan) return (main.innerHTML = `<div class="notice error">找不到这个计划。</div>`);
    }
    main.innerHTML = `
      <p><a href="${id ? `#/plan/${id}` : "#/"}">← 返回</a></p>
      <div class="card">
        <h1>${id ? "修改旅游计划" : "新建旅游计划"}</h1>
        <form id="f">
          <label for="title">计划名称 *</label>
          <input id="title" type="text" maxlength="120" required value="${esc(plan.title)}" placeholder="例如：2027 春节日本关西 7 日游">
          <label for="dest">目的地</label>
          <input id="dest" type="text" maxlength="120" value="${esc(plan.destination)}" placeholder="例如：大阪 · 京都 · 奈良">
          <div class="grid2">
            <div><label for="sd">出发日期</label><input id="sd" type="date" value="${esc(plan.start_date || "")}"></div>
            <div><label for="ed">返回日期</label><input id="ed" type="date" value="${esc(plan.end_date || "")}"></div>
          </div>
          <label for="desc">简介 / 注意事项</label>
          <textarea id="desc" maxlength="5000" rows="5">${esc(plan.description)}</textarea>
          <div class="row" style="margin-top:14px">
            <button class="btn primary" type="submit">${id ? "保存" : "创建"}</button>
            ${id ? `<button class="btn danger" type="button" id="del">删除这个计划</button>` : ""}
          </div>
        </form>
        ${id ? "" : `<p class="muted small">创建之后，在计划页面点「可见范围 / 领队」选择哪些分组或用户能看到它。</p>`}
      </div>`;
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      const row = {
        title: $("#title").value.trim(),
        destination: $("#dest").value.trim(),
        start_date: $("#sd").value || null,
        end_date: $("#ed").value || null,
        description: $("#desc").value,
      };
      if (row.start_date && row.end_date && row.end_date < row.start_date) return toast("返回日期不能早于出发日期", true);
      const btn = $("button[type=submit]", ev.target);
      busy(btn, true);
      try {
        if (id) {
          await q(sb.from("plans").update(row).eq("id", id));
          toast("已保存");
          go(`#/plan/${id}`);
        } else {
          const created = await q(sb.from("plans").insert(row).select("id").single());
          toast("已创建，请设置可见范围");
          go(`#/plan/${created.id}/access`);
        }
      } catch (e) { fail(e); } finally { busy(btn, false); }
    };
    if (id) $("#del").onclick = async () => {
      if (!confirm(`确定删除「${plan.title}」？所有行程段和留言都会一起删除，无法恢复。`)) return;
      try {
        await q(sb.from("plans").delete().eq("id", id));
        toast("已删除");
        go("#/");
      } catch (e) { fail(e); }
    };
  }

  // ───────── 计划详情：行程段 + 留言 ─────────
  async function viewPlan(id) {
    main.innerHTML = `<p class="muted">加载中…</p>`;
    const [plan, perm] = await Promise.all([
      q(sb.from("plans").select("*").eq("id", id).maybeSingle()),
      q(sb.rpc("plan_permissions", { p: id })),
    ]);
    if (!plan) return (main.innerHTML = `<p><a href="#/">← 全部计划</a></p><div class="notice error">找不到这个计划，或者你没有权限查看。</div>`);
    const [segments, leaders] = await Promise.all([
      q(sb.from("segments").select("*").eq("plan_id", id)
        .order("day_date", { ascending: true, nullsFirst: false }).order("start_time", { ascending: true, nullsFirst: true })
        .order("sort_order").order("created_at")),
      q(sb.from("plan_leaders").select("user_id, profile:profiles(display_name)").eq("plan_id", id)),
    ]);
    const segIds = segments.map((s) => s.id);
    const comments = segIds.length
      ? await q(sb.from("comments").select("id, segment_id, user_id, body, created_at, updated_at, author:profiles(display_name)")
          .in("segment_id", segIds).order("created_at"))
      : [];
    const bySeg = {};
    for (const c of comments) (bySeg[c.segment_id] ||= []).push(c);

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
        <div class="comment-head"><b>${esc(c.author?.display_name || "（已删除的用户）")}</b>
          <span>${fmtDateTime(c.created_at)}${c.updated_at && c.updated_at !== c.created_at && new Date(c.updated_at) - new Date(c.created_at) > 1000 ? "（已编辑）" : ""}</span>
          ${c.user_id === me.id ? `<button class="linkbtn small" data-act="cedit">编辑</button>` : ""}
          ${c.user_id === me.id || perm.can_edit ? `<button class="linkbtn danger small" data-act="cdel">删除</button>` : ""}
        </div>
        <div class="pre cbody">${esc(c.body)}</div>
      </div>`;

    const segHtml = (s) => {
      const cs = bySeg[s.id] || [];
      const time = s.start_time ? `${fmtTime(s.start_time)}${s.end_time ? "–" + fmtTime(s.end_time) : ""}` : "";
      return `
      <div class="card seg" id="seg-${s.id}" data-sid="${s.id}">
        <div class="spread">
          <div>
            <h3>${time ? `<span class="seg-time">${esc(time)}</span>` : ""}${esc(s.title)}</h3>
            ${s.location ? `<div class="small">${mapLink(s.location)}</div>` : ""}
          </div>
          ${perm.can_edit ? `<div class="seg-actions"><button class="btn sm" data-act="sedit">修改</button>
            <button class="btn sm danger" data-act="sdel">删除</button></div>` : ""}
        </div>
        ${s.details ? `<div class="pre" style="margin-top:8px">${esc(s.details)}</div>` : ""}
        <div class="comments">
          <div class="muted small">💬 留言 / 意见（${cs.length}）</div>
          ${cs.map(commentHtml).join("")}
          ${perm.can_comment ? `<form class="comment-form" data-act="cadd">
              <textarea maxlength="2000" placeholder="对这段行程有什么意见或问题？" required></textarea>
              <button class="btn sm primary" type="submit">发送</button></form>`
            : `<div class="muted small" style="margin-top:6px">你所在的分组不能留言。</div>`}
        </div>
      </div>`;
    };

    const dayHead = (key) => {
      if (!key) return `<div class="day-head"><h2>日期未定</h2></div>`;
      const n = dayIndex(plan.start_date, key);
      return `<div class="day-head"><h2>${n && n > 0 ? `第 ${n} 天` : esc(fmtDate(key, false))}</h2>
        <span class="muted">${esc(fmtDate(key))}</span></div>`;
    };

    main.innerHTML = `
      <p><a href="#/">← 全部计划</a></p>
      <div class="card">
        <div class="spread">
          <div>
            <h1>${esc(plan.title)}</h1>
            <div class="muted">${esc(fmtRange(plan.start_date, plan.end_date))}${plan.destination ? " · " + esc(plan.destination) : ""}</div>
            ${leaders.length ? `<div class="small" style="margin-top:6px">领队：${leaders.map((l) => `<span class="badge">${esc(l.profile?.display_name || "?")}</span>`).join("")}</div>` : ""}
          </div>
          ${perm.can_manage ? `<div class="row">
            <a class="btn sm" href="#/plan/${id}/edit">✏️ 修改计划</a>
            <a class="btn sm" href="#/plan/${id}/access">👥 可见范围 / 领队</a></div>` : ""}
        </div>
        ${plan.description ? `<div class="pre" style="margin-top:10px">${esc(plan.description)}</div>` : ""}
      </div>
      ${perm.can_edit ? `<div class="row"><button class="btn primary" id="add-seg">＋ 添加行程段</button></div><div id="seg-form-top"></div>` : ""}
      ${segments.length === 0 ? `<p class="muted">还没有行程段。${perm.can_edit ? "点上面的「添加行程段」开始安排。" : ""}</p>` : ""}
      ${days.map((d) => `<section class="day">${dayHead(d.key)}${d.items.map(segHtml).join("")}</section>`).join("")}`;

    const reload = () => viewPlan(id);

    // 行程段表单（新建或修改）
    const segForm = (s, mount) => {
      const lastDay = segments.length ? segments.filter((x) => x.day_date).map((x) => x.day_date).sort().pop() : null;
      const v = s || { day_date: lastDay || plan.start_date || "", start_time: "", end_time: "", title: "", location: "", details: "", sort_order: 0 };
      const box = document.createElement("div");
      box.className = "card";
      box.innerHTML = `
        <h3>${s ? "修改行程段" : "添加行程段"}</h3>
        <form>
          <div class="grid3">
            <div><label>日期</label><input name="day_date" type="date" value="${esc(v.day_date || "")}"></div>
            <div><label>开始时间</label><input name="start_time" type="time" value="${esc(fmtTime(v.start_time))}"></div>
            <div><label>结束时间</label><input name="end_time" type="time" value="${esc(fmtTime(v.end_time))}"></div>
          </div>
          <label>标题 *</label>
          <input name="title" type="text" maxlength="120" required value="${esc(v.title)}" placeholder="例如：参观清水寺">
          <label>地点</label>
          <input name="location" type="text" maxlength="200" value="${esc(v.location)}" placeholder="地址或地名，会自动生成地图链接">
          <label>详细安排 / 备注</label>
          <textarea name="details" maxlength="5000" rows="4">${esc(v.details)}</textarea>
          <div class="row" style="margin-top:12px">
            <button class="btn primary" type="submit">保存</button>
            <button class="btn" type="button" data-cancel>取消</button>
          </div>
        </form>`;
      mount.replaceChildren(box);
      box.scrollIntoView({ behavior: "smooth", block: "center" });
      $("input[name=title]", box).focus();
      $("[data-cancel]", box).onclick = () => (s ? reload() : box.remove());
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
        const btn = $("button[type=submit]", box);
        busy(btn, true);
        try {
          if (s) await q(sb.from("segments").update(row).eq("id", s.id));
          else await q(sb.from("segments").insert({ ...row, plan_id: id }));
          toast("已保存");
          reload();
        } catch (e) { fail(e); busy(btn, false); }
      };
    };

    if (perm.can_edit) $("#add-seg").onclick = () => segForm(null, $("#seg-form-top"));

    main.onclick = async (ev) => {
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
          if (!confirm(`删除行程段「${seg.title}」？它下面的留言也会一起删除。`)) return;
          await q(sb.from("segments").delete().eq("id", seg.id));
          toast("已删除");
          reload();
        } else if (act === "cdel") {
          const cid = btn.closest("[data-cid]").dataset.cid;
          if (!confirm("删除这条留言？")) return;
          await q(sb.from("comments").delete().eq("id", cid));
          reload();
        } else if (act === "cedit") {
          const cEl = btn.closest("[data-cid]");
          const c = comments.find((x) => x.id === cEl.dataset.cid);
          const body = $(".cbody", cEl);
          body.innerHTML = `<form class="comment-form"><textarea maxlength="2000" required>${esc(c.body)}</textarea>
            <button class="btn sm primary" type="submit">保存</button><button class="btn sm" type="button">取消</button></form>`;
          $("button[type=button]", body).onclick = reload;
          $("form", body).onsubmit = async (e2) => {
            e2.preventDefault();
            try {
              await q(sb.from("comments").update({ body: $("textarea", body).value.trim() }).eq("id", c.id));
              reload();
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
          await reload();
          document.getElementById(`seg-${sid}`)?.scrollIntoView({ block: "center" });
        } catch (e) { fail(e); busy(btn, false); }
      };
    });
  }

  // ───────── 计划可见范围 + 领队 ─────────
  async function viewAccess(id) {
    if (!me.perms.can_manage_plans) return (main.innerHTML = `<div class="notice error">只有管理员或「管理」分组可以设置可见范围。</div>`);
    main.innerHTML = `<p class="muted">加载中…</p>`;
    const [plan, groups, users, access, leaders] = await Promise.all([
      q(sb.from("plans").select("id, title").eq("id", id).maybeSingle()),
      q(sb.from("groups").select("*").order("sort_order").order("name")),
      q(sb.rpc("admin_list_users")),
      q(sb.from("plan_access").select("*").eq("plan_id", id)),
      q(sb.from("plan_leaders").select("user_id").eq("plan_id", id)),
    ]);
    if (!plan) return (main.innerHTML = `<div class="notice error">找不到这个计划。</div>`);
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
      if (isManager(u)) return ["能看（管理）", "ok"];
      if (leaderSet.has(u.id)) return ["能看（领队）", "ok"];
      if (uState[u.id]) return uState[u.id] === "allow" ? ["能看（单独允许）", "ok"] : ["看不到（单独禁止）", "no"];
      if (u.group_ids.some((g) => gState[g] === "deny")) return ["看不到（分组禁止）", "no"];
      if (u.group_ids.some((g) => gState[g] === "allow")) return ["能看（分组允许）", "ok"];
      return ["看不到", "no"];
    }
    const groupNames = (u) => u.group_ids.map((g) => gById[g]?.name).filter(Boolean).join("、") || "—";

    main.innerHTML = `
      <p><a href="#/plan/${id}">← 返回计划</a></p>
      <h1>可见范围 / 领队</h1>
      <p class="muted">「${esc(plan.title)}」</p>
      <div class="notice small">
        规则：<b>单个用户的设置优先于分组设置</b>；同一层里<b>禁止优先于允许</b>。
        管理员、「管理」类分组、本计划的领队永远能看到。没有任何「允许」的人看不到。
      </div>
      <div class="card">
        <h2 style="margin-top:0">按分组</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>分组</th><th>权限</th><th>人数</th><th>设置</th></tr></thead>
          <tbody>${groups.map((g) => `
            <tr><td><b>${esc(g.name)}</b><div class="muted small">${esc(g.description)}</div></td>
              <td class="small">${g.can_manage_plans ? "管理全部" : g.can_edit_assigned ? "可当领队" : g.can_comment ? "查看+留言" : "只能查看"}</td>
              <td>${users.filter((u) => u.group_ids.includes(g.id)).length}</td>
              <td><select data-g="${g.id}" ${g.can_manage_plans ? "disabled title='管理类分组永远能看到'" : ""}>
                <option value="">不设置</option>
                <option value="allow" ${gState[g.id] === "allow" ? "selected" : ""}>✅ 允许查看</option>
                <option value="deny" ${gState[g.id] === "deny" ? "selected" : ""}>⛔ 禁止查看</option>
              </select></td></tr>`).join("")}
          </tbody></table></div>
      </div>
      <div class="card">
        <div class="spread"><h2 style="margin-top:0">按用户 & 领队</h2>
          <input type="search" id="usearch" placeholder="搜索名字或邮箱" style="max-width:240px"></div>
        <p class="muted small">「领队」可以修改本计划的行程，但需要这个人同时在有「可当领队」权限的分组里（例如「领队」）。</p>
        <div class="table-wrap"><table>
          <thead><tr><th>用户</th><th>分组</th><th>单独设置</th><th>领队</th><th>结果</th></tr></thead>
          <tbody id="utbody">${users.map((u) => `
            <tr data-u="${u.id}" data-search="${esc((u.display_name + " " + u.email).toLowerCase())}">
              <td><b>${esc(u.display_name || "（未填名字）")}</b><div class="muted small">${esc(u.email)}</div></td>
              <td class="small">${u.is_admin ? `<span class="badge red">管理员</span>` : ""}${esc(groupNames(u))}</td>
              <td><select data-uset="${u.id}">
                <option value="">跟随分组</option>
                <option value="allow" ${uState[u.id] === "allow" ? "selected" : ""}>✅ 允许查看</option>
                <option value="deny" ${uState[u.id] === "deny" ? "selected" : ""}>⛔ 禁止查看</option>
              </select></td>
              <td><label class="inline"><input type="checkbox" data-lead="${u.id}" ${leaderSet.has(u.id) ? "checked" : ""}>
                ${leaderCapable(u) || isManager(u) ? "" : `<span class="muted small" title="不在领队类分组，只能查看">⚠️</span>`}</label></td>
              <td class="small" data-res="${u.id}"></td>
            </tr>`).join("")}
          </tbody></table></div>
      </div>
      <div class="row"><button class="btn primary" id="save">保存设置</button><a class="btn" href="#/plan/${id}">取消</a></div>`;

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
        toast("已保存");
        go(`#/plan/${id}`);
      } catch (e) { fail(e); busy(ev.target, false); }
    };
  }

  // ───────── 管理后台 ─────────
  async function viewAdmin(tab) {
    if (!me.perms.is_admin) return (main.innerHTML = `<div class="notice error">只有管理员可以进入管理后台。</div>`);
    main.innerHTML = `
      <h1>管理后台</h1>
      <div class="tabs">
        <a href="#/admin/users" class="${tab === "users" ? "active" : ""}">用户</a>
        <a href="#/admin/groups" class="${tab === "groups" ? "active" : ""}">分组</a>
      </div>
      <div id="tab"><p class="muted">加载中…</p></div>`;
    main.onclick = null;
    main.onchange = null;
    if (tab === "groups") return adminGroups($("#tab"));
    return adminUsers($("#tab"));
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
      ${pending.length ? `<div class="notice">有 ${pending.length} 个账号还在默认分组里（等待分配）：${pending.map((u) => esc(u.display_name || u.email)).join("、")}</div>` : ""}
      <div class="spread"><p class="muted small" style="margin:0">勾选每个人所在的分组，然后点这一行的「保存」。一个人可以同时在多个分组里，权限叠加。</p>
        <input type="search" id="usearch" placeholder="搜索名字或邮箱" style="max-width:240px"></div>
      <div class="card table-wrap" style="margin-top:10px"><table>
        <thead><tr><th>用户</th><th>分组</th><th></th></tr></thead>
        <tbody>${users.map((u) => `
          <tr data-u="${u.id}" data-search="${esc((u.display_name + " " + u.email).toLowerCase())}">
            <td><b>${esc(u.display_name || "（未填名字）")}</b>${u.id === me.id ? ` <span class="badge gray">我</span>` : ""}
              <div class="muted small">${esc(u.email)}</div>
              <div class="muted small">注册 ${fmtDateTime(u.created_at)}${u.last_sign_in_at ? ` · 最近登录 ${fmtDateTime(u.last_sign_in_at)}` : " · 未登录过（可能还没确认邮箱）"}</div></td>
            <td><div class="checks">${groups.map((g) => {
              const locked = u.is_admin && g.id === adminGroupId; // 管理员自动在「管理」分组，不能取消
              return `<label class="inline"${locked ? ` title="管理员自动属于这个分组"` : ""}><input type="checkbox" value="${g.id}"
                ${u.group_ids.includes(g.id) || locked ? "checked" : ""} ${locked ? "disabled" : ""}>${esc(g.name)}${locked ? " 🔒" : ""}</label>`;
            }).join("")}
            </div></td>
            <td><button class="btn sm primary" data-save disabled>保存</button></td>
          </tr>`).join("")}
        </tbody></table></div>`;
    $("#usearch").oninput = (ev) => {
      const s = ev.target.value.trim().toLowerCase();
      $$("tbody tr", box).forEach((tr) => tr.classList.toggle("hidden", !!s && !tr.dataset.search.includes(s)));
    };
    box.onchange = (ev) => {
      const tr = ev.target.closest("tr[data-u]");
      if (!tr) return;
      tr.classList.add("changed");
      $("[data-save]", tr).disabled = false;
    };
    box.onclick = async (ev) => {
      const btn = ev.target.closest("[data-save]");
      if (!btn) return;
      const tr = btn.closest("tr");
      const u = users.find((x) => x.id === tr.dataset.u);
      const ids = $$("input[type=checkbox][value]", tr).filter((c) => c.checked).map((c) => c.value);
      busy(btn, true);
      try {
        await q(sb.rpc("admin_set_user_groups", { target: u.id, new_group_ids: ids }));
        u.group_ids = ids;
        tr.classList.remove("changed");
        busy(btn, false);
        btn.disabled = true;
        toast(`已保存 ${u.display_name || u.email}`);
        if (u.id === me.id) { me = null; route(); }
      } catch (e) { fail(e); busy(btn, false); }
    };
  }

  async function adminGroups(box) {
    const groups = await q(sb.from("groups").select("*").order("sort_order").order("name"));
    const counts = {};
    const users = await q(sb.rpc("admin_list_users"));
    for (const u of users) for (const g of u.group_ids) counts[g] = (counts[g] || 0) + 1;
    const flag = (name, on, label, title) =>
      `<label class="inline" title="${esc(title)}"><input type="checkbox" name="${name}" ${on ? "checked" : ""}>${label}</label>`;
    const rowHtml = (g) => `
      <tr data-g="${g ? g.id : "new"}">
        <td><input type="text" name="name" maxlength="40" value="${esc(g?.name || "")}" placeholder="分组名称" required></td>
        <td><input type="text" name="description" maxlength="200" value="${esc(g?.description || "")}" placeholder="说明"></td>
        <td><div class="checks" style="flex-direction:column">
          ${flag("can_manage_plans", g?.can_manage_plans, "管理计划", "创建计划、修改所有计划和行程、设置可见范围")}
          ${flag("can_edit_assigned", g?.can_edit_assigned, "可当领队", "被指定为某个计划的领队时可以修改该计划的行程")}
          ${flag("can_comment", g ? g.can_comment : true, "可以留言", "在看得到的行程段里留言")}
          ${flag("is_default", g?.is_default, "新注册默认", "新注册的账号自动加入这个分组")}
        </div></td>
        <td><input type="number" name="sort_order" value="${g?.sort_order ?? 50}" style="width:70px"></td>
        <td>${g ? counts[g.id] || 0 : ""}</td>
        <td><div class="row"><button class="btn sm primary" data-save>${g ? "保存" : "添加"}</button>
          ${g ? `<button class="btn sm danger" data-del>删除</button>` : ""}</div></td>
      </tr>`;
    box.innerHTML = `
      <p class="muted small">分组的权限可以组合。推荐：<b>管理</b>（管理计划）、<b>领队</b>（可当领队）、<b>导游</b>（可当领队）、
        <b>用户</b>（可以留言）、<b>家属</b>（可以留言）、<b>访客</b>（只能看）、<b>待审核</b>（新注册默认，什么都看不到）。
        能看到哪个计划，在每个计划的「可见范围」里设置。</p>
      <div class="card table-wrap"><table>
        <thead><tr><th>名称</th><th>说明</th><th>权限</th><th>排序</th><th>人数</th><th></th></tr></thead>
        <tbody>${groups.map(rowHtml).join("")}${rowHtml(null)}</tbody>
      </table></div>`;
    box.onchange = (ev) => ev.target.closest("tr")?.classList.add("changed");
    box.onclick = async (ev) => {
      const btn = ev.target.closest("[data-save],[data-del]");
      if (!btn) return;
      const tr = btn.closest("tr");
      const gid = tr.dataset.g;
      try {
        if (btn.hasAttribute("data-del")) {
          const g = groups.find((x) => x.id === gid);
          if (!confirm(`删除分组「${g.name}」？组里的 ${counts[gid] || 0} 个人会离开这个分组，各计划里对这个分组的设置也会删除。`)) return;
          await q(sb.from("groups").delete().eq("id", gid));
          toast("已删除");
          return adminGroups(box);
        }
        const v = (n) => $(`[name=${n}]`, tr);
        const row = {
          name: v("name").value.trim(),
          description: v("description").value.trim(),
          can_manage_plans: v("can_manage_plans").checked,
          can_edit_assigned: v("can_edit_assigned").checked,
          can_comment: v("can_comment").checked,
          is_default: v("is_default").checked,
          sort_order: Number(v("sort_order").value) || 0,
        };
        if (!row.name) return toast("请填写分组名称", true);
        if (row.can_manage_plans && !confirm(`「${row.name}」勾选了「管理计划」：组里的人能看到、修改所有计划。确定吗？`)) return;
        busy(btn, true);
        if (gid === "new") await q(sb.from("groups").insert(row));
        else await q(sb.from("groups").update(row).eq("id", gid));
        toast("已保存");
        me = null; // 自己的权限可能变了
        await loadMe();
        renderNav("admin");
        adminGroups(box);
      } catch (e) {
        busy(btn, false);
        if (/duplicate key|unique/i.test(e.message || "")) toast("已经有同名的分组了", true);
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
      <h1>我的账号</h1>
      <div class="card">
        <div class="muted small">邮箱</div><div>${esc(session.user.email)}</div>
        <div class="muted small" style="margin-top:8px">分组</div>
        <div>${p.is_admin ? `<span class="badge red">管理员</span>` : ""}${p.groups.map((g) => `<span class="badge">${esc(g)}</span>`).join("") || "—"}</div>
        <div class="muted small" style="margin-top:8px">我能做的</div>
        <ul class="small" style="margin:.3rem 0 0">
          <li>查看分享给我的旅游计划</li>
          ${p.can_comment ? "<li>在行程段里留言、提意见</li>" : "<li>（不能留言）</li>"}
          ${p.is_leader ? "<li>修改、添加我担任领队的计划里的行程</li>" : ""}
          ${p.can_manage_plans ? "<li>创建旅游计划、修改所有计划、设置可见范围和领队</li>" : ""}
          ${p.is_admin ? "<li>设置分组、改动用户分组</li>" : ""}
        </ul>
      </div>
      <div class="card">
        <h2 style="margin-top:0">显示名称</h2>
        <form id="fname" class="row">
          <input id="dname" type="text" maxlength="60" required value="${esc(me.display_name)}" style="flex:1;min-width:180px">
          <button class="btn primary" type="submit">保存</button>
        </form>
      </div>
      <div class="card">
        <h2 style="margin-top:0">修改密码</h2>
        <form id="fpw">
          <div class="grid2">
            <div><label for="pw">新密码</label><input id="pw" type="password" minlength="6" required autocomplete="new-password"></div>
            <div><label for="pw2">再输一次</label><input id="pw2" type="password" minlength="6" required autocomplete="new-password"></div>
          </div>
          <button class="btn primary" type="submit" style="margin-top:12px">修改密码</button>
        </form>
      </div>`;
    $("#fname").onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        await q(sb.from("profiles").update({ display_name: $("#dname").value.trim() }).eq("id", me.id));
        me.display_name = $("#dname").value.trim();
        renderNav("me");
        toast("已保存");
      } catch (e) { fail(e); }
    };
    $("#fpw").onsubmit = async (ev) => {
      ev.preventDefault();
      if ($("#pw").value !== $("#pw2").value) return toast("两次输入的密码不一样", true);
      const { error } = await sb.auth.updateUser({ password: $("#pw").value });
      if (error) return fail(error);
      ev.target.reset();
      toast("密码已修改");
    };
  }
})();
