-- JJ 旅游计划：在 Supabase → SQL Editor 里整段粘贴运行。
-- 可以重复运行（已存在的表和数据会保留，函数和规则会更新）。
--
-- 谁能做什么（全部由下面的数据库规则 RLS 保证，网页上的 publishable key 公开也没关系）：
--   * 没登录：什么都看不到。
--   * 管理员（profiles.is_admin）：一切，包括设置分组、改动用户的分组。
--     管理员只能在 Supabase 后台设置（profiles.is_admin），网站上不能指定。
--   * 「管理」类分组（can_manage_plans）：创建/修改/删除所有旅游计划和行程，设置每个计划谁能看到、谁是领队。
--   * 「领队」类分组（can_edit_assigned）：修改、添加被指定为领队的计划里的行程段。
--   * 其他分组：只能查看被分享给自己（或自己所在分组）的计划；分组勾选了 can_comment 才能留言。
--
-- 计划可见范围（plan_access）：
--   * 可以按分组设置「允许」或「禁止」，也可以按单个用户设置「允许」或「禁止」，两者可以同时使用。
--   * 单个用户的设置优先于分组设置（例如：「用户」分组允许，但某个人禁止 → 这个人看不到）。
--   * 同一层级里「禁止」优先于「允许」（一个人所在的两个分组，一个允许一个禁止 → 看不到）。
--   * 管理员、「管理」类分组、该计划的领队永远能看到。

-- ───────────────────────────── 表 ─────────────────────────────

-- 每个账号一行，注册时自动创建（见最下面的触发器）。邮箱不放在这里，只有管理员/管理通过函数能看到。
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 个人资料：简介和喜好（喜好是一个个短标签，网页上显示成彩色气泡）。
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles drop constraint if exists profiles_bio_length;
alter table public.profiles add constraint profiles_bio_length check (char_length(bio) <= 500);
alter table public.profiles add column if not exists interests text[] not null default '{}';
create or replace function public.interests_ok(a text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(a) <= 20
     and coalesce((select bool_and(x is not null and char_length(btrim(x)) between 1 and 20) from unnest(a) x), true);
$$;
alter table public.profiles drop constraint if exists profiles_interests_ok;
alter table public.profiles add constraint profiles_interests_ok check (public.interests_ok(interests));

-- 账户分组。权限是几个开关，可以自己加新的分组（例如「导游」「司机」「家属」「访客」）。
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 200),
  can_manage_plans boolean not null default false,   -- 「管理」：创建计划、修改所有计划、设置可见范围
  can_edit_assigned boolean not null default false,  -- 「领队」：修改被指定为领队的计划里的行程
  can_comment boolean not null default true,         -- 能在看得到的行程段里留言
  is_default boolean not null default false,         -- 新注册的账号自动加入这个分组
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 用户属于哪些分组（一个人可以在多个分组里，权限取并集）。
create table if not exists public.user_groups (
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (user_id, group_id)
);
create index if not exists user_groups_group_idx on public.user_groups (group_id);

-- 分组的主题颜色和 logo（组里的人看到的网站颜色和左上角 logo；分组标签也用这个颜色）。
alter table public.groups add column if not exists color text;
alter table public.groups drop constraint if exists groups_color_hex;
alter table public.groups add constraint groups_color_hex check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
-- logo：上传的图片存在 Storage 的 group-logos 里，这里记文件名；
-- 也可以用网站自带的图标，记成「preset:图标名」（图片在 site/img/group-logos/图标名.svg）。
alter table public.groups add column if not exists logo_path text;
alter table public.groups drop constraint if exists groups_logo_path;
alter table public.groups add constraint groups_logo_path check (logo_path is null or logo_path ~ '^[A-Za-z0-9_-]{1,80}\.(png|jpg|webp|svg)$' or logo_path ~ '^preset:[a-z0-9-]{1,40}$');

-- 旅游计划。
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  destination text not null default '' check (char_length(destination) <= 120),
  description text not null default '' check (char_length(description) <= 5000),
  start_date date,
  end_date date,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plans_dates check (start_date is null or end_date is null or end_date >= start_date)
);
-- 出发地点（例如：新加坡），和目的地一起显示成「新加坡 → 台湾」
alter table public.plans add column if not exists origin text not null default '';
alter table public.plans drop constraint if exists plans_origin_length;
alter table public.plans add constraint plans_origin_length check (char_length(origin) <= 120);
-- 签证流程（计划页「签证」按钮里显示）
alter table public.plans add column if not exists visa_info text not null default '';
alter table public.plans drop constraint if exists plans_visa_info_length;
alter table public.plans add constraint plans_visa_info_length check (char_length(visa_info) <= 5000);
-- 入境卡网址（填了的话，计划页显示「入境卡」按钮）
alter table public.plans add column if not exists arrival_card_url text not null default '';
alter table public.plans drop constraint if exists plans_arrival_card_url_ok;
alter table public.plans add constraint plans_arrival_card_url_ok
  check (arrival_card_url = '' or (arrival_card_url ~ '^https?://[^\s<>"]+$' and char_length(arrival_card_url) <= 500));
