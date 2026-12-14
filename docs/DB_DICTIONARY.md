# Từ điển dữ liệu MovieX

31 bảng nghiệp vụ, 51 khóa ngoại. Không tính _prisma_migrations.

Sinh từ schema bằng npm run db:docs. Dấu ? cho phép NULL. Mọi FK dùng RESTRICT cả khi xóa và đổi khóa. MySQL tự thêm chỉ mục hỗ trợ FK còn thiếu. Các chỉ mục liệt kê bên dưới là khai báo Prisma.

Ưu tiên deletedAt cho nội dung, tài khoản và tương tác có xóa mềm. Giữ lịch sử, sự kiện và audit. Thu hồi phiên bằng revokedAt, tiêu thụ token bằng usedAt. Xóa liên kết hoặc dữ liệu cá nhân chỉ qua thao tác được phân quyền. Không xóa dây chuyền.

CHECK trong migration yêu cầu điểm 1–10, IMDb 0–10, thời lượng dương, tiến độ trong phạm vi, cửa sổ banner hợp lệ, tài nguyên công khai đúng loại và số mùa/tập theo kind. Giờ UTC, thời lượng tính bằng giây, sizeBytes tính bằng byte. storageKey là khóa nội bộ. Không lưu mật khẩu, token hoặc dữ liệu nhị phân nguyên bản.

## Enum

**Role** — USER, ADMIN

**AccountState** — ACTIVE, LOCKED, DEACTIVATED

**Kind** — MOVIE, TV_SERIES

**ReleaseStatus** — UPCOMING, ONGOING, COMPLETED

**PublishState** — DRAFT, PUBLISHED

**CreditRole** — ACTOR, DIRECTOR, WRITER, PRODUCER, CREW

**AssetKind** — AVATAR, POSTER, BACKDROP, PORTRAIT, TRAILER, VIDEO, SUBTITLE, THUMBNAIL, BANNER, LOGO, FAVICON

**MediaState** — PENDING, PROCESSING, READY, FAILED, CANCELLED

**SourceType** — MP4, HLS_MASTER, HLS_VARIANT

**ReportState** — PENDING, PROCESSING, RESOLVED, REJECTED

**ReportType** — PLAYBACK, SUBTITLE, METADATA, ABUSE, OTHER

**NoticeState** — DRAFT, SCHEDULED, SENDING, SENT, FAILED, CANCELLED

**Audience** — ALL, SELECTED, BOOKMARKS

**NoticeType** — BROADCAST, RELEASE, REPLY

**DeliveryState** — PENDING, DELIVERED, FAILED

**SettingKey** — SITE_NAME, LOGO, FAVICON, CONTACT_EMAIL, COMMENTS_ENABLED, VIDEO, PRIVACY, TERMS, MAINTENANCE

**RequestState** — PENDING, COMPLETED, FAILED

## User

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| historyRevision | Int | @default(0) @db.UnsignedInt |
| id | String | @id @default(cuid()) @db.VarChar(36) |
| email | String | @unique @db.VarChar(254) |
| passwordHash | String |  |
| displayName | String |  |
| role | Role | @default(USER) |
| state | AccountState | @default(ACTIVE) |
| verifiedAt | DateTime? |  |
| lockedAt | DateTime? |  |
| avatarId | String? | @db.VarChar(36) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (avatarId) → MediaAsset(id)

- @@index([role, state, deletedAt])

- @@index([createdAt])

## RefreshSession

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| userId | String | @db.VarChar(36) |
| tokenHash | String | @unique @db.Char(64) |
| familyId | String |  |
| expiresAt | DateTime |  |
| rotatedAt | DateTime? |  |
| revokedAt | DateTime? |  |
| lastUsedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |

- FK (userId) → User(id)

- @@index([userId, revokedAt, expiresAt])

- @@index([familyId])

## EmailVerificationToken

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| userId | String | @db.VarChar(36) |
| tokenHash | String | @unique @db.Char(64) |
| expiresAt | DateTime |  |
| usedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |

- FK (userId) → User(id)

- @@index([userId, expiresAt])

## PasswordResetToken

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| userId | String | @db.VarChar(36) |
| tokenHash | String | @unique @db.Char(64) |
| expiresAt | DateTime |  |
| usedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |

- FK (userId) → User(id)

- @@index([userId, expiresAt])

## NotificationPreference

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| userId | String | @db.VarChar(36) |
| releases | Boolean | @default(true) |
| replies | Boolean | @default(true) |
| broadcasts | Boolean | @default(true) |
| updatedAt | DateTime | @updatedAt |

- FK (userId) → User(id)

- @@id([userId])

## Movie

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| slug | String | @unique |
| title | String |  |
| originalTitle | String? |  |
| synopsis | String | @db.Text |
| kind | Kind |  |
| releaseYear | Int |  |
| releaseDate | DateTime? | @db.Date |
| durationSeconds | Int? |  |
| language | String |  |
| ageRating | String |  |
| quality | String? |  |
| releaseStatus | ReleaseStatus | @default(UPCOMING) |
| featured | Boolean | @default(false) |
| imdbId | String? |  |
| imdbScore | Decimal? | @db.Decimal(3, 1) |
| posterId | String? | @db.VarChar(36) |
| backdropId | String? | @db.VarChar(36) |
| trailerId | String? | @db.VarChar(36) |
| publishState | PublishState | @default(DRAFT) |
| publishedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (posterId) → MediaAsset(id)

