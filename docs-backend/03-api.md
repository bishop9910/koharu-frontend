# 03 · 接口参考

本文按模块列出全部 **73 个操作**。机器可读版本见 [openapi.json](openapi.json) / [openapi.yaml](openapi.yaml)（由运行中的服务导出，与本表同源；当前为 59 path / 73 operation / 47 schema，接口变动后需重新导出）。

- 接口前缀、UUID 要求、分页、错误体等全局约定见 [README.md](README.md#全局约定)。
- 权限层级与矩阵见 [02-auth-and-permissions.md](02-auth-and-permissions.md)。
- 各端点可能返回的错误码见 [06-errors.md](06-errors.md)。

---

## 1. 端点总表

### 1.1 应用

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api` | 公开 | `string`（欢迎语，可用于存活探测） |

### 1.2 认证 `/api/auth`

| 方法 | 路径 | 权限 | 成功响应 | 说明 |
|---|---|---|---|---|
| GET | `/api/auth/public-key` | 公开 | `{ publicKey: string }` | RSA 公钥（PEM），用于登录/改密时加密密码 |
| POST | `/api/auth/login` | 公开 | `LoginResponse` | 失败次数超额返回 `429`（含 `retryAfterMs`） |
| POST | `/api/auth/refresh` | 公开 | `{ accessToken, expiresIn }` | 用 refreshToken 换新的 access token |
| POST | `/api/auth/verify-password` | USER+（本人） | `{ valid: true, reauthToken, expiresIn }` | 再认证：验当前账号密码，返回短期再认证票据；密码错误 `400`，失败超限 `429` |
| POST | `/api/auth/logout` | USER+ | `{ message: string }` | 撤销当前会话（`sid`），并清除 `koharu_token` Cookie |
| GET | `/api/auth/sessions` | USER+ | `SessionItemDto[]` | 当前账号的会话列表（含已撤销），`current` 标记当前会话 |
| DELETE | `/api/auth/sessions/{id}` | USER+（本人） | `{ message: string }` | 按设备撤销一个会话；会话不存在/不属于自己/已撤销返回 `404 会话不存在或已失效` |
| POST | `/api/auth/sessions/revoke-others` | USER+ | `{ message: string, revoked: number }` | 撤销除当前会话外的全部会话 |

`LoginResponse`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `accessToken` | string | JWT，HS256，payload `{ sub, purpose: "access", sid, ver, iat, exp }` |
| `refreshToken` | string | 同一密钥签发，payload `{ sub, purpose: "refresh", sid, ver, iat, exp }` |
| `expiresIn` | number | access token 有效期，**毫秒**（默认 `86400000`） |
| `user.id` | string(uuid) | |
| `user.username` | string | 用户名快照 |
| `user.role` | string | 角色快照，**全大写**：`SUPER_ADMIN` / `ADMIN` / `MODERATOR` / `USER` / `GUEST` |

> `user.role` 只是给前端做初始渲染用的快照。服务端每次请求都回库取角色（见 [01-architecture.md](01-architecture.md#鉴权链)），改角色后无需重新登录也能立即生效。

**会话**：登录会创建一条 `user_sessions` 记录，access / refresh / reauth 三种 token 的 payload 都带 `sid`。`JwtStrategy`、`ReauthGuard`、`/auth/refresh` 都会校验 `sid` 对应的会话存在、未撤销、未过期；任一失败返回 `401 登录状态已失效，请重新登录`。`GET /auth/sessions` 用来查看设备列表，`DELETE /auth/sessions/{id}` 只撤销一个会话，`revoke-others` 撤销其余会话。改密码、改角色仍会递增 `tokenVersion` 并同时撤销该用户全部会话，属于全局兜底；日常「某台设备丢了、单独踢掉」用会话接口。

**再认证（`POST /api/auth/verify-password`）**：请求体 `{ password, encrypted? }`，身份只取自 Access Token（不接受用户名，天然只能验自己）。成功返回的 `reauthToken` 默认 **5 分钟**有效（`auth.reauth.ttl_ms`），调用敏感接口时放进 `X-Reauth-Token` 请求头；它带 `purpose: "reauth"`，不能被当作 Access Token 或 Refresh Token 使用。密码失败按「用户 + IP」独立计数，不影响登录频控（见 [02 §再认证](02-auth-and-permissions.md#再认证敏感操作前验密)）。

### 1.3 用户 `/api/users`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| POST | `/api/users` | 公开 | `UserResponseDto` |
| GET | `/api/users` | MODERATOR+ | `Paginated<UserListItemDto>`（按层级过滤） |
| GET | `/api/users/me` | USER+ | `UserResponseDto` |
| PATCH | `/api/users/me/password` | USER+，且需 `X-Reauth-Token` | `{ message: string }` |
| GET | `/api/users/{id}/public` | 公开 | `{ id, username, bio, role, avatar: { path } \| null, avatarUrl }` |
| GET | `/api/users/{id}` | 本人或管理员+ | `UserResponseDto` |
| PATCH | `/api/users/{id}` | 本人或管理员+ | `UserResponseDto` |
| DELETE | `/api/users/{id}` | 本人或管理员+，且需 `X-Reauth-Token` | `{ message: string }` |
| PATCH | `/api/users/{id}/role` | MODERATOR+，且需 `X-Reauth-Token` | `UserResponseDto` |

- `PATCH /api/users/me/password` 现在只接收 `{ newPassword, encrypted? }`，**不再接收 `oldPassword`**；旧密码由 `POST /api/auth/verify-password` 先行验证，再把票据放进 `X-Reauth-Token`。
- 删除账号与修改角色同属敏感操作，也必须带 `X-Reauth-Token`；票据只能由当前登录账号本人签发，管理员删/改下级时验的是管理员自己的密码。

- `GET /api/users` 按调用者层级过滤：SUPER_ADMIN 看全部；ADMIN 看 MODERATOR/USER/GUEST；MODERATOR 只看 USER/GUEST，不再拿到 ADMIN/SUPER_ADMIN 的邮箱。按创建时间倒序、分页；支持可选 `cursor`，传了忽略 `page`，响应带 `nextCursor`。
- `PATCH /api/users/{id}` 的用户名/邮箱冲突返回 `409`（软删除用户仍占唯一索引）；`emailVerified` 只能由 ADMIN+ 修改，其他角色传入返回 `403`。
- 改密码、改角色会递增 `users.tokenVersion`，并撤销该用户全部未撤销会话；此前签发的 access / refresh / reauth token 立即失效（`401 登录状态已失效，请重新登录`）。
- `DELETE` 是软删除（写 `deletedAt`）；`CleanupService` 在保留期到期后硬删并移除图片与头像文件。

### 1.4 图片 `/api/images`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| POST | `/api/images` | USER+ | `{ message, image: ImageResponseDto }` |
| GET | `/api/images` | 公开 | `Paginated<ImageListItemDto>` |
| GET | `/api/images/my` | USER+ | `Paginated<MyImageListItemDto>` |
| GET | `/api/images/pending` | MODERATOR+ | `Paginated<PendingImageDto>` |
| POST | `/api/images/{id}/review` | MODERATOR+，自审受限（见 1.9） | `ImageResponseDto` |
| POST | `/api/images/{id}/modify` | 上传者本人 | `{ message, image: ImageResponseDto }` |
| GET | `/api/images/{id}` | 已过审公开 / 未过审见下 | `ImageResponseDto` |
| GET | `/api/images/{id}/thumbnail` | 同上 | 二进制 `image/webp` 或 `image/jpeg` |
| GET | `/api/images/{id}/sign` | 公开 | `{ downloadUrl, expiresInMs }` |
| GET | `/api/images/{id}/download` | 签名有效即可 | 原图二进制 |
| DELETE | `/api/images/{id}` | 上传者本人或管理员+ | `{ message }` |

- `GET /api/images` 默认只返回已过审图片；`?status=pending|approved|rejected` 需要 MODERATOR+，否则 `403`。
- `GET /api/images` 支持可选 `cursor`：传 `?cursor=<nextCursor>` 时忽略 `page`，响应多一个 `nextCursor`（`null` 表示没有更多）；`page`/`limit` 仍可用，非法 cursor 返回 `400 分页游标无效`。
- `GET /api/images/my` 与 `GET /api/images/pending` 同样支持 `cursor`，语义与 `GET /api/images` 一致；`my` 按上传时间倒序，`pending` 按上传时间升序（先来先审）。
- `GET /api/images/pending` 不包含已经进入整集评审（所在图集 `reviewStatus=pending|rejected`）的图片；这些图片在 `GET /api/album-reviews/pending` 里按图集统一审。
- 未过审图片（pending / rejected）只能由审核员及以上与上传者本人访问详情与缩略图，其他人一律 `403`。
- `GET /api/images/{id}/download` 先验 `signature` + `expires`，再按 `canPreview` 校验身份：已过审图片的签名谁都能用，未过审的只有在场身份是本人或 MODERATOR+ 才放行。
- `GET /api/images/{id}/sign` 对不存在的 id 返回 `404`；对「未过审且你不是本人/审核员」的图片返回 `403`——不会先给链接、下载时才失败。
- 响应里所有 `thumbnailUrl` 都是 `/api/images/{id}/thumbnail`，带全局前缀，可直接作为 `<img src>`。
- `ImageResponseDto` 含 `md5`（原图内容的 MD5，hex），`GET /api/images/{id}/download` 同时在响应头给出 `X-Content-MD5`，前端可以下载后自行比对做完整性校验。
- 图片接口既认 `authorization: Bearer <token>`，也认登录/刷新时下发的 `koharu_token` Cookie（`HttpOnly`、`SameSite=Lax`）。`<img>`、`<a download>` 这类浏览器原生的请求带不了自定义头，靠 Cookie 才能拿到「本人可见但未过审」的缩略图与原图；前后端不同源、Cookie 被 `SameSite` 拦掉时，可在这类 GET 图片地址上加 `?access_token=<token>` 兜底（Token 会进访问日志，仅建议用于图片流）。
- 带了凭证但已失效（过期/伪造/用户被删）时返回 `401 登录状态已失效，请重新登录`；完全不带凭证才按游客处理。这样前端不会把「Token 过期」误判成「权限不足」。
- 这三种携带方式在 `openapi.json` 里也落了地：`components.securitySchemes` 有 `bearer` 与 `koharu_token`（cookie）两套；缩略图 / 签名 / 下载三个图片流接口把 `?access_token=` 声明为可选 query 参数，且因为都允许游客访问，**不声明必选认证**；`GET /api/avatars/{userId}/pending/image` 必须登录，所以它的 `security` 是 `[{koharu_token}, {bearer}]`（二者之一）。
- 原图与缩略图在磁盘上是 AES-256-GCM 密文，由图库密码派生的密钥加密；接口返回的永远是解密后的明文（见 1.8 与 `1-architecture.md` 的「静态加密」）。

### 1.5 头像 `/api/avatars`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/avatars/pending` | MODERATOR+ | `Paginated<PendingAvatar>` |
| POST | `/api/avatars/{userId}` | 本人或管理员+ | `{ message, submission: { id, status, createdAt, imageUrl } }` |
| POST | `/api/avatars/{userId}/review` | MODERATOR+，自审受限（见 1.9） | `{ message, status, avatar }` |
| GET | `/api/avatars/{userId}/image` | 公开 | 二进制 |
| GET | `/api/avatars/{userId}/pending/image` | 本人 或 MODERATOR+ | 二进制 |
| GET | `/api/avatars/{userId}/submission` | 本人 或 MODERATOR+ | `{ submissionId, userId, status, rejectReason, createdAt, updatedAt }` |
| DELETE | `/api/avatars/{userId}` | 本人或管理员+ | `{ message }` |

`PendingAvatar`：`{ submissionId, userId, username, status, imageUrl, createdAt }`，其中 `imageUrl` 固定为 `/api/avatars/{userId}/pending/image`（本人与审核员都能取；提交接口的 `submission.imageUrl` 是同一路径，方便提交后立刻预览）。`GET /api/avatars/pending` 支持可选 `cursor`（按提交时间升序），响应带 `nextCursor`。

审核响应统一为：

```json
{ "message": "头像已通过审核", "status": "approved", "avatar": { "id": "…", "userId": "…", "createdAt": "…" } }
{ "message": "头像已拒绝并作废，已回退到上一个头像", "status": "rejected", "rejectReason": "头像包含违规内容", "avatar": null }
```

投稿行在通过/拒绝后都会保留：通过置 `approved`（文件成为当前头像），拒绝置 `rejected` 并写 `rejectReason`（文件已删）。`GET /api/avatars/{userId}/submission` 返回最近一次投稿的 `status` 与 `rejectReason`；没有投稿记录返回 `404`。

### 1.6 图集与标签 `/api/albums`、`/api/tags`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| POST | `/api/albums` | USER+ | `AlbumDetailDto` |
| GET | `/api/albums` | 公开 | `AlbumListDto` |
| GET | `/api/albums/search` | 公开 | `AlbumListDto` |
| GET | `/api/albums/favorites` | USER+ | `AlbumListDto`（我的收藏夹） |
| GET | `/api/albums/liked` | USER+ | `AlbumListDto`（我点赞的图集） |
| GET | `/api/albums/{id}` | 公开图集 / 私有见下 | `AlbumDetailDto` |
| PATCH | `/api/albums/{id}` | 本人或管理员+ | `AlbumDetailDto` |
| DELETE | `/api/albums/{id}` | 本人或管理员+ | `{ message }` |
| POST | `/api/albums/{id}/unlock` | ADMIN+ | `AlbumDetailDto` |
| POST | `/api/albums/{id}/images` | 本人或管理员+ | `AlbumDetailDto` |
| DELETE | `/api/albums/{id}/images` | 本人或管理员+ | `AlbumDetailDto` |
| POST | `/api/albums/{id}/like` | USER+ | `AlbumReactionDto` |
| DELETE | `/api/albums/{id}/like` | USER+ | `AlbumReactionDto` |
| POST | `/api/albums/{id}/favorite` | USER+ | `AlbumReactionDto` |
| DELETE | `/api/albums/{id}/favorite` | USER+ | `AlbumReactionDto` |
| POST | `/api/albums/{id}/reports` | USER+ | `{ message, report: AlbumReportItemDto }` |
| POST | `/api/albums/{id}/submit-review` | 本人 | `AlbumDetailDto` |
| POST | `/api/albums/{id}/review` | MODERATOR+，自审受限 | `{ message, approvedImages, rejectedImages, album: AlbumDetailDto }` |
| GET | `/api/tags` | 公开 | `Tag[]` |
| POST | `/api/tags` | MODERATOR+ | `Tag` |
| DELETE | `/api/tags/{id}` | ADMIN+ | `{ message }` |

- 列表与搜索对游客只返回 `visibility=public` 且 `reviewStatus` 不是 `pending` / `rejected` 的图集；登录用户额外看到自己创建的私有图集；**审核员及以上能看到全部图集**（含他人私有）。
- 私有、`pending`、`rejected` 图集详情对非本人、非审核员返回 `404`（不暴露存在性）。
- `AlbumDetailDto.images` 对非 staff、非本人的访问者只包含已过审图片。
- `AlbumSummaryDto.imageCount` 统计图集内全部归档图片（含待审 / 已驳回）；因此公开图集列表里的 `imageCount` 可能大于详情实际返回的图片数。
- 封面：`AlbumSummaryDto.coverImageId` 与 `AlbumDetailDto.coverImage` 是当前生效的封面。所有者（或管理员+）通过 `PATCH /api/albums/{id}` 的 `coverImageId` 指定，必须是该图集里的图片，传 `null` 清除；未指定、封面图被移出图集或被删除时，回退到图集内第一张**已过审**图片，没有可用图片为 `null`。`POST/DELETE /api/albums/{id}/images` 返回的 `AlbumDetailDto` 会立即反映新的封面。
- `POST /api/albums/{id}/images` 接受**已过审**图片，或**图集创建者自己的待审**图片；已拒绝的图片不可归档。归档待审图片会把 `none` / `approved` 的图集自动置为 `pending`，已驳回的图集仍需 `submit-review`。
- `GET /api/albums`、`/search`、`/favorites`、`/liked` 都支持可选游标：传 `?cursor=<nextCursor>` 时忽略 `page`，响应多一个 `nextCursor`（为 `null` 表示没有更多）；`page`/`limit` 仍可用。`/search` 按创建时间倒序，`/favorites`、`/liked` 按关系创建时间倒序。非法 cursor 返回 `400 分页游标无效`。
- 点赞与收藏都是幂等的：`POST` 已点赞/已收藏不会重复写入，`DELETE` 未点赞/未收藏也返回成功；响应统一为 `AlbumReactionDto`。
- `AlbumSummaryDto` / `AlbumDetailDto` 均返回 `likeCount`、`favoriteCount`、`likedByMe`、`favoritedByMe`；前两者直接读 `albums` 的冗余计数列，未登录时后两者为 `false`。
- `GET /api/albums/favorites`、`GET /api/albums/liked` 按关系创建时间倒序，当前用户已不可见（私有 / `pending` / `rejected` 且非本人）的图集不会出现在结果里。
- 私有图集只有本人与 staff 能点赞/收藏，其他人按不存在处理（`404`）。

### 1.6.1 图集举报 `/api/album-reports`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/album-reports` | MODERATOR+ | `AlbumReportListDto` |
| GET | `/api/album-reports/{id}` | MODERATOR+ | `AlbumReportItemDto` |
| POST | `/api/album-reports/{id}/verify` | MODERATOR+ | `{ message, report: AlbumReportItemDto }` |
| POST | `/api/album-reports/{id}/dismiss` | MODERATOR+ | `{ message, report: AlbumReportItemDto }` |

- `GET /api/album-reports` 支持 `?status=pending|verified|dismissed|resolved`，按提交时间倒序；支持可选 `cursor`，响应带 `nextCursor`。
- `POST /api/albums/{id}/reports` 的 body 为 `{ reason, detail?, imageId? }`；`imageId` 省略时举报整个图集，传入时必须是本图集内**已过审**的图片，否则 `400 图片不属于该图集` / `只能举报已过审图片`。响应与列表项都带 `imageId`（可为 `null`）。
- 举报人不能举报自己的图集（`400`）；同一用户对同一图集（`imageId` 为空）或同一张图片（`imageId` 相同）只能保留一条 `pending` / `verified` 举报（重复提交 `409`）。已经在 `pending` / `rejected` 的图集按不存在处理（`404`），不再接受新举报。
- `verify` 对**图集级举报**把举报置 `verified`，并把图集加入待评审名单（`reviewStatus=pending`）；若图集原本不在评审中，会重置本次修改机会（`reviewEditUsed=false`）、写 `reviewSubmittedAt` 并递增 `reviewRound`；已在评审中的图集不会重置修改机会。
- `verify` 对**图片级举报**只处理这张图：图集是 `rejected` 时图片维持原状态（举报仍置 `verified`，备注说明），否则把 `status=approved` 的图片改为 `pending`，进入 `GET /api/images/pending` 单图队列；**不会把图集置为 `pending`**。图片已在待审/已下架时同样视为已处理，消息会说明。
- `dismiss` 把举报置为 `dismissed`，图集与图片状态不变。
- `verify` / `dismiss` 对非 `pending` 举报返回 `409`；处理人写入 `handledBy` / `handledAt`，可选备注写入 `resolutionNote`。

### 1.6.2 待评审与整集评审

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/album-reviews/pending` | MODERATOR+ | `AlbumReviewListDto` |

- 待评审列表只包含 `reviewStatus=pending` 的图集，按 `reviewSubmittedAt` 升序；每项带 `images[]`（图集内全部图片，含 `status`，待审排前）、`pendingImageCount` 与已核实（`verified`）举报列表，审核台可直接在名单页展示图片。支持可选 `cursor`，响应带 `nextCursor`。
- `POST /api/albums/{id}/review` 的 body 为 `{ status: "approved" | "rejected", reason?, rejectImageIds?, imageDecisions? }`；整集驳回或逐张驳回待审图片时 `reason` 必填（≤255）；`rejectImageIds` 仅驳回时可用，必须是本图集内的图片 UUID，重复值会被 DTO 拒绝；其中只有已过审图片会被连带下架，待审/已驳回图片忽略。
- `imageDecisions` 为 `[{ id, status }]`，只对**待审**图片生效，未列出的待审图片沿用整集 `status`；传入非待审图片返回 `400`。它和 `rejectImageIds` 分工不同：前者决定待审图片，后者下架已过审图片。
- 一次调用会把图集内所有 `pending` 图片按整集结果或 `imageDecisions` 改为 `approved` / `rejected`，同时写入图集评审结果；所有未结举报随评审结束结案（`verified`→`resolved`，`pending`→`dismissed`）。批量更新带 `status=pending` 条件，并发下单图审核先落地的图片不会被覆盖，响应里的 `approvedImages` / `rejectedImages` 是本次实际改动的数量。
- 评审写操作在一个事务里完成（图集状态、待审图片、连带下架图片、举报结案），任一步失败整体回滚。
- 图集处于 `pending` / `rejected` 时对非所有者、非 MODERATOR+ 隐藏；评审通过后恢复可见，驳回则继续隐藏直到重新提交并通过。
- 自审限制：不能审核自己的图集；若待审图片中包含审核员自己上传的图片且未获自审赦免，返回 `403`。
- 图集被驳回后，所有者可在**未用过**本次修改机会时修改一次；已用过修改机会后修改返回 `403`，只能调 `submit-review` 重新提交。重新提交**会**重置 `reviewEditUsed`，新一轮重新获得一次修改机会；举报核实/归档待审图片重新进入评审时也会重置。

### 1.7 审计 `/api/audit-logs`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/audit-logs` | ADMIN+ | `Paginated<AuditLog>` |

支持 `actorId`、`action`、`from`、`to` 过滤，按 `createdAt` 倒序；支持可选 `cursor`，响应带 `nextCursor`。GET/HEAD/OPTIONS 请求不记录。

### 1.8 图库密钥 `/api/library`

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/library/status` | 公开 | `LibraryStatus` |
| POST | `/api/library/password` | ADMIN+ | `LibraryStatus`（含 `message`） |
| POST | `/api/library/unlock` | ADMIN+ | `LibraryStatus` |
| POST | `/api/library/recover` | SUPER_ADMIN + 再认证 | `LibraryStatus` + `message` |
| POST | `/api/library/password/force` | SUPER_ADMIN + 再认证 | `LibraryStatus` + `message` |
| POST | `/api/library/recovery-key` | SUPER_ADMIN + 再认证 | `{ recoveryKey, path, message }`（明文仅一次） |
| POST | `/api/library/reset` | SUPER_ADMIN + 再认证 | `LibraryStatus` + `message` |

`LibraryStatus`：`{ bootstrapped, unlocked, activeVersion, recoveryKeyConfigured, rotation: { status, total, done, error } }`。

- `unlocked=false` 时，缩略图、原图下载、图片上传都会返回 `503`，提示管理员先解锁。
- `POST /api/library/password` 的 body 是 `{ oldPassword, newPassword }`（新密码 8–128 字符）。成功后 `activeVersion` 加一，后台逐个把原图重新加密，期间服务照常读写。
- `POST /api/library/unlock` 的 body 是 `{ password }`。进程重启后若 `adminInfo/info.json` 里没有可用密码（例如被清掉或换了机器），用它手工解锁。
- `POST /api/library/recover` 的 body 是 `{ recoveryKey, newPassword }`。恢复密钥在初始化/改密码时写入 `adminInfo/library-recovery.key`，也可通过 `POST /api/library/recovery-key` 轮换；恢复只重新包裹数据密钥、不重加密图片文件，旧密码立即失效。
- `POST /api/library/password/force` 的 body 是 `{ newPassword }`。仅在图库已解锁时可用，不需要旧密码；改完后旧密码立即失效，但图片文件不会重新加密。
- `POST /api/library/reset` 的 body 是 `{ confirm: "RESET LIBRARY", newPassword, force? }`。图库已解锁时必须显式 `force: true`；重置会删除旧 `library_secrets`、生成新图库密码，并把全部图片标记为 `rejected`、清空缩略图路径。旧密文文件保留，但永远无法解密。
- 后四个接口都需要 `X-Reauth-Token`（`POST /api/auth/verify-password` 签发），且仅 `SUPER_ADMIN` 可用。
- 图库密码只有 `ADMIN` 及以上能改；密码本体只存在于 `adminInfo/info.json`（权限 `0600`），数据库里只有它的 bcrypt 哈希和「被密码包裹的数据密钥」。

### 1.9 自审赦免 `/api/review-exemptions`

「审核是他人复核」默认禁止审核自己上传的图片与提交的头像。`ADMIN` / `SUPER_ADMIN` 天然豁免（无需配置）；普通审核员需要由管理员显式加入赦免名单才能自审。

| 方法 | 路径 | 权限 | 成功响应 |
|---|---|---|---|
| GET | `/api/review-exemptions` | ADMIN+ | `{ data: ReviewExemptionItemDto[], total }` |
| POST | `/api/review-exemptions/{userId}` | ADMIN+ | `201` + `ReviewExemptionItemDto` |
| DELETE | `/api/review-exemptions/{userId}` | ADMIN+ | `{ message }` |

`ReviewExemptionItemDto`：`{ userId, username, role }`。

- 名单只包含**被显式授予**的审核员；`ADMIN` / `SUPER_ADMIN` 天然豁免，不会出现在列表里。
- `POST` 的 `{userId}` 是路径参数（UUID，格式非法直接 `400`）。目标不存在 → `404`；目标是 `ADMIN` 及以上 → `409`（本就豁免，无需加入）；目标角色是 `USER` / `GUEST`（没有审核权限）→ `400`；重复加入 → `409`。
- `DELETE` 目标为 `ADMIN` 及以上 → `400`（默认豁免，名单里不会有）；不在名单 → `404`。
- 加入/移出都会写审计日志，`action` 分别是 `POST /review-exemptions/:userId` 与 `DELETE /review-exemptions/:userId`。
- 豁免同时作用于图片审核与头像审核：`POST /api/images/{id}/review`、`POST /api/avatars/{userId}/review` 的自审 `403` 对名单内审核员失效。

---

## 2. 请求体

### 2.1 认证

| DTO | 字段 | 类型 | 约束 |
|---|---|---|---|
| `LoginDto` | `username` | string | 必填 |
| | `password` | string | 必填；`encrypted=true` 时是 RSA 密文的 base64 |
| | `encrypted` | boolean | 默认 `false` |
| `RefreshTokenDto` | `refreshToken` | string | 必填 |
| `VerifyPasswordDto` | `password` | string | 必填；`encrypted=true` 时是 RSA 密文的 base64 |
| | `encrypted` | boolean | 默认 `false` |

### 2.2 用户

| DTO | 字段 | 类型 | 约束 |
|---|---|---|---|
| `CreateUserDto` | `username` | string | 必填，2–50 |
| | `email` | string | 必填，邮箱格式 |
| | `password` | string | 必填，6–100（加密时长度单独校验） |
| | `bio` | string | 可选，≤500 |
| | `encrypted` | boolean | 默认 `false` |
| `UpdateUserDto` | `username` / `email` / `bio` | string | 全部可选 |
| | `emailVerified` | boolean | 可选；仅 ADMIN+ 可改，其他角色传了返回 `403` |
| `UpdateUserRoleDto` | `role` | enum | 必填，须在 `assignableRoles` 内 |
| `ChangePasswordDto` | `newPassword` | string | 必填，6–100 |
| | `encrypted` | boolean | 默认 `false` |

> `ChangePasswordDto` 已移除 `oldPassword`；旧密码由 `POST /api/auth/verify-password` 验证，请求另需 `X-Reauth-Token` 头。

### 2.3 图片

| DTO | 字段 | 类型 | 约束 |
|---|---|---|---|
| `ReviewImageDto` | `status` | enum | 必填，`approved` / `rejected` |
| | `reason` | string | `rejected` 时必填，≤255 |

`POST /api/images` 与 `POST /api/images/{id}/modify` 用 `multipart/form-data`，字段名 `file`。

### 2.4 头像

`POST /api/avatars/{userId}` 用 `multipart/form-data`，字段名 `file`。

| DTO | 字段 | 类型 | 约束 |
|---|---|---|---|
| `ReviewAvatarDto` | `status` | enum | 必填，`approved` / `rejected` |
| | `reason` | string | `rejected` 时必填，≤255 |

### 2.5 图集与标签

| DTO | 字段 | 类型 | 约束 |
|---|---|---|---|
| `CreateAlbumDto` | `title` | string | 必填，≤100 |
| | `description` | string | 可选，≤500 |
| | `visibility` | enum | 可选，`public` / `private`，默认 `public` |
| | `tags` | string[] | 可选，标签名必须已存在 |
| `UpdateAlbumDto` | `title` / `description` / `visibility` / `tags` | 同上 | 全部可选；`tags` 是**整体替换** |
| `UpdateAlbumImagesDto` | `imageIds` | uuid[] | 必填，非空且不重复；只能归档自己的已过审图片或自己的待审图片 |
| `CreateAlbumReportDto` | `reason` | string | 必填，1–500 |
| | `detail` | string | 可选，≤1000 |
| | `imageId` | uuid | 可选；省略时举报整个图集，传入时必须是本图集内图片 |
| `HandleAlbumReportDto` | `note` | string | 可选，≤500 |
| `ReviewAlbumDto` | `status` | enum | 必填，`approved` / `rejected` |
| | `reason` | string | `rejected` 时必填，≤255 |
| | `rejectImageIds` | uuid[] | 可选，仅驳回时可用；本图集内已过审图片，重复值拒绝 |
| | `imageDecisions` | `AlbumImageDecisionDto[]` | 可选；逐张决定**待审**图片的 `approved` / `rejected`，未列出的沿用整集 `status` |
| `CreateTagDto` | `name` | string | 必填，1–50，唯一 |

---

## 3. 响应结构

分页信封（所有列表接口）：

| 字段 | 类型 |
|---|---|
| `data` | `T[]` |
| `total` | number |
| `page` | number |
| `limit` | number |
| `totalPages` | number |
| `nextCursor` | `string \| null`（所有列表接口；传了 `cursor` 时必返） |

### 3.1 用户

| Schema | 字段 |
|---|---|
| `UserResponseDto` | `id`、`username`、`email`、`role`、`bio`、`emailVerified`、`reviewExempt`、`avatar`（`UserAvatarDto \| null`）、`createdAt`、`updatedAt`、`deletedAt`（**不含** `password` / `tokenVersion`） |
| `UserListItemDto` | `id`、`username`、`email`、`role`、`bio`、`emailVerified`、`avatar`、`avatarUrl`、`createdAt`（**无** `updatedAt` / `deletedAt` / `password` / `tokenVersion`） |
| `UserAvatarDto` | `id`、`path`、`userId`、`createdAt` |

### 3.2 图片

| Schema | 字段 |
|---|---|
| `ImageResponseDto` | `id`、`filename`、`thumbnailPath`、`thumbnailUrl`、`mimeType`、`size`、`width`、`height`、`userId`、`status`、`rejectReason`、`editCount`、`md5`、`createdAt`、`updatedAt` |
| `ImageListItemDto` | `id`、`filename`、`thumbnailPath`、`thumbnailUrl`、`mimeType`、`size`、`width`、`height`、`userId`、`status`、`createdAt` |
| `MyImageListItemDto` | `ImageListItemDto` + `rejectReason`、`archived` |
| `PendingImageDto` | `ImageListItemDto` + `username` |

「我上传的」额外给出 `archived`（是否已被归档进图集）与 `rejectReason`；待审队列额外给出 `username`（上传者），方便审核员判断来源。

> 详情与列表**不返回** `path`、`uploaderIp`、`reviewedBy`。`md5` 只在详情（`ImageResponseDto`）里给出，用于下载后做完整性校验；`GET /api/images/{id}/download` 另有同值的 `X-Content-MD5` 响应头。


### 3.3 图集

| Schema | 字段 |
|---|---|
| `AlbumOwnerDto` | `id`、`username` |
| `AlbumTagDto` | `id`、`name` |
| `AlbumSummaryDto` | `id`、`title`、`description`、`visibility`、`locked`、`ownerId`、`owner`、`tags`、`imageCount`、`likeCount`、`favoriteCount`、`likedByMe`、`favoritedByMe`、`reviewStatus`、`reviewEditUsed`、`reviewSubmittedAt`、`reviewRound`、`reviewedAt`、`reviewRejectReason`、`createdAt`、`updatedAt` |
| `AlbumDetailDto` | `id`、`title`、`description`、`visibility`、`locked`、`ownerId`、`owner`、`tags`、`images`、`likeCount`、`favoriteCount`、`likedByMe`、`favoritedByMe`、`reviewStatus`、`reviewEditUsed`、`reviewSubmittedAt`、`reviewRound`、`reviewedAt`、`reviewRejectReason`、`createdAt`、`updatedAt` |
| `AlbumImageDto` | `id`、`filename`、`thumbnailPath`、`thumbnailUrl`、`status` |
| `AlbumReactionDto` | `albumId`、`likeCount`、`favoriteCount`、`likedByMe`、`favoritedByMe` |

`likeCount` / `favoriteCount` 直接读 `albums` 的冗余列（点赞/收藏写操作在同一事务里增减），`imageCount` 统计图集内全部归档图片（含待审/已驳回），非 staff/非 owner 的详情只返回已过审图片，因此公开列表的 `imageCount` 可能大于详情 `images` 长度。
| `AlbumReportItemDto` | `id`、`albumId`、`imageId`、`album`（`{ id, title, visibility, reviewStatus, ownerId, ownerUsername }`）、`reporter`（`{ id, username } \| null`）、`reason`、`detail`、`status`、`handledBy`、`handledAt`、`resolutionNote`、`createdAt`、`updatedAt` |
| `AlbumReviewItemDto` | `AlbumSummaryDto` + `pendingImageCount`、`images[]`（`AlbumImageDto`，待审优先）、`reports[]`（`{ id, reason, detail, status, reporter, createdAt }`） |

### 3.4 其他

| Schema | 字段 |
|---|---|
| `Tag` | `id`、`name`、`createdAt` |
| `AuditLog` | `id`、`actorId`、`actorUsername`、`actorRole`、`action`、`method`、`path`、`statusCode`、`ip`、`userAgent`、`durationMs`、`detail`、`success`、`createdAt` |
| `ReviewExemptionItemDto` | `userId`、`username`、`role` |
| `SessionItemDto` | `id`、`userAgent`、`ip`、`createdAt`、`lastUsedAt`、`expiresAt`、`revoked`、`current` |

`action` 形如 `POST /images/:id/review`（路由模板，不是真实路径）；`detail` 目前只在登录时写入 `{ username }`。

---

## 4. 典型调用流程

### 4.1 加密登录

```bash
BASE=http://localhost:3000/api

# 1) 取公钥
curl -s $BASE/auth/public-key

# 2) 用公钥加密密码（Node 示例，RSA-OAEP + SHA-256）
node -e "
const crypto=require('crypto'),fs=require('fs');
const pub=fs.readFileSync('configs/rsa_public.pem','utf8');
const enc=crypto.publicEncrypt({key:pub,padding:crypto.constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from('123456')).toString('base64');
console.log(enc);"

# 3) 登录
curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"test1","password":"<上一步输出>","encrypted":true}'
```

### 4.2 上传 → 审核 → 公开可见

```bash
TOKEN=...            # 普通用户
MOD=...              # 审核员及以上

# 上传
curl -s -X POST $BASE/images -H "Authorization: Bearer $TOKEN" -F "file=@./cat.png"
# → { "message": "图片上传成功，等待审核", "image": { "id": "<IMG>", "status": "pending", … } }

# 审核员拿待审队列（先来先审）
curl -s $BASE/images/pending?page=1\&limit=20 -H "Authorization: Bearer $MOD"

# 通过审核
curl -s -X POST $BASE/images/<IMG>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' -d '{"status":"approved"}'

# 游客视角（无需任何 token）
curl -s $BASE/images/<IMG>
curl -s -o thumb.webp $BASE/images/<IMG>/thumbnail
curl -s $BASE/images/<IMG>/sign          # → { downloadUrl, expiresInMs }
curl -s -o cat.png "<downloadUrl>"
```

### 4.3 头像审核

```bash
curl -s $BASE/avatars/pending -H "Authorization: Bearer $MOD"
curl -s -o pending.jpg $BASE/avatars/<USER_ID>/pending/image -H "Authorization: Bearer $MOD"
curl -s -X POST $BASE/avatars/<USER_ID>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' -d '{"status":"rejected","reason":"请使用正面清晰照片"}'
```

### 4.4 点赞、收藏、举报与整集评审

```bash
TOKEN=...            # 普通用户
MOD=...              # 审核员及以上

# 点赞 / 收藏（幂等）
curl -s -X POST $BASE/albums/<ALBUM>/like -H "Authorization: Bearer $TOKEN"
curl -s -X POST $BASE/albums/<ALBUM>/favorite -H "Authorization: Bearer $TOKEN"

# 我的收藏夹 / 我点赞的
curl -s "$BASE/albums/favorites?page=1&limit=20" -H "Authorization: Bearer $TOKEN"
curl -s "$BASE/albums/liked" -H "Authorization: Bearer $TOKEN"

# 举报（不能举报自己的图集）
curl -s -X POST $BASE/albums/<ALBUM>/reports -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"reason":"疑似盗图","detail":"原图出处：…"}'

