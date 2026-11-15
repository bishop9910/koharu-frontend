# 01 架构

## 技术栈

| 项 | 选型 | 备注 |
|---|---|---|
| 运行时 | Node.js 22，ESM（`"type": "module"`） | 源码里的相对导入必须带 `.js` 后缀 |
| 框架 | NestJS 12 | Controller / Service / Guard / Interceptor |
| ORM | TypeORM 1.1 | `autoLoadEntities: true`，`synchronize` 取配置 |
| 数据库 | PostgreSQL | 枚举用 PG 原生 `enum` 类型 |
| 校验 | class-validator 0.15 + `ValidationPipe` | 全局 `transform: true, whitelist: true` |
| 文档 | @nestjs/swagger 12 | `/api-doc`、`/api-doc-json`、`/api-yaml` |
| 图片 | sharp | 缩略图生成、尺寸探测；file-type 做 magic bytes 复检 |
| 日志 | winston + winston-daily-rotate-file | `error/` 与 `combined/` 两路，JSON 落盘 |
| 密码 | bcrypt | 存哈希；传输可加 RSA-OAEP |

## 分层

```text
HTTP ──▶ Controller（路由、Guard 挂载、Swagger 注解、参数 DTO）
          │
          ▼
        Service（业务规则、权限判定、跨表查询、文件读写）
          │
          ▼
        Repository（TypeORM Entity）
          │
          ▼
        PostgreSQL / uploads 目录
```

规则很固定：**Controller 不做业务判断**，`req.user` 直接透传给 Service，由 Service 决定「这个角色能不能看这条数据」。权限判断集中在 `Service`，好处是任何调用路径（HTTP、未来内部调用、脚本）都不会绕过校验。

## 模块装配

`AppModule` 的 imports 顺序即启动顺序：

| 模块 | 职责 | 依赖 |
|---|---|---|
| `ConfigModule`（global） | 加载 `configs/config.yaml`，缺失则写默认值；`deepMerge` 合并 | — |
| `TypeOrmModule.forRootAsync` | 连接 PG，实体自动加载 | ConfigService |
| `AuthModule` | 登录/刷新、`JwtStrategy`、`LoginThrottleService` | `UserModule`、`SecurityModule` |
| `LoggerModule` | winston Logger 实例（全局可用） | ConfigService |
| `FileModule` | 文件落盘、路径越界防护、读删 | **`@Global()`**，其它模块不需要 import |
| `LibraryModule` | 图库密码：密钥材料、加解密、密码轮转 | LibrarySecret、Image、FileModule |
| `AvatarModule` | 头像投稿/审核/图片流 | Avatar、AvatarSubmission、User、`ReviewExemptionModule` |
| `ImageModule` | 图库主链路 | Image、LibraryModule、`ReviewExemptionModule` |
| `AuditModule` | 以 `APP_INTERCEPTOR` 全局注册审计拦截器 | AuditLog |
| `AlbumModule` | 图集 + 标签 + 图集点赞/收藏/举报/整集评审（`TagController` 也在这一模块里） | Album、Tag、Image、AlbumLike、AlbumFavorite、AlbumReport |
| `CleanupModule` | 定时清理过期软删用户 | User |
| `ReviewExemptionModule` | 自审赦免名单：管理员把审核员加进/移出名单 | User |
| `SeedModule` | 首次启动建主管理员、初始化图库密码 | User、LibraryModule |

`UserModule` 不在 `AppModule` 里，而是被 `AuthModule` 引入（注册路由的同时供 `AuthService` 复用 `UserService`）。加新模块时注意这一点：只 import 而不使用，Nest 一样会注册其 controller。

## 请求生命周期

```text
请求
 │
 ├─ 1. 全局前缀：/api 之外的路径不进路由（GET 会回退到前端 index.html）
 ├─ 2. Guard 链
 │     · JwtAuthGuard        必须带有效 token，否则 401
 │     · OptionalJwtAuthGuard 有 token 就解析，无 token / token 非法都按游客放行
 │     · MinRoleGuard        读 req.user.role，与 @MinRole(x) 比较，不足 403
 ├─ 3. ValidationPipe        whitelist 剔除未声明字段；类型/长度/枚举校验失败 → 400
 ├─ 4. Controller            ParseUUIDPipe 校验 :id；调用 Service
 ├─ 5. Service               业务规则 + 权限判定，读写 DB 与 uploads
 └─ 6. AuditLogInterceptor   非 GET/HEAD/OPTIONS 的请求写一条 audit_logs
```

