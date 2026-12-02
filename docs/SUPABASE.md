# 旅游计划网站：Supabase + GitHub Pages 设置步骤

网站本身是 `site/` 文件夹里的静态网页，免费放在 **GitHub Pages**；账号和数据放在免费的 **Supabase** 数据库里。
做法和 HappyVillageBoardGame 一样：网页里只放 Supabase 的网址和公开的 publishable key，
谁能看、谁能改全部由 [`supabase/schema.sql`](../supabase/schema.sql) 里的数据库规则（RLS）决定。

## 1. 建 Supabase 项目
1. 在 https://supabase.com 注册（免费版即可），点 **New project**，起个名字（例如 `jj-tour`），设一个数据库密码并保存好。
2. **Region**：点 **Need a specific region?**，选离大家最近的（例如 Southeast Asia / Singapore），以后不能改。
3. **Security**：
   - **Enable Data API**：打开（网站要用）。
   - **Automatically expose new tables**：关闭（`schema.sql` 自己会开放需要的表）。
   - **Enable automatic RLS**：打开（以后加的表也默认受保护）。
4. 等一分钟项目启动。

## 2. 建表和规则
1. 项目里打开 **SQL Editor → New query**。
2. 把 [`supabase/schema.sql`](../supabase/schema.sql) 整段粘贴进去，点 **Run**，看到 "Success. No rows returned" 就好。

这会建好：账号资料、分组、用户分组、旅游计划、可见范围、领队、行程段、留言这几张表，以及全部权限规则。
还会建好初始分组：**管理、领队、导游、用户、家属、访客、待审核**（新注册的人默认进「待审核」，什么都看不到，等管理员分配）。

以后更新了 `schema.sql`，再整段运行一次即可，已有数据会保留。

## 3. 账号设置（Authentication）
1. **Authentication → Sign In / Providers → Email**：
   - **Allow new users to sign up**：打开（大家要能自己注册）。
   - **Confirm email**：二选一：
     - **关闭（最简单，推荐）**：注册后直接登录。新账号在「待审核」分组，管理员没分配之前什么都看不到，所以不怕陌生人注册。
     - **打开**：注册后要点确认邮件。注意 Supabase 自带的邮件服务只发给项目团队成员，而且每小时只能发几封；
       要给所有人发确认邮件，需要在 **Authentication → Emails → SMTP Settings** 设置自己的邮件服务（例如 Resend、SendGrid）。
   - 「忘记密码」也是发邮件，同样需要自己的 SMTP 才能发给所有人。没设置的话，管理员可以在 **Authentication → Users** 里帮人重设密码。
2. **Authentication → URL Configuration**：
   - **Site URL**：填网站地址，例如 `https://jianjunruan.github.io/JJTourismPlanner/`
   - **Redirect URLs**：加上 `https://jianjunruan.github.io/JJTourismPlanner/**`（确认邮件、重设密码的链接会跳回这里）。

## 4. 连接网站
1. **Project Settings → API Keys**（或 **Data API**）复制 **Project URL** 和 **publishable key**（`sb_publishable_…`，或旧版的 **anon public** key）。
   **不要**用 secret / `service_role` key，那个绝对不能放到网页上。
2. 填进 [`site/js/config.js`](../site/js/config.js)：
   ```js
   supabaseUrl: "https://abcdefghijklmnop.supabase.co",
   supabaseAnonKey: "sb_publishable_...",
   ```
3. 提交并推送。

## 5. 发布到 GitHub Pages
有两种方式，都可以：
- **从分支发布（Deploy from a branch，master / root）**：根目录的 `index.html` 会自动跳转到网站，
  实际地址是 `https://<你的用户名>.github.io/JJTourismPlanner/site/`。
- **GitHub Actions（推荐，网址更短）**：

1. GitHub 仓库 → **Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**。
2. 推送到 `master`（或 `main`）后，[`.github/workflows/pages.yml`](../.github/workflows/pages.yml) 会自动把 `site/` 发布出去，
   一两分钟后网站就在 `https://<你的用户名>.github.io/JJTourismPlanner/`。也可以在 **Actions** 页面手动运行。
3. **注意**：免费账号的 GitHub Pages 只支持**公开**仓库；私有仓库需要 GitHub Pro。仓库公开没有安全问题：
   代码里没有密码，publishable key 本来就是公开的，计划数据都在 Supabase 里，没登录、没权限的人读不到。

## 6. 设置第一个管理员
1. 打开网站，点 **注册**，用你自己的邮箱注册。
2. 在 Supabase **SQL Editor** 运行（换成你的邮箱）：
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. 刷新网站，右上角会出现 **管理后台**。