-- 预算（仅供参考，只有管理的人能改）：总预算、币种、按每人还是全团算
alter table public.plans add column if not exists budget_total numeric(12,2);
alter table public.plans add column if not exists budget_currency text not null default 'SGD';
alter table public.plans add column if not exists budget_per_person boolean not null default true;
alter table public.plans drop constraint if exists plans_budget_ok;
alter table public.plans add constraint plans_budget_ok
  check ((budget_total is null or (budget_total >= 0 and budget_total < 10000000000)) and budget_currency ~ '^[A-Z]{3}$');

-- 还没决定日期时，可以列几个可选的时间段：[{"start":"2027-02-01","end":"2027-02-07","note":"农历新年"}, …]
alter table public.plans add column if not exists date_options jsonb not null default '[]'::jsonb;
create or replace function public.date_options_ok(o jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare e jsonb;
begin
  if jsonb_typeof(o) <> 'array' or jsonb_array_length(o) > 10 then return false; end if;
  for e in select * from jsonb_array_elements(o) loop
    if jsonb_typeof(e) <> 'object'
       or coalesce(e->>'start', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(e->>'end', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or (e->>'end')::date < (e->>'start')::date
       or char_length(coalesce(e->>'note', '')) > 60 then
      return false;
    end if;
  end loop;
  return true;
exception when others then
  return false;   -- 例如 2027-02-30 这种不存在的日期
end;
$$;
alter table public.plans drop constraint if exists plans_date_options_ok;
alter table public.plans add constraint plans_date_options_ok check (public.date_options_ok(date_options));

-- 计划的可见范围：每行是「某个分组」或「某个用户」的「允许 / 禁止」。
create table if not exists public.plan_access (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  effect text not null check (effect in ('allow', 'deny')),
  constraint plan_access_one_target check (num_nonnulls(group_id, user_id) = 1)
);
create unique index if not exists plan_access_group_uq on public.plan_access (plan_id, group_id) where group_id is not null;
create unique index if not exists plan_access_user_uq on public.plan_access (plan_id, user_id) where user_id is not null;

-- 计划的领队（需要同时在「领队」类分组里才能修改行程）。
create table if not exists public.plan_leaders (
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (plan_id, user_id)
);
create index if not exists plan_leaders_user_idx on public.plan_leaders (user_id);

-- 跟团成员：看得到计划的人可以自己加入 / 退出；管理员 / 管理可以手动加人、移除。
-- 被手动加进来的人就算原本看不到这个计划，也会看得到。
create table if not exists public.plan_members (
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  added_by uuid references public.profiles (id) on delete set null default auth.uid(),
  primary key (plan_id, user_id)
);
create index if not exists plan_members_user_idx on public.plan_members (user_id);

-- 行程段：某一天的一段安排。
create table if not exists public.segments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  day_date date,
  start_time time,
  end_time time,
  title text not null check (char_length(title) between 1 and 120),
  location text not null default '' check (char_length(location) <= 200),
  details text not null default '' check (char_length(details) <= 5000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid()
);
-- 地点用哪个地图打开：google（谷歌地图）或 amap（高德地图，中国大陆更准）
alter table public.segments add column if not exists map_provider text not null default 'google';
alter table public.segments drop constraint if exists segments_map_provider;
alter table public.segments add constraint segments_map_provider check (map_provider in ('google', 'amap'));
-- 行程段的图片（最多 3 张）：存 Storage 桶 segment-photos 里的路径「<计划 id>/<文件名>」
alter table public.segments add column if not exists photos text[] not null default '{}';
-- 计划背景图：存在 segment-photos 桶里「<计划 id>/bg-<文件名>」，在计划列表和计划页显示
alter table public.plans add column if not exists bg_path text not null default '';
-- 计划背景图网址（https 开头）；有网址时优先用网址
alter table public.plans add column if not exists bg_url text not null default '';
alter table public.plans drop constraint if exists plans_bg_url_ok;
alter table public.plans add constraint plans_bg_url_ok check (bg_url = '' or (bg_url ~ '^https://[^\s<>"]+$' and char_length(bg_url) <= 500));
-- 行程路线图：网址（https）或上传到 segment-photos 桶的「<计划 id>/route-…」
alter table public.plans add column if not exists route_map_url text not null default '';
alter table public.plans add column if not exists route_map_path text not null default '';
alter table public.plans drop constraint if exists plans_route_map_ok;
alter table public.plans add constraint plans_route_map_ok check (
  (route_map_url = '' or (route_map_url ~ '^https://[^\s<>"]+$' and char_length(route_map_url) <= 500))
  and (route_map_path = '' or (route_map_path ~ '^[0-9a-f-]{36}/route-[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$' and split_part(route_map_path, '/', 1) = id::text)));
alter table public.plans drop constraint if exists plans_bg_path_ok;
alter table public.plans add constraint plans_bg_path_ok check (
  bg_path = '' or (bg_path ~ '^[0-9a-f-]{36}/bg-[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$' and split_part(bg_path, '/', 1) = id::text));
-- 汇率：1 预算币种 = fx_rate 当地币种（例如 1 SGD = 23.5 TWD），计划页预算显示当地钱
alter table public.plans add column if not exists fx_rate numeric(14,6);
alter table public.plans add column if not exists fx_currency text not null default '';
alter table public.plans drop constraint if exists plans_fx_ok;
alter table public.plans add constraint plans_fx_ok check (
  (fx_rate is null or (fx_rate > 0 and fx_rate < 100000000)) and (fx_currency = '' or fx_currency ~ '^[A-Z]{3}$'));
-- 行程段的大概预算（和计划用同一个币种、同样按每人或全团算）
alter table public.segments add column if not exists budget numeric(12,2);
alter table public.segments drop constraint if exists segments_budget_ok;
alter table public.segments add constraint segments_budget_ok check (budget is null or (budget >= 0 and budget < 10000000000));
-- 行程段的封面图片（网上图片的网址，例如 Wikimedia Commons），以及署名和出处，方便注明作者和授权
alter table public.segments add column if not exists cover_url text not null default '';
alter table public.segments add column if not exists cover_credit text not null default '';
alter table public.segments add column if not exists cover_source text not null default '';
-- 集合时间和集合地点（时间表模式里显示，方便大家知道几点在哪里集合）
alter table public.segments add column if not exists meet_time time;
alter table public.segments add column if not exists meet_point text not null default '';
alter table public.segments drop constraint if exists segments_meet_point_length;
alter table public.segments add constraint segments_meet_point_length check (char_length(meet_point) <= 120);
-- 时间表备注（时间表模式里显示，例如「带护照」）
alter table public.segments add column if not exists tt_note text not null default '';
alter table public.segments drop constraint if exists segments_tt_note_length;
alter table public.segments add constraint segments_tt_note_length check (char_length(tt_note) <= 120);
-- 行程段图片网址（最多 5 张，https 开头），全部用封面的样子显示；第一张同时存进 cover_url
alter table public.segments add column if not exists image_urls text[] not null default '{}';
create or replace function public.image_urls_ok(a text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(a) <= 5
     and coalesce((select bool_and(x ~ '^https://[^\s<>"]+$' and char_length(x) <= 500) from unnest(a) x), true);
$$;
grant execute on function public.image_urls_ok(text[]) to authenticated;
alter table public.segments drop constraint if exists segments_image_urls_ok;
alter table public.segments add constraint segments_image_urls_ok check (public.image_urls_ok(image_urls));
-- 行程段坐标（行程图的地图上显示位置）
alter table public.segments add column if not exists lat double precision;
alter table public.segments add column if not exists lng double precision;
alter table public.segments drop constraint if exists segments_coord_ok;
alter table public.segments add constraint segments_coord_ok check (
  (lat is null and lng is null) or (lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180));
alter table public.segments drop constraint if exists segments_cover_ok;
alter table public.segments add constraint segments_cover_ok check (
  (cover_url = '' or (cover_url ~ '^https://[^\s<>"]+$' and char_length(cover_url) <= 500))
  and (cover_source = '' or (cover_source ~ '^https?://[^\s<>"]+$' and char_length(cover_source) <= 500))
  and char_length(cover_credit) <= 200);
create or replace function public.segment_photos_ok(a text[], plan uuid)
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(a) <= 3
     and coalesce((select bool_and(x ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$' and split_part(x, '/', 1) = plan::text)
                   from unnest(a) x), true);
$$;
alter table public.segments drop constraint if exists segments_photos_ok;
alter table public.segments add constraint segments_photos_ok check (public.segment_photos_ok(photos, plan_id));
create index if not exists segments_plan_idx on public.segments (plan_id, day_date, start_time, sort_order);

-- 行程段里的留言 / 意见。
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  segment_id uuid not null references public.segments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists comments_segment_idx on public.comments (segment_id, created_at);

-- ─────────────────────────── 权限判断函数 ───────────────────────────
-- security definer：可以读取网页访客读不到的表来做判断；search_path = '' 防止被替换。

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.my_group_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select ug.group_id from public.user_groups ug where ug.user_id = auth.uid();
$$;

create or replace function public.can_manage_plans()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.user_groups ug join public.groups g on g.id = ug.group_id
    where ug.user_id = auth.uid() and g.can_manage_plans);
$$;

create or replace function public.has_leader_role()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_groups ug join public.groups g on g.id = ug.group_id
    where ug.user_id = auth.uid() and g.can_edit_assigned);
$$;

create or replace function public.has_comment_role()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_manage_plans() or exists (
    select 1 from public.user_groups ug join public.groups g on g.id = ug.group_id
    where ug.user_id = auth.uid() and g.can_comment);
$$;

create or replace function public.is_plan_leader(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_leaders l where l.plan_id = p and l.user_id = auth.uid());
$$;

create or replace function public.can_view_plan(p uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  user_effect text;
begin
  if uid is null then return false; end if;
  if public.can_manage_plans() or public.is_plan_leader(p) then return true; end if;
  -- 跟团成员一定看得到
  if exists (select 1 from public.plan_members m where m.plan_id = p and m.user_id = uid) then return true; end if;
  -- 单个用户的设置优先
  select a.effect into user_effect from public.plan_access a where a.plan_id = p and a.user_id = uid;
  if user_effect is not null then return user_effect = 'allow'; end if;
  -- 然后看分组：有一个禁止就看不到
  if exists (select 1 from public.plan_access a
             where a.plan_id = p and a.effect = 'deny' and a.group_id in (select public.my_group_ids())) then
    return false;
  end if;
  return exists (select 1 from public.plan_access a
                 where a.plan_id = p and a.effect = 'allow' and a.group_id in (select public.my_group_ids()));
end;
$$;

create or replace function public.can_edit_plan(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_manage_plans() or (public.is_plan_leader(p) and public.has_leader_role());
$$;

create or replace function public.can_comment_plan(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_view_plan(p) and (public.has_comment_role() or public.can_edit_plan(p));
$$;

create or replace function public.plan_of_segment(s uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select plan_id from public.segments where id = s;
$$;

-- 网页用：我自己的权限
create or replace function public.my_permissions()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'is_admin', public.is_admin(),
    'can_manage_plans', public.can_manage_plans(),
    'is_leader', public.has_leader_role(),
    'can_comment', public.has_comment_role(),
    -- 还没被分配分组（只在默认分组里或不在任何分组里）
    'pending', not public.is_admin() and not exists (
      select 1 from public.user_groups ug join public.groups g on g.id = ug.group_id
      where ug.user_id = auth.uid() and not g.is_default),
    'groups', coalesce((select json_agg(json_build_object('name', g.name, 'color', g.color, 'logo_path', g.logo_path) order by g.sort_order, g.name)
                        from public.groups g where g.id in (select public.my_group_ids())), '[]'::json),
    -- 网站用哪个分组的颜色：排在最前面、设了颜色的那个分组（theme_logo 留着给旧网页用）
    'theme_color', (select g.color from public.groups g
                    where g.id in (select public.my_group_ids()) and g.color is not null
                    order by g.sort_order, g.name limit 1),
    'theme_logo', (select g.logo_path from public.groups g
                   where g.id in (select public.my_group_ids()) and g.logo_path is not null
                   order by g.sort_order, g.name limit 1));
$$;

-- 网页用：我对某个计划的权限
create or replace function public.plan_permissions(p uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'can_view', public.can_view_plan(p),
    'can_edit', public.can_view_plan(p) and public.can_edit_plan(p),
    'can_manage', public.can_manage_plans(),
    'can_comment', public.can_comment_plan(p));
$$;

-- ─────────────────────────── 管理用函数 ───────────────────────────

-- 用户列表（含邮箱）。管理员和「管理」类分组可用（设置可见范围、指定领队时要挑人）。
-- 先 drop：以前的版本返回的列不同时，create or replace 改不了返回类型。
drop function if exists public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, email text, display_name text, is_admin boolean, created_at timestamptz,
               last_sign_in_at timestamptz, group_ids uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_manage_plans() then raise exception '没有权限' using errcode = '42501'; end if;
  return query
    select p.id, u.email::text, p.display_name, p.is_admin, p.created_at, u.last_sign_in_at,
           coalesce(array_agg(ug.group_id) filter (where ug.group_id is not null), '{}')
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_groups ug on ug.user_id = p.id
    group by p.id, u.email, u.last_sign_in_at
    order by p.created_at;
end;
$$;

-- 改动一个用户的分组（整组替换）。只有管理员。
create or replace function public.admin_set_user_groups(target uuid, new_group_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception '只有管理员可以改动用户分组' using errcode = '42501'; end if;
  delete from public.user_groups where user_id = target and not (group_id = any (coalesce(new_group_ids, '{}')));
  insert into public.user_groups (user_id, group_id)
    select target, g from unnest(coalesce(new_group_ids, '{}')) g
    on conflict do nothing;
  -- 管理员永远在「管理」分组里，不能被移出。
  insert into public.user_groups (user_id, group_id)
    select p.id, public.admin_group_id() from public.profiles p
    where p.id = target and p.is_admin and public.admin_group_id() is not null
    on conflict do nothing;
end;
$$;

-- 管理员只能在 Supabase 后台设置（SQL Editor 或 Table Editor → profiles → is_admin），网站上不能改。
-- 以前的版本有网站用的 admin_set_admin()，这里删掉。
drop function if exists public.admin_set_admin(uuid, boolean);

-- 管理员自动属于的分组：名为「管理」的分组；没有的话就用排在最前面的「管理计划」类分组。
create or replace function public.admin_group_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.groups where can_manage_plans
  order by (name = '管理') desc, sort_order, created_at limit 1;
$$;

-- 在 Supabase 后台把 is_admin 改成 true 时，自动加入「管理」分组，并离开「待审核」这类新注册默认分组。
-- （改回 false 时不会自动移出，需要的话在管理后台取消勾选。）
create or replace function public.profiles_admin_joins_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_admin and (tg_op = 'INSERT' or not old.is_admin) and public.admin_group_id() is not null then
    insert into public.user_groups (user_id, group_id) values (new.id, public.admin_group_id())
    on conflict do nothing;
    -- 不再需要「待审核」之类的新注册默认分组
    delete from public.user_groups ug using public.groups g
    where ug.user_id = new.id and g.id = ug.group_id and g.is_default and not g.can_manage_plans;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_admin_joins_group on public.profiles;
create trigger profiles_admin_joins_group after insert or update of is_admin on public.profiles
  for each row execute function public.profiles_admin_joins_group();

-- 管理后台「用户」页：一次保存多个人的分组，全部成功或全部不改。
-- changes: [{"user_id": "...", "group_ids": ["...", ...]}, ...]
create or replace function public.admin_save_user_groups(changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare c jsonb;
begin
  if not public.is_admin() then raise exception '只有管理员可以改动用户分组' using errcode = '42501'; end if;
  for c in select e from jsonb_array_elements(coalesce(changes, '[]'::jsonb)) e loop
    perform public.admin_set_user_groups(
      (c->>'user_id')::uuid,
      coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(c->'group_ids') x), '{}'));
  end loop;
end;
$$;

-- 管理后台「分组」页：一次保存所有新增、修改和删除，全部成功或全部不改。
-- changes: [{"id": "..." 或没有(新增), "delete": true 或没有, "name", "description", "can_manage_plans",
--            "can_edit_assigned", "can_comment", "is_default", "sort_order"}, ...]
create or replace function public.admin_save_groups(changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare c jsonb;
begin
  if not public.is_admin() then raise exception '只有管理员可以设置分组' using errcode = '42501'; end if;
  -- 先删除，再修改，最后新增（这样删掉的名字可以马上给别的分组用）
  for c in select e from jsonb_array_elements(coalesce(changes, '[]'::jsonb)) e
           order by case when (e->>'delete')::boolean then 0 when e ? 'id' then 1 else 2 end loop
    if coalesce((c->>'delete')::boolean, false) then
      delete from public.groups where id = (c->>'id')::uuid;
    elsif c ? 'id' then
      update public.groups set
        name = btrim(c->>'name'),
        description = coalesce(btrim(c->>'description'), ''),
        can_manage_plans = coalesce((c->>'can_manage_plans')::boolean, false),
        can_edit_assigned = coalesce((c->>'can_edit_assigned')::boolean, false),
        can_comment = coalesce((c->>'can_comment')::boolean, false),
        is_default = coalesce((c->>'is_default')::boolean, false),
        sort_order = coalesce((c->>'sort_order')::integer, 0),
        color = nullif(c->>'color', ''),
        logo_path = nullif(c->>'logo_path', '')
      where id = (c->>'id')::uuid;
    else
      insert into public.groups (name, description, can_manage_plans, can_edit_assigned, can_comment, is_default, sort_order,
                                 color, logo_path)
      values (btrim(c->>'name'), coalesce(btrim(c->>'description'), ''),
              coalesce((c->>'can_manage_plans')::boolean, false), coalesce((c->>'can_edit_assigned')::boolean, false),
              coalesce((c->>'can_comment')::boolean, false), coalesce((c->>'is_default')::boolean, false),
              coalesce((c->>'sort_order')::integer, 0), nullif(c->>'color', ''), nullif(c->>'logo_path', ''));
    end if;
  end loop;
end;
$$;

-- 设置一个计划的可见范围和领队（整组替换，一次保存）。
-- entries: [{"group_id": "...", "effect": "allow"}, {"user_id": "...", "effect": "deny"}, ...]
create or replace function public.set_plan_access(p uuid, entries jsonb, leader_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_manage_plans() then raise exception '没有权限' using errcode = '42501'; end if;
  delete from public.plan_access where plan_id = p;
  insert into public.plan_access (plan_id, group_id, user_id, effect)
    select p, nullif(e->>'group_id', '')::uuid, nullif(e->>'user_id', '')::uuid, e->>'effect'
    from jsonb_array_elements(coalesce(entries, '[]'::jsonb)) e;
  delete from public.plan_leaders where plan_id = p;
  insert into public.plan_leaders (plan_id, user_id)
    select distinct p, l from unnest(coalesce(leader_ids, '{}')) l;
end;
$$;

-- ─────────────────────────── 触发器 ───────────────────────────

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists plans_touch on public.plans;
create trigger plans_touch before update on public.plans for each row execute function public.touch_updated_at();
drop trigger if exists comments_touch on public.comments;
create trigger comments_touch before update on public.comments for each row execute function public.touch_updated_at();

-- 行程段：记录最后修改人；不能把行程段挪到别的计划；预算只有管理的人能改。
create or replace function public.segments_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.plan_id <> old.plan_id then raise exception '不能把行程段移到别的计划'; end if;
    new.updated_at := now();
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  -- 预算只有管理的人能改；领队改行程段时，预算保持原样（在 SQL Editor 里直接运行时不受限制）
  if auth.uid() is not null and not public.can_manage_plans() then
    if tg_op = 'INSERT' then new.budget := null; else new.budget := old.budget; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists segments_before_write on public.segments;
create trigger segments_before_write before insert or update on public.segments
  for each row execute function public.segments_before_write();

-- 留言：作者和所属行程段不能改。
create or replace function public.comments_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.segment_id <> old.segment_id or new.created_at <> old.created_at then
    raise exception '只能修改留言内容';
  end if;
  return new;
end;
$$;
drop trigger if exists comments_before_update on public.comments;
create trigger comments_before_update before update on public.comments
  for each row execute function public.comments_before_update();

-- 注册时：建 profile，加入默认分组。
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''),
                                split_part(new.email, '@', 1), ''), 60))
  on conflict (id) do nothing;
  insert into public.user_groups (user_id, group_id)
    select new.id, g.id from public.groups g where g.is_default
    on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────── 行级安全规则 RLS ───────────────────────────

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.user_groups enable row level security;
alter table public.plans enable row level security;
alter table public.plan_access enable row level security;
alter table public.plan_leaders enable row level security;
alter table public.plan_members enable row level security;
alter table public.segments enable row level security;
alter table public.comments enable row level security;

-- profiles：登录用户能看到名字（留言要显示作者）；只能改自己的显示名称（见下面的列权限）。
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- groups：登录用户能看；只有管理员能增删改。
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated using (true);
drop policy if exists groups_write on public.groups;
create policy groups_write on public.groups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- user_groups：看得到自己的；管理员/管理看全部；只有管理员能改。
drop policy if exists user_groups_select on public.user_groups;
create policy user_groups_select on public.user_groups for select to authenticated
  using (user_id = auth.uid() or public.can_manage_plans());
drop policy if exists user_groups_write on public.user_groups;
create policy user_groups_write on public.user_groups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- plans
drop policy if exists plans_select on public.plans;
create policy plans_select on public.plans for select to authenticated using (public.can_view_plan(id));
drop policy if exists plans_insert on public.plans;
create policy plans_insert on public.plans for insert to authenticated with check (public.can_manage_plans());
drop policy if exists plans_update on public.plans;
create policy plans_update on public.plans for update to authenticated
  using (public.can_manage_plans()) with check (public.can_manage_plans());
drop policy if exists plans_delete on public.plans;
create policy plans_delete on public.plans for delete to authenticated using (public.can_manage_plans());

-- plan_access：只有管理员/管理能看和改。
drop policy if exists plan_access_all on public.plan_access;
create policy plan_access_all on public.plan_access for all to authenticated
  using (public.can_manage_plans()) with check (public.can_manage_plans());

-- plan_members：看得到计划的人能看到团里有谁；自己可以加入（要先看得到计划）/ 退出；管理员 / 管理可以加、删任何人。
drop policy if exists plan_members_select on public.plan_members;
create policy plan_members_select on public.plan_members for select to authenticated using (public.can_view_plan(plan_id));
drop policy if exists plan_members_insert on public.plan_members;
create policy plan_members_insert on public.plan_members for insert to authenticated
  with check ((user_id = auth.uid() and public.can_view_plan(plan_id)) or public.can_manage_plans());
drop policy if exists plan_members_delete on public.plan_members;
create policy plan_members_delete on public.plan_members for delete to authenticated
  using (user_id = auth.uid() or public.can_manage_plans());

-- plan_leaders：看得到计划的人能看到谁是领队；只有管理员/管理能改。
drop policy if exists plan_leaders_select on public.plan_leaders;
create policy plan_leaders_select on public.plan_leaders for select to authenticated using (public.can_view_plan(plan_id));
drop policy if exists plan_leaders_write on public.plan_leaders;
create policy plan_leaders_write on public.plan_leaders for all to authenticated
  using (public.can_manage_plans()) with check (public.can_manage_plans());

-- segments：看得到计划就能看行程；管理 / 该计划的领队能增删改。
drop policy if exists segments_select on public.segments;
create policy segments_select on public.segments for select to authenticated using (public.can_view_plan(plan_id));
drop policy if exists segments_insert on public.segments;
create policy segments_insert on public.segments for insert to authenticated
  with check (public.can_edit_plan(plan_id) and public.can_view_plan(plan_id));
drop policy if exists segments_update on public.segments;
create policy segments_update on public.segments for update to authenticated
  using (public.can_edit_plan(plan_id)) with check (public.can_edit_plan(plan_id));
drop policy if exists segments_delete on public.segments;
create policy segments_delete on public.segments for delete to authenticated using (public.can_edit_plan(plan_id));

-- comments：看得到计划就能看留言；有留言权限才能发；自己能改、删自己的；管理和该计划领队能删任何留言。
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
  using (public.can_view_plan(public.plan_of_segment(segment_id)));
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_comment_plan(public.plan_of_segment(segment_id)));
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_view_plan(public.plan_of_segment(segment_id)));
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.can_edit_plan(public.plan_of_segment(segment_id)));

-- ─────────────────────────── 表和函数的访问权限 ───────────────────────────
-- 没登录的访客（anon）什么都碰不到；登录用户（authenticated）再受上面的 RLS 限制。

revoke all on public.profiles, public.groups, public.user_groups, public.plans, public.plan_access,
  public.plan_leaders, public.plan_members, public.segments, public.comments from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, bio, interests) on public.profiles to authenticated;   -- 只能改自己的资料，不能把自己设成管理员