顺序上有个容易踩的点：**Guard 先于参数校验**。所以未登录访问 `GET /images/pending?page=0` 得到的是 `401`，而不是参数校验的 `400`——写测试用例时别把它当成参数校验失灵。

### 鉴权链

```text
Authorization: Bearer <token>
   └─▶ JwtStrategy.validate(payload)
         └─▶ UserService.findByIdForAuth(payload.sub)   // 每次请求都回库
               └─▶ req.user = { id, username, role }
```

JWT 的 payload 只有 `sub`（用户 id）、`purpose`（`access` / `refresh` / `reauth`，旧令牌没有该字段按 access 处理）、可选的 `ver`（签发时的 `users.tokenVersion`）和 `sid`（登录会话 id），**角色永远来自数据库**。原因是角色可以被管理员随时改，把 role 塞进 token 会让降级在 token 过期前不生效，也会让伪造成为可能。代价是每个受保护请求多一次主键查询。

`JwtStrategy`、`ReauthGuard`、`refreshToken` 都会把 payload 里的 `ver` 与库里的 `tokenVersion` 比对，并校验 `sid` 对应的 `user_sessions` 记录存在、未撤销、未过期；改密码、改角色会递增 `tokenVersion` 并撤销该用户全部会话，此前签发的 access / refresh / reauth 立即失效（`401 登录状态已失效，请重新登录`）。按设备撤销只删对应会话，不影响其它设备。旧令牌没有 `ver` 按 `0` 处理，没有 `sid` 的令牌一律拒绝（升级后需重新登录）。`JwtStrategy` 会拒绝非 `access` 的令牌，再认证票据与刷新令牌不能混用作访问凭证。

`OptionalJwtAuthGuard` 继承同一个策略，只是把 `handleRequest` 改成 `return user || null`——token 过期或乱填都不报错，按游客处理。公开接口用它是为了「登录了能看到更多」：比如 `GET /images/{id}` 对游客只看已过审，对审核员能看待审图。

## 审核状态机

图片与头像共用 `ImageStatus` / `AvatarStatus` 两种枚举，取值都是 `pending / approved / rejected`。

### 图片

```text
             upload
   (无) ─────────────▶ pending
                          │
            approve       │        reject（必须给 reason）
        ┌─────────────────┴─────────────────┐
        ▼                                   ▼
    approved ◀── 只能由 pending 迁入 ──▶ rejected
        │                                   │
        └──────── modify（仅本人、仅一次）────┘
                          │
                          ▼
                       pending（editCount += 1）
```

约束都在 `ImageService`：

- 审核只接受 `approved` / `rejected` 入参；把 `pending` 传给审核接口是 400。
- 审核带并发保护：以读到的旧状态作为 `UPDATE ... WHERE id = ? AND status = ?` 的条件，`affected = 0` 说明被别的审核员抢先改过，返回 **409**；重复审成同一状态也是 409。
- 不能审自己上传的图片（403）：`ADMIN` / `SUPER_ADMIN` 天然豁免，被加入自审赦免名单（`users.reviewExempt`）的审核员同样放行；豁免判定由 `ReviewExemptionService.isSelfReviewExempt()` 统一提供，头像审核复用同一套。
- 改稿仅限上传者本人，且 `editCount` 已为 1 时拒绝；改稿会删掉旧原图与旧缩略图、写入新文件，状态回到 `pending`。

### 头像

头像比图片多一层「当前头像」：`avatars` 表每个用户最多一行（`userId` 唯一），`avatar_submissions` 是投稿队列。

```text
submit ──▶ avatar_submissions(pending)
                │
   approve ─────┴───── reject（必须给 reason）
      │                    │
      ▼                    ▼
 写入/替换 avatars     删除投稿文件、保留记录
 （旧文件同时删除）    （status=rejected + rejectReason）
```