管理员只能在 Supabase 后台添加或取消，网站上没有这个选项。
设成管理员时会**自动加入「管理」分组**（并离开「待审核」），在管理后台里这个勾选是锁定的（🔒），不能取消。
取消管理员时不会自动离开「管理」分组，需要的话在管理后台取消勾选。

- **添加**：同上，运行 `update … set is_admin = true …`（换成对方的邮箱）。也可以在 **Table Editor → profiles** 里把那个人的 `is_admin` 改成 `true`。
- **取消**：把 `true` 改成 `false`：
  ```sql
  update public.profiles set is_admin = false
  where id = (select id from auth.users where email = 'someone@example.com');
  ```

## 版本号
每次改网站都会把版本号提升一步（1.2.0 → 1.2.1 … 1.2.9 → 1.3.0），显示在每页底部。
运行 `node scripts/bump-version.mjs` 会同时更新 `site/js/config.js` 和页面里的 `?v=` 链接，让手机加载新文件；
PR 里改了网站却没提升版本号时，「Version bumped」检查会失败。

## 7. 防止项目被暂停
Supabase 免费项目大约一周没有活动就会暂停。[`.github/workflows/keep-supabase-awake.yml`](../.github/workflows/keep-supabase-awake.yml)
每 3 天自动调用一次数据库里的 `ping()`（不读任何数据）。它从 `site/js/config.js` 读取网址和 key，还没填的时候会自动跳过。

---

## 使用说明

### 角色和权限
| 谁 | 能做什么 |
|---|---|
| **管理员**（只能在 Supabase 后台设置，自动属于「管理」分组） | 一切；在 **管理后台** 设置分组（新建、改名、改权限、删除）、改动每个人的分组 |
| **管理** 类分组 | 创建旅游计划、修改所有计划和行程段、设置每个计划的 **可见范围 / 领队** |
| **领队** 类分组 | 被指定为某个计划的领队后，可以修改、添加、删除这个计划里的行程段 |
| **用户**、**家属** 等 | 查看分享给自己的计划，在行程段里留言提意见 |
| **访客** | 只能查看，不能留言 |
| **待审核** | 新注册默认分组，什么都看不到 |

分组的权限由四个开关组合：**管理计划**、**可当领队**、**可以留言**、**新注册默认**。
可以自己加分组，比如「司机」「摄影」「财务」「VIP 客户」，按需要勾选开关。一个人可以同时在多个分组里，权限叠加。

### 个人资料：简介和喜好
- 右上角点自己的名字进入 **我的账号 → 个人资料**：改显示名称、写一段 **简介**（500 字以内），添加 **喜好**。
- 喜好在输入框里输入后按回车或点「添加」，也可以一次输入几个，用逗号分开；点气泡上的 × 删除。**加了或删了都会马上自动保存**（右上角显示「✓ 已自动保存」）。最多 20 个，每个不超过 20 个字。
- 显示名称和简介改完点「保存名称和简介」。
- 喜好显示成彩色气泡。点留言的作者名字或计划里的领队，可以看到对方的资料页（简介和喜好）；登录的人都能看，只有本人能改。

### 分组的颜色和 logo
在 **管理后台 → 分组** 的「颜色 / Logo」一栏：
- **主题颜色**：点色块或用取色器选，「不设颜色」清除。分组标签（计划列表、可见范围、我的账号）都用这个颜色，一眼分得清。
- **logo**：可以直接点一个 **自带图标**（指南针、小旗、扩音器、背包、家、门票、沙漏、相机、巴士、椰子树、山、美食、飞机），
  也可以点「上传 logo」（PNG / JPG / WebP / SVG，1 MB 以内），「移除 logo」去掉。图片存在 Supabase Storage 的 `group-logos` 里。
- **logo 显示在页面里出现分组的地方**：计划列表上方、个人资料、用户管理里的分组标签，以及勾选分组时名字前面。
  网站左上角和浏览器标签页始终是飞机 logo，不会换。
- **组里的人登录后**，网站的按钮、链接、分隔线会换成这个分组的颜色；没设的就用默认的天蓝色。
  一个人在几个分组里时，用排序最靠前、设了颜色的那个分组。
- 改完和其他分组设置一样，点「保存全部」才生效。

