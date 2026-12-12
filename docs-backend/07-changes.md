# 07 · 近期改动

面向已经在对接本服务的客户端：按「是否影响现有调用」分组。版本号未打 tag，以下按提交时间从近到远。

## 1. 需要适配的变更

### 1.1 新增接口

| 接口 | 权限 | 用途 |
|---|---|---|
| `GET /api/images/pending` | MODERATOR+ | 待审核图片队列（按上传时间正序，含 `id` 与上传者 `username`） |
| `GET /api/avatars/pending` | MODERATOR+ | 待审核头像队列 |
| `GET /api/avatars/{userId}/pending/image` | 本人 或 MODERATOR+ | 待审核头像图片流（提交后可立刻预览自己那张） |
| `GET /api/auth/public-key` | 公开 | 取 RSA 公钥，用于加密登录密码 |
| `POST /api/auth/verify-password` | USER+（本人） | 敏感操作前再认证：校验当前账号密码，返回短期 `reauthToken` |
| `GET /api/library/status` | 公开 | 查询图库是否已解锁、密钥版本、重加密进度 |
| `POST /api/library/password` | ADMIN+ | 修改图库密码并触发后台重加密 |
| `POST /api/library/unlock` | ADMIN+ | 锁定态下用图库密码解锁 |
| `GET /api/review-exemptions` | ADMIN+ | 查看自审赦免名单（只列被显式授予的审核员） |
| `POST /api/review-exemptions/{userId}` | ADMIN+ | 把审核员加入自审赦免名单，之后可审核自己的图片/头像 |
| `DELETE /api/review-exemptions/{userId}` | ADMIN+ | 把审核员移出名单，恢复「不能自审」 |
| `GET /api/albums/favorites` | USER+ | 我的图集收藏夹（按收藏时间倒序，分页） |
| `GET /api/albums/liked` | USER+ | 我点赞过的图集（按点赞时间倒序，分页） |
| `POST` / `DELETE /api/albums/{id}/like` | USER+ | 点赞 / 取消点赞（幂等，返回最新计数与本人状态） |
| `POST` / `DELETE /api/albums/{id}/favorite` | USER+ | 收藏 / 取消收藏（幂等，返回最新计数与本人状态） |
| `POST /api/albums/{id}/reports` | USER+ | 举报图集（不能举报自己的图集；同一图集只能有一条待处理举报） |
| `POST /api/albums/{id}/submit-review` | 本人 | 被驳回后重新提交评审 |
| `POST /api/albums/{id}/review` | MODERATOR+ | 整集评审：一次处理图集内全部待审图片 |
| `GET /api/album-reports` | MODERATOR+ | 举报队列（`?status=pending|verified|dismissed|resolved`） |
| `GET /api/album-reports/{id}` | MODERATOR+ | 举报详情 |
| `POST /api/album-reports/{id}/verify` | MODERATOR+ | 核实举报，并把图集加入待评审名单 |
| `POST /api/album-reports/{id}/dismiss` | MODERATOR+ | 驳回举报 |
| `GET /api/album-reviews/pending` | MODERATOR+ | 图集待评审名单（含待审图片数与已核实举报） |

### 1.2 响应形状变化

