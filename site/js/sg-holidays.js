// 新加坡假期（只作参考，在日历和可选时间段里标出来）。
// 每年 MOM 公布下一年的公共假期（通常 6 月），MOE 公布下一年的学校假期（通常 7 月），照着加进下面两个列表即可。
//   公共假期：https://www.mom.gov.sg/employment-practices/public-holidays
//   学校假期：https://www.moe.gov.sg/calendar
// inLieu: true 表示假期碰上星期日，顺延到星期一的补假。
// tentative: true 表示 MOM 写着「Subject to confirmation」（日期还要等确认），网页上会显示「待确认」。
window.SG_HOLIDAYS = {
  updated: "2026-12-02",
  public: [
    // 2026（MOM 2025-06-16 公布）
    { date: "2026-01-01", zh: "元旦", en: "New Year's Day" },
    { date: "2026-02-17", zh: "农历新年", en: "Chinese New Year" },
    { date: "2026-02-18", zh: "农历新年", en: "Chinese New Year" },
    { date: "2026-03-21", zh: "开斋节", en: "Hari Raya Puasa" },
    { date: "2026-04-03", zh: "耶稣受难日", en: "Good Friday" },
    { date: "2026-05-01", zh: "劳动节", en: "Labour Day" },
    { date: "2026-05-27", zh: "哈芝节", en: "Hari Raya Haji", tentative: true },
    { date: "2026-05-31", zh: "卫塞节", en: "Vesak Day" },
    { date: "2026-06-01", zh: "卫塞节补假", en: "Vesak Day (in lieu)", inLieu: true },
    { date: "2026-08-09", zh: "国庆日", en: "National Day" },
    { date: "2026-08-10", zh: "国庆日补假", en: "National Day (in lieu)", inLieu: true },
    { date: "2026-11-08", zh: "屠妖节", en: "Deepavali" },
    { date: "2026-11-09", zh: "屠妖节补假", en: "Deepavali (in lieu)", inLieu: true },
    { date: "2026-12-25", zh: "圣诞节", en: "Christmas Day" },
    // 2027（MOM 2026-06-18 公布）
    { date: "2027-01-01", zh: "元旦", en: "New Year's Day" },
    { date: "2027-02-06", zh: "农历新年", en: "Chinese New Year" },
    { date: "2027-02-07", zh: "农历新年", en: "Chinese New Year" },
    { date: "2027-02-08", zh: "农历新年补假", en: "Chinese New Year (in lieu)", inLieu: true },
    { date: "2027-03-10", zh: "开斋节", en: "Hari Raya Puasa" },
    { date: "2027-03-26", zh: "耶稣受难日", en: "Good Friday" },
    { date: "2027-05-01", zh: "劳动节", en: "Labour Day" },
    { date: "2027-05-17", zh: "哈芝节", en: "Hari Raya Haji" },
    { date: "2027-05-20", zh: "卫塞节", en: "Vesak Day" },
    { date: "2027-08-09", zh: "国庆日", en: "National Day" },
    { date: "2027-10-28", zh: "屠妖节", en: "Deepavali" },
    { date: "2027-12-25", zh: "圣诞节", en: "Christmas Day" },
  ],
  // MOE 中小学假期（初级学院 JC 的日期有些不同）
  school: [
    { start: "2026-01-01", end: "2026-01-01", zh: "学校年终假期", en: "School year-end holidays" },
    { start: "2026-03-14", end: "2026-03-22", zh: "学校三月假期", en: "March school holidays" },
    { start: "2026-05-30", end: "2026-06-28", zh: "学校六月假期", en: "June school holidays" },
    { start: "2026-09-05", end: "2026-09-13", zh: "学校九月假期", en: "September school holidays" },
    { start: "2026-11-21", end: "2027-01-03", zh: "学校年终假期", en: "School year-end holidays" },
    { start: "2027-03-13", end: "2027-03-21", zh: "学校三月假期", en: "March school holidays" },
    { start: "2027-05-29", end: "2027-06-27", zh: "学校六月假期", en: "June school holidays" },
    { start: "2027-09-04", end: "2027-09-12", zh: "学校九月假期", en: "September school holidays" },
    { start: "2027-11-20", end: "2027-12-31", zh: "学校年终假期", en: "School year-end holidays" },
  ],
};

// 查询用的小工具：JJHolidays.on("2027-02-06") → { ph: {…} 或 null, school: {…} 或 null }
window.JJHolidays = (() => {
  const data = window.SG_HOLIDAYS || { public: [], school: [] };
  const byDate = new Map(data.public.map((h) => [h.date, h]));
  const lang = () => (window.JJI18n && window.JJI18n.lang === "en" ? "en" : "zh");
  const name = (h) => (h ? (h[lang()] || h.zh) + (h.tentative ? (lang() === "en" ? " (to be confirmed)" : "（待确认）") : "") : "");
  // 不带「补假」的节日名（列出一段日期包含哪些节日时用）
  const baseName = (h) => name(h).replace(/补假$/, "").replace(/\s*\(in lieu\)$/, "");
  const on = (d) => ({ ph: byDate.get(d) || null, school: data.school.find((s) => d >= s.start && d <= s.end) || null });
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  function* days(a, b) {
    for (let dt = parse(a); ymd(dt) <= b; dt.setDate(dt.getDate() + 1)) yield ymd(dt);
  }
  // 一段日期的情况：几天、包含哪些公共假期 / 学校假期、要请几天假（周一到周五、不是公共假期的日子）
  function summary(a, b) {
    if (!a || !b || b < a) return null;
    let total = 0, leave = 0;
    const ph = [], school = [];
    for (const d of days(a, b)) {
      total++;
      const h = on(d), wd = parse(d).getDay();
      // 同一个节日（例如农历新年两天 + 补假）只算一次
      if (h.ph && !ph.some((x) => x.zh.replace(/补假$/, "") === h.ph.zh.replace(/补假$/, ""))) ph.push(h.ph);
      if (h.school && !school.includes(h.school)) school.push(h.school);
      if (wd >= 1 && wd <= 5 && !h.ph) leave++;
      if (total > 400) break;
    }
    return { total, leave, ph, school };
  }
  // 某个月里的假期（日历下面的说明用）
  function inMonth(y, m) {
    const prefix = `${y}-${pad(m + 1)}-`;
    const first = `${prefix}01`, last = ymd(new Date(y, m + 1, 0));
    return {
      ph: data.public.filter((h) => h.date.startsWith(prefix)),
      school: data.school.filter((s) => s.start <= last && s.end >= first),
    };
  }
  const covered = (d) => d >= "2026-01-01" && d <= "2027-12-31";
  return { on, name, baseName, summary, inMonth, covered, updated: data.updated };
})();