- 同一用户同时只能有一条 pending 投稿，重复提交 409。
- 不能审自己提交的头像（403），豁免规则与图片一致：ADMIN+ 天然豁免，审核员在自审赦免名单内时放行。
- 拒绝时把投稿行保留为 `rejected` 并写入 `rejectReason`（头像文件已删）；`GET /api/avatars/{userId}/submission` 让本人/审核员看到最近一次结果与原因。原因同时写审计日志。
- 通过时返回 `{ message, status, avatar: { id, userId, createdAt } }`；拒绝时 `avatar` 为 `null`，两种结果形状一致，前端不用分支。

### 图集

图集审核有两个入口：**图集级举报被核实**，或**所有者把待审图片归档进图集**。状态存在 `albums.reviewStatus`，与图集里每张图片自己的 `status` 并行：

```text
   新建图集（none，公开）
        │
        ├─ 只归档已过审图片 ────────────────────────────▶ 保持 none
        │
        └─ 归档自己的待审图片 ──自动进入评审──▶ pending
                                                  ▲
   举报被 verify 核实 ─────────────────────────────┘
                                                  │
                                  整集评审通过 ────┼──▶ approved
                                                  │
                                  驳回（必须给 reason）
                                                  ▼
                                               rejected（对非 owner/staff 下线）
                                                  │
                                   submit-review ──▶ pending
                                                  │
                                  所有者在 pending/rejected 期间可改（驳回后仅一次）
                                  （reviewEditUsed 置 true）
```

- **两个进入评审的入口**：图集级举报先落 `album_reports.status=pending`，审核员核实（`verify`）后举报变 `verified`、图集置 `pending`；所有者在 `none` / `approved` 图集里归档**自己的待审图片**时也会自动置 `pending`。`dismiss` 只结束举报，不影响图集状态。
- **图片级举报走单图队列**：举报带 `imageId` 时，`verify` 只把这张已过审图片置 `pending`，不改变图集状态；图片进入 `GET /images/pending`，由 `POST /images/{id}/review` 单独结案。图集已 `rejected` 时图片维持原状态，举报仍置 `verified` 并备注。单图审核通过/驳回会同时把该图的 `verified` 举报置 `resolved`。
- **名单可见图**：`GET /album-reviews/pending` 的每一项直接带 `images[]`（含 `status`，待审图片排前），审核台不用再逐集调详情接口。
- **整集评审**：`POST /albums/{id}/review` 默认用整集结果处理全部 `status=pending` 的图片；需要逐张区分时传 `imageDecisions[]`，只对待审图片生效，未列出的沿用整集结果。默认不翻转已过审、已驳回的图片，驳回时可用 `rejectImageIds` 额外指定本图集内已过审的图片一并下架。批量更新带 `status=pending` 条件，避免覆盖并发单图审核的结论。整集或逐张驳回都必须给 `reason`，原因写入被拒图片；整集驳回时同时写入 `albums.reviewRejectReason`。
- **下线规则**：`pending` / `rejected` 的图集对非所有者、非 staff 隐藏（列表、搜索、详情、点赞/收藏都按不存在处理）；`approved` 或 `none` 的图集才回到公开列表。图集内未过审图片本来就不会出现在非 staff / 非本人的详情里。
- **单图队列让位**：已经进入整集评审（图集为 `pending` / `rejected`）的图片不再出现在 `GET /images/pending`，避免同一张图被单图审核和整集评审两个入口抢着处理。
- **一次修改机会**：`reviewEditUsed` 记录本轮是否已改过。`pending` 期间所有者可改；若被驳回且已改过，再改返回 403，只能 `submit-review` 重新提交；重新提交**会**重置 `reviewEditUsed`，新一轮重新获得一次修改机会；举报核实/归档待审图片重新把图集送入评审时也会重置。
- **自审限制**沿用图片/头像：不能评审自己拥有的图集，待审图片中包含自己上传的图片也拒绝；ADMIN+ 或自审赦免名单放行。
- 举报被核实、图集进入 `pending` 时，只有图集**原本不在** `pending` 才重置修改机会与轮次，避免反复核实刷机会；评审结束后该图集所有未结举报一并结案：`verified` 置 `resolved`，`pending` 置 `dismissed`（备注说明未核实即随评审结束），避免残留举报在评审后把图集重新拉回队列。

## 文件存储

配置项 `upload.dir`（默认 `./uploads`）是存储根，数据库里只存相对路径。