| 位置 | 变化 | 动作 |
|---|---|---|
| 所有含 `thumbnailUrl` 的响应 | 值从 `/images/{id}/thumbnail` 变为 **`/api/images/{id}/thumbnail`** | 前端不要再手工拼前缀 |
| `GET /api/images/{id}` | 不再返回完整实体，改为 `ImageResponseDto`（去掉 `path`、`uploaderIp`、`reviewedBy`；`md5` 保留） | 按 DTO 字段取；`md5` 可用于完整性校验 |
| `GET /api/images`、`/my` | 同样是投影后的 DTO；`/my` 额外有 `archived`、`rejectReason` | 按 DTO 字段取 |
| `GET /api/images/my` | 新增可选 `status` 过滤 | 可用于「我的待审/被拒」 |
| `GET /api/images` | 新增可选 `status` 过滤（MODERATOR+，否则 403） | |
| `POST /api/images/{id}/review` | 返回 `ImageResponseDto`（原来是实体） | |
| `POST /api/avatars/{userId}/review` | 统一返回 `{ message, status, avatar }`；拒绝时 `avatar: null` | 原来拒绝只回 `{ message }`，通过回 `Avatar` |
| `GET /api/albums`、`/search` | 返回值结构不变，字段为 `AlbumSummaryDto` | |
| `GET /api/albums/{id}` | `images[]` 对非 staff、非本人的访问者只含**已过审**图片 | 私有图集里未过审的图不再出现 |
| `GET /api/albums`、`/search`、`/albums/{id}` | 图集 DTO 新增 `likeCount`、`favoriteCount`、`likedByMe`、`favoritedByMe`，以及 `reviewStatus`、`reviewEditUsed`、`reviewSubmittedAt`、`reviewRound`、`reviewedAt`、`reviewRejectReason` | 老字段不变；统计对未登录访问者恒为 0 / `false` |
| `GET /api/albums`、`/search`、`/albums/{id}` | 新增 `coverImageId`（摘要与详情），详情另有 `coverImage: AlbumImageDto \| null`；`PATCH /api/albums/{id}` 可用 `coverImageId` 指定/清除封面 | 封面图必须在该图集里；未指定或被移出/删除时回退到第一张已过审图片，没有图片为 `null`；前端当前用 `coverImageId` 拼缩略图 |
| `POST /api/albums/{id}/review` | 返回 `{ message, approvedImages, rejectedImages, album }` | 按两个计数展示批量结果，不要只读 `message` |
| `GET /api/users` | 每项为 `UserListItemDto`（没有 `updatedAt` / `deletedAt`），新增 `avatarUrl` | 头像地址不必再手工拼前缀 |
| `GET /api/users/{id}/public` | 新增 `avatarUrl`（`avatar` 保持 `{ path }` 不变） | |
| `POST /api/avatars/{userId}` | 响应 `submission` 新增 `imageUrl` | 提交后可直接用 `<img src>` 预览待审头像 |
| `POST /api/auth/login` | 超额失败返回 `429`，body 含 `retryAfterMs` | 加倒计时提示 |
| `POST /api/auth/login`、`/auth/refresh` | Token 增加 `purpose` claim（`access` / `refresh`） | 正常调用不受影响；不要拿 refresh token 当 access token 用 |
| `PATCH /api/users/me/password` | 不再接收 `oldPassword` | 先调 `verify-password`，请求带 `newPassword` + `X-Reauth-Token` |

### 1.3 鉴权行为变化

| 接口 | 之前 | 现在 |
|---|---|---|
| `GET /api/images/{id}/sign` | 必须登录，未过审也照签 | **公开**，但未过审且非本人/审核员直接 `403` |
| `GET /api/images/{id}/download` | 必须登录 | **公开**（先验签名，再按 `canPreview` 校验身份） |
| `GET /api/images` | 无 guard | 可选认证（带 token 才允许 `status` 过滤） |
| `GET /api/avatars/{userId}/pending/image` | MODERATOR+ | 本人 或 MODERATOR+ |
| `POST /api/images/{id}/review` | 可自审 | **默认自审 403**；ADMIN+ 天然豁免，审核员在自审赦免名单内时放行 |
| `POST /api/avatars/{userId}/review` | 可自审 | **默认自审 403**；ADMIN+ 天然豁免，审核员在自审赦免名单内时放行 |
| 任一 `OptionalJwtAuthGuard` 端点 | 凭证失效时静默按游客处理（表现为 403） | 凭证失效返回 `401`；只有完全不带凭证才是游客 |
| `PATCH /api/users/me/password` | 登录 + `oldPassword` | 登录 + **再认证票据**（`X-Reauth-Token`），不再校验 `oldPassword` |
| `DELETE /api/users/{id}` | 登录 + 本人/管理员+ | 追加 **再认证票据** |
| `PATCH /api/users/{id}/role` | MODERATOR+ 且受分级限制 | 追加 **再认证票据** |
| `GET /api/albums/favorites`、`/liked`，以及图集点赞/收藏/举报 | 无 | 需要登录（USER+）；私有图集只对本人/审核员可见，其他人一律 404 |
| `POST /api/albums/{id}/review` | 无 | MODERATOR+；默认不能审核自己拥有的图集，ADMIN+ 或自审赦免名单内例外；待审图片里含自己上传的图也同样拒绝 |