- FK (backdropId) → MediaAsset(id)

- FK (trailerId) → MediaAsset(id)

- @@unique([id, kind])

- @@index([publishState, deletedAt, publishedAt, id])

- @@index([kind, releaseYear, releaseStatus])

- @@index([title])

- @@index([originalTitle])

- @@index([quality])

## Genre

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| name | String | @unique |
| slug | String | @unique |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

## MovieGenre

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| movieId | String | @db.VarChar(36) |
| genreId | String | @db.VarChar(36) |

- FK (movieId) → Movie(id)

- FK (genreId) → Genre(id)

- @@id([movieId, genreId])

- @@index([genreId, movieId])

## Country

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| name | String | @unique |
| slug | String | @unique |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

## MovieCountry

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| movieId | String | @db.VarChar(36) |
| countryId | String | @db.VarChar(36) |

- FK (movieId) → Movie(id)

- FK (countryId) → Country(id)

- @@id([movieId, countryId])

- @@index([countryId, movieId])

## Person

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| name | String |  |
| bio | String? | @db.Text |
| birthDate | DateTime? | @db.Date |
| nationalityId | String? | @db.VarChar(36) |
| imageId | String? | @db.VarChar(36) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (nationalityId) → Country(id)

- FK (imageId) → MediaAsset(id)

- @@index([name])

## Credit

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| movieId | String | @db.VarChar(36) |
| personId | String | @db.VarChar(36) |
| role | CreditRole |  |
| characterName | String | @default("") @db.VarChar(100) |
| position | Int | @default(0) |

- FK (movieId) → Movie(id)

- FK (personId) → Person(id)

- @@id([movieId, personId, role, characterName])

- @@index([personId, role])

## Season

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| kind | Kind |  |
| movieId | String | @db.VarChar(36) |
| number | Int |  |
| title | String |  |
| publishState | PublishState | @default(DRAFT) |
| publishedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (movieId, kind) → Movie(id, kind)

- @@unique([movieId, number])

- @@unique([id, kind])

## Episode

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| kind | Kind |  |
| seasonId | String | @db.VarChar(36) |
| number | Int |  |
| title | String |  |
| synopsis | String? | @db.Text |
| durationSeconds | Int? |  |
| airDate | DateTime? | @db.Date |
| thumbnailId | String? | @db.VarChar(36) |
| publishState | PublishState | @default(DRAFT) |
| publishedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (seasonId, kind) → Season(id, kind)

- FK (thumbnailId) → MediaAsset(id)

- @@unique([seasonId, number])

- @@index([publishState, deletedAt, airDate])

## MediaAsset

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| kind | AssetKind |  |
| storageKey | String | @unique |
| mime | String |  |
| sizeBytes | BigInt | @db.UnsignedBigInt |
| checksum | String? |  |
| isPublic | Boolean | @default(false) |
| state | MediaState | @default(PENDING) |
| uploadedById | String? | @db.VarChar(36) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (uploadedById) → User(id)

- @@index([kind, state])

## VideoSource

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| episodeId | String | @db.VarChar(36) |
| assetId | String | @db.VarChar(36) |
| type | SourceType |  |
| variant | String |  |
| height | Int? |  |
| bitrate | Int? |  |
| state | MediaState | @default(PENDING) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (episodeId) → Episode(id)

- FK (assetId) → MediaAsset(id)

- @@unique([episodeId, type, variant])

## Subtitle

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| episodeId | String | @db.VarChar(36) |
| assetId | String | @db.VarChar(36) |
| language | String |  |
| label | String |  |
| state | MediaState | @default(PENDING) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (episodeId) → Episode(id)

- FK (assetId) → MediaAsset(id)

- @@unique([episodeId, language, label])

## TranscodeJob

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| idempotencyKey | String | @unique |
| episodeId | String | @db.VarChar(36) |
| inputId | String | @db.VarChar(36) |
| state | MediaState | @default(PENDING) |
| attempts | Int | @default(0) |
| progress | Int | @default(0) @db.UnsignedTinyInt |
| probe | Json? |  |
| startedAt | DateTime? |  |
| finishedAt | DateTime? |  |
| errorCode | String? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (episodeId) → Episode(id)

- FK (inputId) → MediaAsset(id)

- @@index([state, createdAt])

## Bookmark

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| userId | String | @db.VarChar(36) |
| movieId | String | @db.VarChar(36) |
| createdAt | DateTime | @default(now()) |

- FK (userId) → User(id)

- FK (movieId) → Movie(id)

- @@id([userId, movieId])

- @@index([userId, createdAt])

## WatchHistory

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| revision | Int | @default(0) @db.UnsignedInt |
| userId | String | @db.VarChar(36) |
| episodeId | String | @db.VarChar(36) |
| seconds | Int |  |
| durationSeconds | Int |  |
| percent | Decimal | @db.Decimal(5, 2) |
| completed | Boolean | @default(false) |
| lastWatchedAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (userId) → User(id)

