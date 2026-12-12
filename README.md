# Koharu Frontend

Koharu 图片站前端，基于 Vue 3、TypeScript、Vite、Pinia、Vue Router、Naive UI 与 Tailwind CSS 4。

后端接口文档位于 `docs-backend/`，所有接口统一使用 `/api` 前缀；本前端已对齐 0.1.4 版后端（审核队列、会话、图库密钥、举报、图集评审、图集封面、ZIP 打包下载等）。

## 开发

```sh
pnpm install
pnpm dev
```

开发服务器默认把 `/api` 代理到 `http://localhost:3000`。指向其他后端时设置 `VITE_API_BASE_URL`，例如：

```sh
# .env.local
VITE_API_BASE_URL=http://127.0.0.1:3000/api
```

生产构建后，需要由网关把 `/api` 反代到后端，或通过 `VITE_API_BASE_URL` 指向完整接口地址。

## 构建与检查

```sh
pnpm type-check
pnpm build
```

## 目录

```text
src/
  api/         接口定义与 DTO 类型（按后端模块拆分，index.ts 统一导出）
  components/  album / gallery / layout / studio / ui / feedback
  enums/       角色、状态、图集枚举
  router/      路由、meta 与守卫
  stores/      auth / user / library / admin
  utils/       请求、加密、媒体地址、格式化、下载、ZIP
  view/        home / profile / admin / auth / system
docs-backend/  后端文档
```

## 页面

### 公开

- `/gallery`：图库列表；支持搜索、`#标签` 自动补全与标签筛选
- `/gallery/favorites`、`/gallery/liked`：我的收藏、我点赞的图库（需登录）
- `/albums/:id`：图集详情；点赞、收藏、举报、编辑、增删图片、设置封面、单图下载、整集 ZIP 下载、选择模式批量下载
- `/login`、`/register`：登录、注册；密码使用 RSA-OAEP 加密后提交，登录 429 自动倒计时

### 个人中心（需登录）

- `/profile/me`：个人资料、邮箱验证状态、账号信息
- `/profile/studio`：创作中心；上传图片、管理图库（加图/编辑/设置封面）、管理标签（审核员+），带待审/未通过统计
- `/profile/submissions`：已通过投稿；归档图集与未归档图片，支持单图/批量下载
- `/profile/images/pending`、`/profile/images/rejected`：待审核、未通过投稿；未通过可替换一次
- `/profile/avatar`：本人头像投稿与状态；审核入口跳转审核中心
- `/profile/sessions`：登录设备列表、单条撤销、撤销其他设备
- `/profile/password`：验证当前密码后修改；成功后强制重新登录
- `/profile/delete`：确认用户名与密码后删除账号

### 管理台（审核员+）

- `/admin/overview`：待办总览、最近待审、图库密钥状态
- `/admin/review`：审核中心，四个队列——图片、图集（整集评审/逐图决策/下架已过审图）、举报、头像
- `/admin/users`：用户列表、角色调整、删除（需二次验证管理员密码）
- `/admin/tags`：标签管理
- `/admin/library`：图库密钥初始化/解锁/轮换（管理员+）；恢复密钥管理、用恢复密钥解锁、忘记原密码强制改密、破坏性重置（超级管理员，需二次验证管理员密码）
- `/admin/exemptions`：自审豁免名单（管理员+）
- `/admin/audit`：审计日志筛选与游标分页（管理员+）

公开内容游客可浏览；点赞、收藏、举报、下载、上传等操作需要登录。未过审图片只对本人与审核员可见。

## 设计

整体采用“档案纸感 + 深墨 + 常磐绿”：暖灰纸底、墨色文字、低饱和绿色强调、细边框卡片，避免高饱和渐变。空状态统一使用 `phoebe.png` + 插画组件，加载使用 `PhoebeLoader`，图标统一 Phosphor，不使用 emoji 作为结构图标。

## 下载

- 单图：`utils/download.ts` 先取 `GET /images/:id/sign` 的签名地址，再带 token 拉取原始文件；未过审图片仅本人/审核员可下载
- 图集：纯前端 store-only ZIP（`utils/zip.ts`），并发 3 抓取原图后打包，不引入额外依赖；大图集会提示进度

## 接口封装

`src/api` 覆盖 `docs-backend/openapi.json` 的主要操作：

- `auth.ts`：公钥、登录、刷新、二次验证、退出、会话列表/撤销
- `users.ts`：注册、用户列表、当前用户、资料更新、改密、删号、角色
- `image.ts`：上传、列表、我的/待审、审核、修改、缩略图、签名下载、删除
- `avatars.ts`：待审头像、上传、审核、头像流、投稿状态、删除
- `albums.ts`：创建/查询/搜索/更新/删除/解锁、图片增删、点赞、收藏、举报、重新提交、整集评审
- `album-reports.ts`、`album-reviews.ts`：举报队列与待评审图集
- `tags.ts`、`library.ts`、`review-exemptions.ts`、`audit-logs.ts`：标签、图库密钥、自审豁免、审计日志
