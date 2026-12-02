// 网站设置。照着 docs/SUPABASE.md 建好 Supabase 项目后，把下面两个值填上，提交推送即可。
// supabaseAnonKey：填 "publishable" key（sb_publishable_…）或旧版的 "anon public" key。
// 绝对不要填 secret / service_role key。publishable key 本来就是公开的：
// 谁能看、谁能改由 supabase/schema.sql 里的数据库规则决定，没登录的人什么都读不到。
// 网站名和所有界面文字（中文 / English）在 js/i18n.js 里。
window.JJ_CONFIG = {
  version: "1.4.1",

  supabaseUrl: "https://yiqsamaaerfwtqepwcrq.supabase.co",
  supabaseAnonKey: "sb_publishable_CNdYZn1HHiOZ5QiAu03Kyg_MqMaeyY2",
};