### 谁能看到一个计划
在计划页面点 **👥 可见范围 / 领队**：
- **按分组**：每个分组选「允许查看」「禁止查看」或「不设置」。
- **按用户**：每个人可以单独选「允许查看」「禁止查看」或「跟随分组」，分组和单个用户可以同时用。
- **规则**：单个用户的设置优先于分组；同一层里禁止优先于允许；没有任何「允许」的人看不到。
  管理员、管理类分组、本计划的领队永远能看到。
- 表格最右边的 **结果** 一栏会即时显示每个人最后能不能看到。
- 例子：「用户」分组允许 + 张三单独禁止 → 除了张三，所有「用户」都能看到。
  「家属」分组禁止 + 李四单独允许 → 家属里只有李四能看到。

### 领队
在同一个页面勾选 **领队** 一栏。领队要同时在有「可当领队」开关的分组里（例如「领队」「导游」）才能修改行程，
否则只能查看（表格里会显示 ⚠️）。

### 选日期
计划的出发 / 返回日期和行程段的日期都用和欢乐小镇桌游一样的日历：点日期按钮打开日历，点标题可以按月份 / 年份跳，下面有「今天」「一周后」等快捷按钮，「不设日期」清空。
返回日期不能早于出发日期；行程段只能选计划日期范围里的日子（有「第 1 天」快捷按钮）。在手机上日历从下面弹出。
有日期时按钮旁边有 **×**，一点就清空。日期定了又有变时，点「清空日期（改回未定）」一次清空出发和返回日期；原来的日期会自动放进「可选时间段」，不会丢。

### 可选时间段和新加坡假期
- 日期还没定时，在「修改旅游计划」里的 **可选时间段** 加几个方案（开始、结束日期 + 备注），最多 10 个。
  每个方案下面会显示共几天、需请假几天（周一到周五、不是公共假期的日子）、包含哪些新加坡公共假期和学校假期。
  定下来后点「设为正式日期」，再保存。计划页面会列出所有方案，和正式日期一样的标「已定」。
- 日历里新加坡公共假期是红字加小红点，学校假期是浅黄底；每个月的假期列在日历下面。行程每天的标题也会标出假期。
- 假期数据在 [`site/js/sg-holidays.js`](../site/js/sg-holidays.js)，现在有 2026、2027 年。
  每年 MOM（6 月左右）和 MOE（7 月左右）公布下一年的假期后，照格式加进去就行（可以叫我帮你加）。

### 行程段和留言
- 行程段按日期分天显示（「第 1 天」从计划的出发日期算起），同一天按开始时间排序；没有日期的放在最后「日期未定」。
- 地点会自动生成地图链接：修改行程段时可以选 **谷歌地图** 或 **高德地图**（中国大陆的地址用高德更准；在手机上会打开高德 App），旁边的「预览」可以先确认找对了地方。
  计划页面上点地点用选的地图打开，旁边还有一个小链接可以换另一个地图。新行程段默认用你上次选的地图。
- 修改行程段时可以 **上传 1–3 张图片**（管理和本计划领队）。手机照片会先自动缩小（最长边 1600px）再上传。
  图片存在不公开的 Storage 桶 `segment-photos` 里，只有看得到这个计划的人能看；点缩略图看大图。删除行程段或计划时图片也会一起删。
- 每个行程段下面可以留言，自己的留言可以编辑、删除；管理和本计划的领队可以删除任何留言。
- 在留言框里按 **Ctrl/⌘ + Enter** 直接发送。

### 浅色 / 深色主题
- 右上角 **EN / 中文** 左边的月亮 / 太阳按钮切换浅色和深色主题。
- 默认是浅色（不管手机或电脑是不是深色模式），每个浏览器记住自己的选择。
- 分组的主题颜色在深色主题下会自动调亮，保证看得清。

### 网站语言（中文 / English）
- 右上角的 **EN / 中文** 按钮切换界面语言，每个浏览器会记住自己的选择，默认中文。
- 分享链接时可以指定语言：在网址后面加 `?lang=en` 或 `?lang=zh`，例如 `https://jianjunruan.github.io/JJTourismPlanner/site/?lang=en`。
- 界面文字都在 [`site/js/i18n.js`](../site/js/i18n.js) 里，中文和英文各一份，改翻译或加新文字都在这里。
- 默认的几个分组（管理、领队、导游、用户、家属、访客、待审核）在英文界面下会显示英文名（Managers、Leaders、Guides、Members、Family、Guests、Pending）。
  自己新建的分组、计划名称、行程内容和留言是用户输入的内容，按原样显示，不会自动翻译。

### 直接在 Supabase 里查看 / 导出
**Table Editor** 里可以看到所有表（`plans`、`segments`、`comments` 等），可以导出 CSV 备份。