# 举报单张图片（imageId 必须是本图集内已过审图片）
curl -s -X POST $BASE/albums/<ALBUM>/reports -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"reason":"这张图违规","imageId":"<IMG>"}'

# 审核员查看并核实举报
curl -s "$BASE/album-reports?status=pending" -H "Authorization: Bearer $MOD"
curl -s -X POST $BASE/album-reports/<REPORT>/verify -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' -d '{"note":"已确认"}'

# 图片级举报核实后进入单图待审队列（不会把整集拉进评审）
curl -s "$BASE/images/pending?cursor=<NEXT>" -H "Authorization: Bearer $MOD"
curl -s -X POST $BASE/images/<IMG>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' -d '{"status":"rejected","reason":"违规内容"}'

# 图集进入待评审名单
curl -s "$BASE/album-reviews/pending" -H "Authorization: Bearer $MOD"

# 整集评审：一次处理图集内全部待审图片
curl -s -X POST $BASE/albums/<ALBUM>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' -d '{"status":"approved"}'

# 驳回图集，并连带下架两张已过审图片
curl -s -X POST $BASE/albums/<ALBUM>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' \
  -d '{"status":"rejected","reason":"包含违规内容","rejectImageIds":["<IMG1>","<IMG2>"]}'

# 逐张结论：整集通过，但其中一张待审图驳回（逐张驳回也必须给 reason）
curl -s -X POST $BASE/albums/<ALBUM>/review -H "Authorization: Bearer $MOD" \
  -H 'Content-Type: application/json' \
  -d '{"status":"approved","reason":"单张违规","imageDecisions":[{"id":"<IMG1>","status":"approved"},{"id":"<IMG2>","status":"rejected"}]}'