grant select, insert, update, delete on public.groups, public.user_groups, public.plans, public.plan_access,
  public.plan_leaders, public.segments, public.comments to authenticated;
grant select, insert, delete on public.plan_members to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_admin(), public.my_group_ids(), public.can_manage_plans(), public.has_leader_role(),
  public.has_comment_role(), public.is_plan_leader(uuid), public.can_view_plan(uuid), public.can_edit_plan(uuid),
  public.can_comment_plan(uuid), public.plan_of_segment(uuid), public.my_permissions(), public.plan_permissions(uuid),
  public.admin_list_users(), public.admin_set_user_groups(uuid, uuid[]),
  public.set_plan_access(uuid, jsonb, uuid[]), public.admin_save_user_groups(jsonb), public.admin_save_groups(jsonb),
  public.interests_ok(text[]),  -- 保存喜好时数据库要用它检查（Supabase 关了自动开放时必须明确授权）
  public.date_options_ok(jsonb)  -- 保存计划的可选时间段时用
to authenticated;

-- 分组 logo：公开的 Storage 桶 group-logos（PNG / JPG / WebP / SVG，最大 1 MB）。
-- 谁都能看图片（只是 logo，网站登录后才会用到）；只有管理员能上传、替换、删除。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-logos', 'group-logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can upload group logos" on storage.objects;
create policy "Admins can upload group logos" on storage.objects
  for insert to authenticated with check (bucket_id = 'group-logos' and public.is_admin());