```text
uploads/
├── images/<uuid>.<ext>          原图（按 uuid 命名，原始文件名只存 DB）
├── avatars/<uuid>.<ext>         头像：已生效的与待审投稿同目录，由 DB 记录区分
└── image_cache/<uuid>.webp|jpg  缩略图缓存，可随时删（首次访问时重建）
```

目录名是写死的子目录名：`FileService.saveFile(file, 'images')`、`saveFile(file, 'avatars')`；缩略图落在 `server.image_lib.cache_path`，且必须位于 `upload.dir` 之内，否则启动时会回退到 `<upload.dir>/image_cache` 并打警告——否则会出现「写在 A、读在 B」的永久 500。

| 环节 | 行为 |
|---|---|
| 落盘 | `FileService.saveFile`：校验大小（`upload.maxSize`，默认 20 MB）→ 扩展名白名单 → `file-type` 复检 magic bytes → `randomUUID` 命名 |
| 路径安全 | `resolveSafePath` 拒绝 `\0` 与 `..` 越界，所有读写都过这一层 |
| 缩略图 | 首次请求时生成（png/webp → webp q80，其余 → jpeg q80，宽 800 不放大），随后命中缓存；原图丢失或 MD5 不符返回 500 |
| 下载 | 走签名链接：`HMAC-SHA256("<imageId>:<expires>", server.token.key)`，`expires` 毫秒时间戳；过期 400、签名不符 400 |
| 删除 | 删 DB 记录 + 原图 + 缩略图；图集里只删关联，不删文件 |

`thumbnailUrl` 一律带 `/api` 前缀（`src/common/constants.ts` 的 `API_PREFIX`），前端可以直接当 `<img src>` 用，不要自己拼。

## 静态加密（图库密码）

原图与缩略图在磁盘上**不是明文**，这是为了「拿到服务器磁盘也看不到图」：

```text
原图文件 = "KHR1" | version(1B) | iv(12B) | tag(16B) | AES-256-GCM(ciphertext)
```

| 环节 | 实现 |
|---|---|
| 算法 | AES-256-GCM（`src/library/library-crypto.service.ts`），每个文件独立 IV，头里带版本号 |
| 数据密钥 | 32 字节随机值，不落明文库；用 `scrypt(图库密码, salt, 32)` 派生的 KEK 包裹后存 `library_secrets.keys` |
| 密码本身 | 只在 `adminInfo/info.json` 的 `library.password`（权限 0600），库里只有 bcrypt 哈希用于校验 |
| 兼容旧数据 | 没有 `KHR1` 头的文件按「升级前的明文」处理；启动后 `encryptLegacyPlaintext()` 会后台把它们补加密 |
| 改密码 | `activeVersion` +1，新旧密钥并存，后台分批重加密，服务不停；详见 `05-config-and-deploy.md` §6 |
| 恢复密钥 | 初始化/改密码时生成 32 字节随机恢复密钥，用独立 KEK 再包裹全部数据密钥，明文写 `adminInfo/library-recovery.key`（0600）；`GET /api/library/status` 的 `recoveryKeyConfigured` 表示是否可用 |
| 保底恢复 | 超级管理员 + 再认证：`POST /api/library/recover` 用恢复密钥解包 data key、换新图库密码，不重新加密文件；`POST /api/library/password/force` 在已解锁时强制改密；`POST /api/library/reset` 破坏性重置，旧图标记 `rejected`、保留密文文件 |
| 锁定态 | 进程启动时解不开密钥就进入锁定态：缩略图/下载/上传返回 `503`；`POST /api/library/unlock`（ADMIN+）用图库密码解锁，恢复/重置仅 SUPER_ADMIN |
| 对外行为 | 接口返回的始终是解密后的明文；`X-Content-MD5` 是**明文**的 MD5 |

`adminInfo/info.json` 的 `library.password` 与 `library_secrets` 对不上时，进程没有任何材料能解出 data key——这是密文包裹本身，不是权限配置错误。恢复密钥必须在图库仍可解锁时生成并备份；两边都丢失时只能走破坏性重置。

上传流程因此变成：`saveFile` 落盘 → `sharp` 读元数据（用内存里的 buffer，不读盘）→ 生成缩略图（写盘前加密）→ `sealFile` 把刚落盘的原图就地替换成密文 → 写入 DB。缩略图自愈时先 `decrypt` 原图再重建。