- FK (episodeId) → Episode(id)

- @@id([userId, episodeId])

- @@index([userId, lastWatchedAt])

## Rating

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| userId | String | @db.VarChar(36) |
| movieId | String | @db.VarChar(36) |
| score | Int | @db.UnsignedTinyInt |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (userId) → User(id)

- FK (movieId) → Movie(id)

- @@id([userId, movieId])

- @@index([movieId, deletedAt, score])

## Comment

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| userId | String | @db.VarChar(36) |
| movieId | String | @db.VarChar(36) |
| parentId | String? | @db.VarChar(36) |
| body | String | @db.Text |
| hiddenAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (userId) → User(id)

- FK (movieId) → Movie(id)

- FK (parentId, movieId) → Comment(id, movieId)

- @@unique([id, movieId])

- @@index([movieId, deletedAt, createdAt])

## CommentReport

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| commentId | String | @db.VarChar(36) |
| reporterId | String | @db.VarChar(36) |
| assigneeId | String? | @db.VarChar(36) |
| type | ReportType |  |
| state | ReportState | @default(PENDING) |
| description | String | @db.Text |
| adminNote | String? | @db.Text |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (commentId) → Comment(id)

- FK (reporterId) → User(id)

- FK (assigneeId) → User(id)

- @@index([state, createdAt])

- @@index([assigneeId, state])

- @@index([reporterId, commentId, type, state])

## MovieReport

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| movieId | String | @db.VarChar(36) |
| reporterId | String | @db.VarChar(36) |
| assigneeId | String? | @db.VarChar(36) |
| type | ReportType |  |
| state | ReportState | @default(PENDING) |
| description | String | @db.Text |
| adminNote | String? | @db.Text |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (movieId) → Movie(id)

- FK (reporterId) → User(id)

- FK (assigneeId) → User(id)

- @@index([state, createdAt])

- @@index([assigneeId, state])

- @@index([reporterId, movieId, type, state])

## Banner

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| movieId | String | @db.VarChar(36) |
| assetId | String? | @db.VarChar(36) |
| title | String |  |
| description | String? | @db.Text |
| position | Int |  |
| enabled | Boolean | @default(false) |
| activeFrom | DateTime |  |
| activeTo | DateTime? |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |
| deletedAt | DateTime? |  |

- FK (movieId) → Movie(id)

- FK (assetId) → MediaAsset(id)

- @@index([enabled, activeFrom, activeTo, position])

## Notification

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| idempotencyKey | String | @unique |
| type | NoticeType |  |
| audience | Audience |  |
| title | String |  |
| body | String | @db.Text |
| state | NoticeState | @default(DRAFT) |
| scheduledAt | DateTime? |  |
| sentAt | DateTime? |  |
| attempts | Int | @default(0) |
| movieId | String? | @db.VarChar(36) |
| authorId | String? | @db.VarChar(36) |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (movieId) → Movie(id)

- FK (authorId) → User(id)

- @@index([state, scheduledAt])

## UserNotification

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| userId | String | @db.VarChar(36) |
| notificationId | String | @db.VarChar(36) |
| state | DeliveryState | @default(PENDING) |
| deliveredAt | DateTime? |  |
| readAt | DateTime? |  |
| deletedAt | DateTime? |  |
| createdAt | DateTime | @default(now()) |

- FK (userId) → User(id)

- FK (notificationId) → Notification(id)

- @@id([userId, notificationId])

- @@index([userId, deletedAt, readAt, createdAt])

## MovieViewEvent

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| sessionId | String | @db.VarChar(36) |
| episodeId | String | @db.VarChar(36) |
| bucket | Int | @db.UnsignedInt |
| createdAt | DateTime | @default(now()) |

- FK (sessionId) → RefreshSession(id)

- FK (episodeId) → Episode(id)

- @@unique([sessionId, episodeId, bucket])

- @@index([createdAt, episodeId])

## AuditLog

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| actorId | String? | @db.VarChar(36) |
| action | String |  |
| targetType | String |  |
| targetId | String |  |
| metadata | Json? |  |
| createdAt | DateTime | @default(now()) |

- FK (actorId) → User(id)

- @@index([actorId, createdAt])

- @@index([targetType, targetId])

- @@index([createdAt])

## SystemSetting

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| key | SettingKey | @id |
| value | Json |  |
| updatedAt | DateTime | @updatedAt |

## IdempotencyRequest

| Trường | Kiểu | Thuộc tính |
|---|---|---|
| id | String | @id @default(cuid()) @db.VarChar(36) |
| userId | String | @db.VarChar(36) |
| operation | String |  |
| idempotencyKey | String | @unique |
| payloadHash | String | @db.Char(64) |
| state | RequestState | @default(PENDING) |
| resourceId | String? |  |
| expiresAt | DateTime |  |
| createdAt | DateTime | @default(now()) |
| updatedAt | DateTime | @updatedAt |

- FK (userId) → User(id)

- @@index([expiresAt])