### 1.4 新增的错误

| 码 | 触发 | 说明 |
|---|---|---|
| `429` | 登录失败超限 | `retryAfterMs` |
| `429` | 验密失败超限（独立桶） | `密码验证失败次数过多，请 N 秒后再试`，不影响登录 |
| `401` | 敏感接口缺票、票据过期/无效、票据不属于当前账号 | 重新调 `verify-password`；文案见 [06 §3.2](06-errors.md#32-用户) |
| `409` | 重复审核（目标状态与当前相同） | 幂等调用方需处理 |
| `409` | 审核期间状态被他人改变 | 条件更新，`affected = 0` |
| `409` | `PATCH /users/{id}` 用户名/邮箱冲突 | 原来可能 500 |
| `409` | 把 ADMIN+ 加进赦免名单，或重复加入 | 管理员本就豁免；重复加入无需处理 |
| `400` | 给 USER / GUEST 授予自审赦免 | 他们没有审核权限 |
| `400` | 把 ADMIN+ 移出赦免名单 | 管理员默认豁免，本就不在名单中 |

## 2. 修复的缺陷

| 问题 | 影响 | 修复位置 |
|---|---|---|
| 待审核图片没有 id 入口 | 审核接口要 UUID，但没有任何接口能产出它 | 新增 `/images/pending` |
| 待审核头像无法审核 | 只能靠猜 `userId`，且看不到待审图 | 新增两个头像接口 |
| 图片详情泄露内部字段给游客 | `path` / `uploaderIp` / `reviewedBy` | `ImageResponseDto`（`md5` 按需保留，供完整性校验） |
| 上传者看不到自己未过审的图 | 详情/缩略图对本人 403 | `canPreview` 放行上传者 |
| 已过审图片重复审核可随意翻转 | 审核员可把 approved 改成 rejected | 状态相同 409 + 条件更新 |
| 签名下载链接缺 `/api` 前缀 | 链接必然 404 | `generateSignedUrl` 用 `API_PREFIX` |
| `GET /images/:id/sign` 对不存在 id 也签 | 前端拿到必然失败的链接 | 前置存在性检查，404 |
| 审计日志的登录明细从未落库 | `detail` 永远为空 | 用 `endsWith('/auth/login')` 判断 |
| 图集列表用 `where` 覆盖前置条件 | 可见性与后续筛选互相覆盖 | 改 `andWhere` |
| 登录无频控 | 可无限撞库 | 用户名 + IP 双桶，5/20 次 |
| 改邮箱撞唯一索引 500 | 客户端拿不到可读错误 | 预检 → 409 |
| 图集详情泄露未过审图片 | 私有图集里待审图被他人看到 | `toDetailDto` 按角色过滤 |
| 所有 `thumbnailUrl` 缺 `/api` 前缀 | 直接当 `<img src>` 用必然 404 | 统一用 `API_PREFIX` 拼接 |
| 获取本人的待审投稿返回 403 | 前端 `<img>` 带不了 `Authorization`，本人也看不到自己的图 | 登录/刷新下发 `koharu_token` Cookie，`JwtStrategy` 增加 Cookie 与 `?access_token=` 提取器 |
| 待审头像只有审核员能看 | 用户提交完头像后看不到自己刚传的那张 | `GET /avatars/:userId/pending/image` 放行本人；提交响应新增 `submission.imageUrl` |
| 凭证过期被静默降级成游客 | 前端只看到 403，误判成权限不足 | `OptionalJwtAuthGuard`：无凭证才是游客，有凭证但无效返回 401 |
| `GET /images/:id/sign` 给未过审图片也签链接 | 先给可用的 URL，下载时才 403 | 签名前先按 `canPreview` 鉴权，直接 403 |
| 待审头像队列的 `imageUrl` 缺 `/api` | 直接当 `<img src>` 用 404 | 用 `API_PREFIX` 拼接 |
| 用户公开资料只给 `avatar.path` | 前端得自己拼头像地址，容易漏前缀 | 返回里加 `avatarUrl`（`avatar` 保持原样） |

## 2.1 图库密码与静态加密（本轮新增）

| 变更 | 说明 |
|---|---|
| 新增 `library_secrets` 表 | 全库一行；只存 scrypt 盐、bcrypt 哈希、被密码包裹的数据密钥，密码本体不落库 |
| 新增 `/api/library/status`、`/library/password`、`/library/unlock` | 见 [03 §1.8](03-api.md#18-图库密钥-apilibrary)；改密码与解锁都要 ADMIN+ |
| 图片落盘改为 AES-256-GCM 密文 | 文件头 `KHR1` + 版本号；旧明文文件启动后后台补加密 |
| 改密码不停服 | `activeVersion` +1，新旧密钥并存，后台分批重加密；进度在 `/library/status` 的 `rotation` |
| `ImageResponseDto` 增加 `md5` | 前端可在下载后做完整性校验；`/download` 同时返回 `X-Content-MD5` 响应头 |
| 锁定态 | 解不开密钥时缩略图/下载/上传返回 `503`，需 ADMIN+ 调 `/library/unlock` |

## 2.2 OpenAPI 规格重新导出

`docs/openapi.json` 与 `docs/openapi.yaml` 在 2.4 这一轮从运行中的服务重新导出，与当时的实现一致：**38 个 path / 50 个 operation / 30 个 schema**，`components.securitySchemes` 为 `bearer` + `koharu_token`（cookie），缩略图 / 签名 / 下载三个图片流接口另外声明了可选 `?access_token=` 参数，`GET /api/avatars/{userId}/pending/image` 的 `security` 为「Cookie 或 Bearer 二者之一」。改密码 / 删账号 / 改角色三个接口已声明必填 `X-Reauth-Token` 头，`VerifyPasswordDto` 已进入 schema。2.5 新增的图集接口已在 2.6 一并重导；2.7 收口后当前规格为 **51 个 path / 65 个 operation / 43 个 schema**，见 §2.7。

## 2.3 自审豁免（本轮新增）

| 变更 | 说明 |
|---|---|
| 修复：管理员及以上也无法审核自己的图片 | 原先是无条件 `image.userId === reviewerId` → `403`，未区分角色；现在 `ADMIN` / `SUPER_ADMIN` 天然豁免（图片与头像审核一致） |
| 新增 `users.reviewExempt` 列 | 布尔，默认 `false`；审核员被授予自审资格时置 `true`。管理员不依赖此列 |
| 新增 `/api/review-exemptions` 三个接口 | 列表 / 加入 / 移出，均 ADMIN+；见 [03 §1.9](03-api.md#19-自审赦免-apireview-exemptions) |
| 审计日志自动覆盖 | 加入/移出都是非 GET 请求，`AuditLogInterceptor` 记录 `action = POST /review-exemptions/:userId` 等，授予时间可从日志回溯 |
| 生产环境需要手工加列 | 仓库无迁移文件，`synchronize=false`：`ALTER TABLE users ADD COLUMN "reviewExempt" boolean NOT NULL DEFAULT false;` |

## 2.4 敏感操作再认证（本轮新增）

| 变更 | 说明 |
|---|---|
| 新增 `POST /api/auth/verify-password` | 登录态下校验当前账号密码，成功返回默认 5 分钟有效的 `reauthToken`；密码错误 400，失败超限 429（独立于登录频控） |
| 新增 `X-Reauth-Token` 请求头 | `PATCH /api/users/me/password`、`DELETE /api/users/{id}`、`PATCH /api/users/{id}/role` 强制要求；管理员删/改下级时验的是管理员自己的密码 |
| `PATCH /api/users/me/password` 去掉 `oldPassword` | 旧密码只由 verify 接口验证一次，避免重复比对、重复计失败 |
| 令牌增加 `purpose` claim | `access` / `refresh` / `reauth` 三种用途；`JwtStrategy` 只接受 `access`（旧令牌无 `purpose` 仍兼容），`/auth/refresh` 只接受 `refresh`，票据无法混用 |
| 配置 `auth.reauth` | `ttl_ms`（300000）/ `max_failures`（5）/ `ip_max_failures`（20），窗口与封禁复用 `auth.login_throttle` |
| 频控分桶 | 再认证使用 `r:` / `rip:` 独立桶，验密失败不会把账号的登录入口锁死 |

## 2.5 图集点赞 / 收藏 / 举报 / 整集评审（本轮新增）

| 变更 | 说明 |
|---|---|
| 新增 `album_likes`、`album_favorites` 表 | 各自 `UNIQUE(albumId, userId)`，删除图集/用户时级联清理；`albums.likeCount`/`favoriteCount` 维护计数（0.1.3 起），「我是否点过」仍查关系表 |
| 新增 `album_reports` 表 | 举报原因、补充说明、处理状态、处理人/时间/备注；`reporterId` 在用户硬删后置空，举报记录保留 |
| `albums` 新增 7 列 | `reviewStatus`、`reviewEditUsed`、`reviewSubmittedAt`、`reviewRound`、`reviewedBy`、`reviewedAt`、`reviewRejectReason`；`reviewedBy` 不对外暴露 |
| 新增 14 个接口 | 点赞/收藏/我的收藏夹/我点赞的、举报与举报队列、核实/驳回、提交评审、待评审名单、整集评审；见 [03 §1.6](03-api.md#16-图集与标签-apialbums-apialbums) |
| 举报 → 待评审闭环 | 举报 `pending` → 审核员 `verify` → 举报 `verified` 且图集 `reviewStatus=pending` 进入待评审名单（仅当图集原本不在评审中才重置一次修改机会）→ 所有者可改一次 → 审核员整集评审 → 举报置 `resolved` |
| 整集评审 | `POST /albums/{id}/review` 用一次请求把图集内所有 `status=pending` 图片批量改为 `approved` / `rejected`，不再逐张审核；`rejected` 必须给原因，原因同时写入每张被拒图片；0.1.3 起可用 `imageDecisions` 对单张待审图给不同结论 |
| 自审限制 | 沿用 `ReviewExemptionService`：默认不能评审自己拥有的图集，待审图片中包含自己上传的图片也拒绝；ADMIN+ 或 `reviewExempt=true` 放行 |
| 生产环境需要建表/加列 | 仓库现已引入 `src/database/migrations`（见 2.7）；0.1.3 之前的历史表结构仍以 [04 §6](04-data-model.md#6-生产环境的迁移注意) 的 SQL 为基线，迁移只覆盖增量变更 |
| OpenAPI 规格已重导 | 本节为 50 path / 64 operation / 42 schema；2.7 收口后为 51 path / 65 operation / 43 schema |

## 2.6 图集作为审核单元（本轮修正）

| 变更 | 说明 |
|---|---|
| `POST /albums/{id}/images` 放宽归档范围 | 除已过审图片外，也接受图集创建者自己的待审图片；已拒绝图片不可归档。别人的待审图片仍不能混入 |
| 归档待审图片自动进入评审 | `none` / `approved` 的图集在新增待审图片时自动置 `pending`，写 `reviewSubmittedAt`、`reviewRound+1`、重置 `reviewEditUsed` 并清空上次审核结论；`rejected` 图集仍走 `submit-review` |
| 待评审名单返回图片 | `AlbumReviewItemDto` 新增 `images[]`（`AlbumImageDto`，待审优先），审核台不用再逐集调详情 |
| 评审状态参与可见性 | `pending` / `rejected` 图集对非所有者、非 staff 从列表、搜索、详情、点赞/收藏中隐藏；`applyVisibility`、`findOne`、`findVisibleAlbum` 三处统一 |
| 整集评审批量更新加并发条件 | 图片更新带 `status=pending`，不再覆盖并发单图审核的结论；响应里的 `approvedImages` / `rejectedImages` 改成实际 `affected` 数 |
| 单图队列与图集评审队列分离 | `GET /images/pending` 排除所在图集为 `pending` / `rejected` 的图片，避免同一张图被两个入口抢审 |
| 评审中的图集不再接受新举报 | `POST /albums/{id}/reports` 对 `pending` / `rejected` 的图集返回 404（staff 也不例外）；已有举报在评审结束后统一置 `resolved` |
| 驳回有实际效果 | 图集被驳回后对公众下线，只有重新提交并评审通过才恢复公开 |
| 驳回可连带下架已过审图片 | `POST /albums/{id}/review` 新增可选 `rejectImageIds`：仅驳回时可用，必须是本图集内图片；其中只有已过审图片会置为 `rejected` 并计入 `rejectedImages`，待审/已驳回图片忽略。通过评审时传该字段返回 400 |
| 举报随评审一次性结案 | 评审事务内把所有未结举报结案：`verified`→`resolved`（写入评审结论），`pending`→`dismissed`（备注「图集评审已结束，未核实的举报自动驳回」），避免残留举报重新开审 |
| 评审写操作事务化 | 图集状态、待审图片、连带下架图片、举报结案在一个事务里完成；`submit-review` 与 `verify` 也改成条件更新，状态被并发修改时返回 409 |
| 单图审核让位于整集评审 | `reviewImage` 对所在图集为 `pending` 的图片返回 409；对所在图集为 `rejected` 且自身仍为 `pending` 的图片也返回 409，避免绕过整集结论；`rejected` 图集内的已过审图片仍允许单张下架 |
| Swagger 与 OpenAPI 同步 | 列表接口改用 `AlbumListDto` / `AlbumReviewListDto` / `AlbumReportListDto`；动作类 POST 标注 200、创建类标注 201；补 409/400/403 文案；`docs/openapi.*` 已重导 |

## 2.7 会话撤销、迁移与已知限制收口（本轮修正）

| 变更 | 说明 |
|---|---|
| 引入 TypeORM migrations | 新增 `src/database/data-source.ts`、`src/database/migrations/1763000000000-AddReviewAndCounts.ts` 与 `migration:run` / `migration:revert` / `migration:show` 脚本；生产 `synchronize=false` 时用迁移改表 |
| 新增 `users.tokenVersion` + JWT `ver` | 改密码、改角色时 `tokenVersion+1`；access / refresh / reauth 三种 token 都带 `ver`，`JwtStrategy`、`/auth/refresh`、`ReauthGuard` 校验不一致即 401 |
| `emailVerified` 默认改为 `false` | 新用户默认未验证，管理员可通过 `PATCH /users/{id}` 手动标记；没有发信与验证流程 |
| `GET /users` 按层级过滤 | 新增 `visibleRoles()`：SUPER_ADMIN 看全部，ADMIN 看 MODERATOR/USER/GUEST，MODERATOR 只看 USER/GUEST；不再只靠入口角色拦截 |
| 头像拒绝原因持久化 | `avatar_submissions` 新增 `rejectReason`，通过/拒绝都保留投稿行；新增 `GET /avatars/{userId}/submission` 给本人/审核员查最近一次投稿与原因 |
| 举报可定位到单张图片 | `album_reports` 新增可空 `imageId`（外键 `ON DELETE SET NULL`）；`POST /albums/{id}/reports` 可带 `imageId`，同图集/同图片分别去重 |
| 点赞/收藏计数落库 | `albums` 新增 `likeCount`/`favoriteCount`，点赞/取消在事务内同时改关系表与计数；迁移会回填已有数据 |
| 可选游标分页 | `GET /albums`、`GET /images` 新增 `cursor` 参数与 `nextCursor` 响应；传游标时忽略 `page`（2.8 已把 cursor 扩展到所有分页列表） |
| 整集评审支持逐张结论 | `ReviewAlbumDto.imageDecisions`：只对待审图片生效，未列出的沿用整集 `status`；与 `rejectImageIds`（已过审图片连带下架）互不重叠 |
| 重新提交重置修改机会 | `submitReview` 把 `reviewEditUsed` 置回 `false`，所有者在新一轮评审中仍可改一次；避免驳回后因已用过修改机会而只能原样提交 |
| `trust proxy` 与 CORS 配置 | `server.trust_proxy`（Nginx 后设 1）与 `server.cors_origins` 白名单；仅白名单非空时启用 CORS |
| Swagger / OpenAPI 同步 | 新字段、新端点、`cursor`/`nextCursor`、`imageDecisions` 均已标注；`docs/openapi.*` 重导为 51 path / 65 operation / 43 schema |

## 2.8 按设备撤销、全量游标与图片级举报（本轮修正）

| 变更 | 说明 |
|---|---|
| 新增 `user_sessions` 会话表 | 登录创建会话，JWT payload 带 `sid`；`JwtStrategy` / `ReauthGuard` / `refreshToken` 校验会话存在、未撤销、未过期；新增 `POST /auth/logout`、`GET /auth/sessions`、`DELETE /auth/sessions/{id}`、`POST /auth/sessions/revoke-others` |
| 改密码/改角色撤销全部会话 | `tokenVersion+1` 之外，同时把该用户所有未撤销会话置 `revokedAt`（`password_changed` / `role_changed`），按设备撤销与全局兜底并存 |
| 升级后需重新登录 | 旧 access/refresh token 没有 `sid`，部署后会被 `JwtStrategy` 拒绝（`401 登录状态已失效，请重新登录`）；这是强制换票，不是故障 |
| 所有列表支持 cursor | `GET /users`、`/images`、`/images/my`、`/images/pending`、`/albums`、`/albums/search`、`/albums/favorites`、`/albums/liked`、`/album-reviews/pending`、`/album-reports`、`/avatars/pending`、`/audit-logs` 均支持 `cursor` + `nextCursor`；传游标忽略 `page` |
| 图片级举报独立处置 | `verify` 对带 `imageId` 的举报只把该图置 `pending`（图集已驳回则维持原状态），不改变图集；`POST /images/{id}/review` 通过/驳回后把该图 `verified` 举报置 `resolved` |
| 图片级举报只能针对已过审图片 | `POST /albums/{id}/reports` 带 `imageId` 时校验图片属于图集且 `status=approved`，否则 `400 只能举报已过审图片` |
| Swagger / OpenAPI 同步 | 会话端点、`SessionItemDto`、全量 `cursor`、图片级举报字段均已标注；`docs/openapi.*` 重导为 55 path / 69 operation / 44 schema |

## 2.9 发布包改为 Node.js 运行包（本轮修正）

| 变更 | 说明 |
|---|---|
| 删除 Windows SEA | 删除 `scripts/package-sea.mjs`、`scripts/smoke-packaged.mjs`、`packaging/shims/`、`dist-exe/` 与 `.pkg/`，并从 devDependencies 移除 `esbuild`、`postject` |
| 新增 `pnpm package:release` | 生成 `release/koharu-0.1.4/` 与 `koharu-0.1.4.tar.gz`；目录含 `dist/`、生产 `package.json`、`pnpm-lock.yaml`、`configs/config.example.yaml`、数据目录占位、`README_deploy.md`、`docs/openapi.*` |
| 生产 package.json | 只保留 `dependencies` 与 `start` / `migration:*` 脚本，不含 devDependencies；服务器执行 `pnpm install --prod --frozen-lockfile` |
| 部署方式 | 不再复制 `node.exe` 或注入 SEA；服务器装运行时依赖后 `node dist/main.js` |
| 文档 | README、README_deploy、docs/05 的 Windows 打包章节替换为发布包流程；OpenAPI 无接口变化，未重导 |
| 版本号 | 项目版本统一为 `0.1.4`；0.1.4 不新增表/接口，沿用 0.1.3 的迁移 |

## 2.10 图库保底解锁（A + A0 + B，本轮修正）

| 变更 | 说明 |
|---|---|
| 恢复密钥托管 | 初始化/改密码时生成 32 字节恢复密钥，独立 scrypt KEK 再包裹全部数据密钥；明文写 `adminInfo/library-recovery.key`（0600），库里存 `recoverySalt`、bcrypt `recoveryHash`、`recoveryKeys` |
| 非破坏恢复 | `POST /library/recover`：SUPER_ADMIN + 再认证，用恢复密钥解包 data key、换新图库密码；只重新包裹密钥，不重加密文件 |
| 运行中强制改密 | `POST /library/password/force`：SUPER_ADMIN + 再认证，图库已解锁时不需要旧密码；旧密码立即失效，图片不重加密 |
| 恢复密钥轮换 | `POST /library/recovery-key`：SUPER_ADMIN + 再认证，明文只返回一次；旧恢复密钥失效 |
| 破坏性重置 | `POST /library/reset`：SUPER_ADMIN + 再认证，`confirm: "RESET LIBRARY"`；已解锁时需 `force: true`；删旧 `library_secrets`、生成新密钥，图片标记 `rejected`、缩略图路径清空，密文文件保留但不可解密 |
| 旧实例升级 | 新增迁移 `1763000002000-AddLibraryRecovery`；升级后三列留空，`recoveryKeyConfigured=false`，第一次正常解锁后自动补建恢复密钥 |
| 修改密码同时重包旧密钥 | `changePassword` 把旧版本数据密钥也用新 KEK 重新包裹，避免轮转中途重启后新密码解不开旧版本文件 |
| Swagger / OpenAPI 同步 | 新增 4 个端点、3 个 DTO 与 `recoveryKeyConfigured`；`docs/openapi.*` 重导为 59 path / 73 operation / 47 schema |

## 3. 未做 / 已知限制

| 项 | 说明 |
|---|---|
| 登录/验密频控是进程内存 | 多实例部署时阈值被放大；要全局一致需 Redis |
| 没有邮件验证 | 只把 `emailVerified` 默认值改为 `false`，没有发信、验证码或验证链接；管理员只能手动标记 |
| 再认证票据/令牌的撤销窗口 | 会话表支持按设备撤销，撤销后下一次请求即 401；但在撤销生效前已经泄露并正在使用的 token，仍可能完成一次请求 |
| 迁移只有增量基线 | `1763000000000-AddReviewAndCounts` 与 `1763000001000-AddUserSessions` 只负责本轮新列/新表；全新数据库仍需先按 [04 §6](04-data-model.md#6-生产环境的迁移注意) 建基线表，或在开发环境用 `synchronize=true` 初始化后再执行迁移 |
| 游标的跨页一致性 | 所有列表都支持 `cursor`，但游标只编码排序键 + id，不是数据库快照；翻页期间新增/删除数据仍可能漏项或重项，和偏移分页一样 |
| 整集评审的结论粒度 | `imageDecisions` 可逐张给结论，但仍是一次请求一次性提交；不支持「先审一部分、稍后继续」的草稿态 |
| 图片级举报的处置范围 | `imageId` 现在会单独把图片送入单图待审队列并由单图审核结案；但图集级举报仍以整集为处置单元，不会逐张拆分 |
| 恢复密钥也必须备份 | 恢复密钥与 `adminInfo` 同目录；如果整个 `adminInfo/` 丢失、恢复密钥也没异地备份，且原图库密码不可用，仍然只能破坏性重置 |
| 重置不自动清理密文 | `POST /library/reset` 只删除 `library_secrets`、把图片标记为 `rejected` 并清空缩略图路径；旧密文文件仍占磁盘，需要手工清理 `uploads/images` |
| 旧实例升级后第一次解锁才生成恢复密钥 | 已锁死且没有原密码的实例无法补建恢复密钥，只能先重置；恢复密钥只能保护「未来」的密码不一致 |