```

---

## 5. 分页与筛选

| 参数 | 类型 | 默认 | 范围 |
|---|---|---|---|
| `page` | number | 1 | ≥ 1 |
| `limit` | number | 20 | 1–100 |
| `cursor` | string | — | 所有列表接口；不透明字符串，传了就忽略 `page` |

`cursor` 取自上一页响应的 `nextCursor`；`nextCursor=null` 表示已到末页。覆盖 `GET /users`、`GET /images`、`GET /images/my`、`GET /images/pending`、`GET /albums`、`GET /albums/search`、`GET /albums/favorites`、`GET /albums/liked`、`GET /album-reviews/pending`、`GET /album-reports`、`GET /avatars/pending`、`GET /audit-logs`。游标是 base64url 编码的 `{createdAt,id}`（点赞/收藏用关系创建时间，待评审用 `reviewSubmittedAt`），客户端不要解析或构造；非法值返回 `400 分页游标无效`。响应里的 `page`/`total`/`totalPages` 仍按偏移语义填写，`total` 是全量计数。

```bash
# 我的待审图片
curl -s "$BASE/images/my?status=pending" -H "Authorization: Bearer $TOKEN"

# 通用状态筛选（需审核员及以上）
curl -s "$BASE/images?status=rejected&page=2&limit=50" -H "Authorization: Bearer $MOD"

# 图集搜索：关键词 + 标签（标签需全部命中），标签可重复传
curl -s "$BASE/albums/search?q=旅行&tags=风景&tags=人像"
```
