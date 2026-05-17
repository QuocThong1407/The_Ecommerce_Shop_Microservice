# Auth Service — Nhận xét & Checklist nâng cấp (Auth + Event-driven + Outbox)

## 1) Bối cảnh theo System Spec
- Service: **Auth Service** (xác thực, JWT, hash password, refresh token)
- Yêu cầu NFR nổi bật:
  - **Security** (JWT secret, cookie, refresh token)
  - **Reliability** (outbox, retry)
  - **Observability** (correlation id, structured logs)
  - **Idempotency/consumer safety** (giảm duplicate event)

## 2) Những gì đang làm tốt
### API
- `POST /api/auth/signup`
- `POST /api/auth/signin`
- `POST /api/auth/refresh-token`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `POST /api/auth/change-password`
- `GET /api/auth/currentuser`
- `POST /api/auth/signout`

### Validation & error
- Dùng **Zod** + `validateZod` để validate request payload.
- `asyncHandler`/`errorHandler` từ `@teleshop/common` giúp chuẩn hóa lỗi.

### Correlation
- Có `correlationId` middleware và controller truyền vào `AuthService.signup` để ghi vào outbox payload.

### Outbox pattern (đang có)
- `outboxEvent` trong Prisma schema với trạng thái `PENDING/PUBLISHED/FAILED`.
- Worker `outbox.worker.ts` polling DB và publish RabbitMQ.

## 3) Vấn đề / Thiếu sót quan trọng cần sửa
### (A) Forgot/Reset password: đã implement, nhưng cần kiểm tra tính đầy đủ theo yêu cầu thực tế
- Đã có tạo **reset token + hash (sha256)**, lưu DB và tạo **outbox event** `Subjects.UserPasswordResetRequested`.
- `resetPassword` đã validate token theo hash + `expiresAt`, cập nhật password và xóa token đã dùng.

**Hệ quả trước đây (đã được khắc phục):**
- Flow “quên mật khẩu / reset mật khẩu” có thể hoạt động thực tế hơn.

### (B) Outbox worker: vẫn dùng polling `setInterval`, cần nâng cấp thêm Reliability/Observability
- Worker vẫn polling `outboxEvent` định kỳ.
- Có cơ chế tránh overlap bằng `isProcessing` (giảm rủi ro chồng job).
- Cần thêm/đảm bảo:
  - retry/backoff cho publish thất bại
  - log structured có `eventId/subject/correlationId` từ payload
  - chiến lược batch + không bỏ sót event.

### (C) Refresh token security: đã nâng cấp lưu hash, nhưng kiểm tra contract response
- `generateAuthTokens()` hiện lưu **hashed refresh token** trong DB và trả về **plain refresh token** cho client lần đầu.
- Cần đảm bảo các nơi khác (refresh endpoint) dùng cùng format (hiện code refresh đang hash input để lookup).

### (D) Correlation/Trace
- Signup event payload có `correlationId`.
- Cần đảm bảo audit logs và worker logs đều chứa correlationId/eventId để trace xuyên suốt.

### (E) Cookie-session dùng `signed:false`
- Cần audit thêm về rủi ro và lý do thiết kế; cân nhắc nâng cấp cấu hình cookie-session theo môi trường.

## 4) Checklist nâng cấp để đáp ứng yêu cầu môn học (NFR + thực tế)
### 4.1 Functional completeness
- [ ] Hoàn thiện **forgotPassword**:
  - [ ] Sinh reset token (random), lưu **hashed token** + `expiresAt` vào DB
  - [ ] Tạo audit log + lý do (success/failure nếu muốn)
  - [ ] Publish event tới Notification (hoặc ít nhất lưu event để worker gửi)
- [ ] Hoàn thiện **resetPassword**:
  - [ ] Validate token tồn tại + chưa hết hạn + chưa bị dùng
  - [ ] Hash password mới và cập nhật user
  - [ ] Revoke/reset token đã dùng (set usedAt)
  - [ ] Audit log

> Nếu bạn chưa làm Notification service thì vẫn nên: publish một event “PasswordResetRequested/Completed” để thể hiện event-driven.

### 4.2 Reliability/Manageability — Outbox worker
- [ ] Thay `setInterval` bằng vòng lặp job có cơ chế lock (ví dụ: biến mutex trong process) để tránh overlap.
- [ ] Thêm retry theo strategy:
  - RabbitMQ error: retry/backoff (vd exponential)
  - Payload/serialization error: mark FAILED ngay.
- [ ] Thêm giới hạn batch publish (ví dụ `take: 20`, nhưng worker cũng nên publish tối đa N/event cycle).
- [ ] Log structured:
  - `eventId`, `subject`, `status`, `correlationId` (lấy từ payload nếu có), `attempt`.

### 4.3 Security
- [ ] Lưu **hashed refresh token** thay vì plain token.
- [ ] Cân nhắc cấu hình cookie-session `signed: true` (nếu phù hợp setup) và tăng cường `secure/httpOnly/sameSite` theo môi trường.
- [ ] Rate limit (ít nhất nêu trong docs nếu chưa implement): signup/signin/refresh-token.

### 4.4 Observability
- [ ] Chuẩn hóa audit log actions theo enum/action catalogue.
- [ ] Đồng bộ correlationId:
  - [ ] AuthService audit log có correlationId
  - [ ] Worker log cũng có correlationId/eventId

## 5) Các file liên quan (để triển khai)
- `auth-service/src/modules/auth/auth.service.ts`
- `auth-service/src/workers/outbox.worker.ts`
- `auth-service/prisma/schema.prisma` (thêm models cho reset token / hashed refresh token nếu cần)
- (nếu bạn dùng event) `auth-service/src/events/publishers/*`

## 6) Kế hoạch test smoke
- [ ] Signup -> account-service tạo profile qua event
- [ ] Forgot password -> DB có reset token, event được enqueue/publish
- [ ] Reset password -> token hết hạn/used không cho reset lại
- [ ] Refresh token -> token cũ bị revoke, token mới hoạt động