drop policy if exists "Admins can replace group logos" on storage.objects;
create policy "Admins can replace group logos" on storage.objects
  for update to authenticated using (bucket_id = 'group-logos' and public.is_admin())
  with check (bucket_id = 'group-logos' and public.is_admin());
drop policy if exists "Admins can delete group logos" on storage.objects;
create policy "Admins can delete group logos" on storage.objects
  for delete to authenticated using (bucket_id = 'group-logos' and public.is_admin());
drop policy if exists "Admins can list group logos" on storage.objects;
create policy "Admins can list group logos" on storage.objects
  for select to authenticated using (bucket_id = 'group-logos' and public.is_admin());

-- 行程段图片：不公开的 Storage 桶 segment-photos（JPG / PNG / WebP，每张最大 5 MB）。
-- 文件放在「<计划 id>/」下面：看得到这个计划的人才能看图片，能修改这个计划行程的人（管理、本计划领队）才能上传、删除。
create or replace function public.photo_plan_id(path text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when others then
  return null;   -- 路径不对就当作没有计划，下面的规则会拒绝
end;
$$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('segment-photos', 'segment-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Plan viewers can see segment photos" on storage.objects;
create policy "Plan viewers can see segment photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'segment-photos' and public.photo_plan_id(name) is not null and public.can_view_plan(public.photo_plan_id(name)));
drop policy if exists "Plan editors can upload segment photos" on storage.objects;
create policy "Plan editors can upload segment photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'segment-photos' and public.photo_plan_id(name) is not null and public.can_edit_plan(public.photo_plan_id(name)));
drop policy if exists "Plan editors can replace segment photos" on storage.objects;
create policy "Plan editors can replace segment photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'segment-photos' and public.photo_plan_id(name) is not null and public.can_edit_plan(public.photo_plan_id(name)))
  with check (bucket_id = 'segment-photos' and public.photo_plan_id(name) is not null and public.can_edit_plan(public.photo_plan_id(name)));
drop policy if exists "Plan editors can delete segment photos" on storage.objects;
create policy "Plan editors can delete segment photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'segment-photos' and public.photo_plan_id(name) is not null and public.can_edit_plan(public.photo_plan_id(name)));
grant execute on function public.photo_plan_id(text), public.segment_photos_ok(text[], uuid) to authenticated;

-- 给 .github/workflows/keep-supabase-awake.yml 用：每天在一张只有一行的表里写下当前时间，让数据库真的有读写，
-- 免费项目就不会因为闲置被暂停（只跑 select true 的话，Supabase 不一定算作有活动）。
-- 这张表只有这一行、没有任何个人资料；网站用户不能直接读写，只能通过 ping() 更新时间。
create table if not exists public.keepalive (
  id int primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings bigint not null default 0
);
alter table public.keepalive enable row level security;
revoke all on public.keepalive from anon, authenticated;
create or replace function public.ping()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.keepalive (id, pinged_at, pings) values (1, now(), 1)
  on conflict (id) do update set pinged_at = now(), pings = public.keepalive.pings + 1;
  return true;
end;
$$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- ─────────────────────────── 初始分组 ───────────────────────────
-- 只在分组表还是空的时候建，之后在网站「管理后台 → 分组」里改。

insert into public.groups (name, description, can_manage_plans, can_edit_assigned, can_comment, is_default, sort_order)
select * from (values
  ('管理',   '创建旅游计划、修改所有计划和行程、设置谁能看到', true,  false, true,  false, 10),
  ('领队',   '修改、添加被指定为领队的计划里的行程',           false, true,  true,  false, 20),
  ('导游',   '查看并留言（可以在计划里单独被指定为领队）',     false, true,  true,  false, 30),
  ('用户',   '查看加入的旅游计划，并在行程段里留言',           false, false, true,  false, 40),
  ('家属',   '跟团家属：查看并留言',                           false, false, true,  false, 50),
  ('访客',   '只能查看，不能留言',                             false, false, false, false, 60),
  ('待审核', '新注册的账号，管理员分配分组前什么都看不到',     false, false, false, true,  90)
) v(name, description, can_manage_plans, can_edit_assigned, can_comment, is_default, sort_order)
where not exists (select 1 from public.groups);

-- 默认分组的初始颜色：只在还没有任何分组设过颜色时填一次，之后在管理后台改。
update public.groups g set color = v.color
from (values ('管理', '#0369a1'), ('领队', '#ea580c'), ('导游', '#16a34a'), ('用户', '#0891b2'),
             ('家属', '#db2777'), ('访客', '#64748b'), ('待审核', '#a16207')) v(name, color)
where g.name = v.name and not exists (select 1 from public.groups where color is not null);

-- 已经是管理员的账号补加进「管理」分组。
insert into public.user_groups (user_id, group_id)
select p.id, public.admin_group_id() from public.profiles p
where p.is_admin and public.admin_group_id() is not null
on conflict do nothing;
delete from public.user_groups ug using public.groups g, public.profiles p
where p.id = ug.user_id and p.is_admin and g.id = ug.group_id and g.is_default and not g.can_manage_plans
  and public.admin_group_id() is not null;

-- 以前就注册过的账号补建 profile。
insert into public.profiles (id, display_name)
select u.id, left(coalesce(nullif(btrim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1), ''), 60)
from auth.users u
on conflict (id) do nothing;

-- 让网站（Supabase 的 Data API）马上认得新加的表和栏位，不用等它自己刷新。
notify pgrst, 'reload schema';