## 鉴权凭证的四种携带方式

| 方式 | 谁在用 | 说明 |
|---|---|---|
| `authorization: Bearer <accessToken>` | 前端 fetch、curl、Swagger | 主路径 |
| `koharu_token` Cookie | `<img src>`、`<a download>`、iframe | 登录/刷新时下发，`HttpOnly` + `SameSite=Lax`（HTTPS 下再开 `server.cookie_secure`）。浏览器原生请求带不了自定义头，没有它就拿不到「本人可见但未过审」的图 |
| `?access_token=<accessToken>` | 前后端分离、Cookie 被 `SameSite` 挡住时的图片流 | 提取器链的最后一级兜底。Token 会出现在访问日志与 Referer 里，只建议用于图片/头像这类 GET 流 |
| 下载签名 | `GET /images/:id/download` | `signature` + `expires`，与角色鉴权叠加（未过审仍会二次校验） |

`JwtStrategy` 的 `jwtFromRequest` 是「Bearer → Cookie → 查询参数」的提取器链；Cookie 解析手写在 `src/auth/strategies/jwt.strategy.ts` 里，没有引入 `cookie-parser`。

`OptionalJwtAuthGuard` 区分两种情况：**完全没带凭证**才降级为游客（`req.user = null`）；**带了但无效**（过期、伪造、用户已删）直接抛 `401 登录状态已失效，请重新登录`。否则前端只会看到 `403`，误判成权限不足而去猜角色。

## 审计

`AuditLogInterceptor` 全局注册，`GET/HEAD/OPTIONS` 不记，其余请求在响应后写一行 `audit_logs`：

- `action` 形如 `POST /images/:id/review`（用路由模板而不是真实路径，方便聚合统计）。
- `actorId/actorUsername/actorRole` 是快照，用户改名后历史日志仍显示当时的名字。
- 登录请求额外写 `detail = { username }`。判断用的是 `req.originalUrl.endsWith('/auth/login')`——不能用 `req.path`，它带 `/api` 前缀，写死比较会永远不成立。
- 写日志失败不会影响主请求。

## 后台任务

| 任务 | 触发 | 行为 |
|---|---|---|
| Seed | `onModuleInit` | 有 `admin` 就确保是 `SUPER_ADMIN`；没有就建一个并写 `adminInfo/info.json` |
| Cleanup | 启动即跑一次，之后每 `cleanup.interval_ms`（默认 24h） | 硬删除 `deletedAt` 早于 `retention_ms`（默认 14 天）的用户及其关联文件 |

Cleanup 在 `onModuleInit` 会立即执行一次，且**会真删数据**。本地起服务做冒烟测试前先确认库里没有被软删超过 14 天的账号。

## 设计取舍与已知限制

| 项 | 现状 | 影响 |
|---|---|---|
| 登录频控 | 进程内 `Map` | 多实例部署时各自计数，等效阈值放大；要全局一致需换 Redis |
| 上传限流 | 按 IP + 自然日计 500 张 | 多实例同样各自计数；共享出口 IP 的用户会互相挤占 |
| 头像拒绝原因 | 落 `avatar_submissions.rejectReason` | 通过 `GET /api/avatars/{userId}/submission` 展示；文件已删，只剩记录 |
| 生产建表 | `synchronize: false` + `src/database/migrations` | 改表走 `pnpm migration:run`；迁移只覆盖增量，全新库仍需建基线 |
| 会话撤销 | `user_sessions` 表 + JWT `sid` | 支持按设备撤销；改密码/改角色同时递增 `tokenVersion` 并撤销全部会话。会话表只保留元数据，不存 token |
| 分页游标 | 所有列表支持 `cursor` | 游标只编码排序键（创建时间/关系时间/评审提交时间）+ id；跨页期间数据变动仍可能漏项或重项，和偏移分页一样不是快照 |
| 游客判定 | token 非法即按游客 | 过期 token 访问公开接口不会 401，会少返回字段 |
| 删除用户 | 软删除 + 定时硬删 | 软删期间邮箱/用户名仍占唯一索引，注册会撞 409 |

改动这些之前先看 [04-data-model.md](04-data-model.md) 与 [06-errors.md](06-errors.md)，避免只改一处漏掉另一处。
