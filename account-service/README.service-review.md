# Account Service — Nhận xét & Checklist nâng cấp (User profile, Address, Idempotent event)

## 1) Bối cảnh theo System Spec
- Service: **Account Service** (quản lý người dùng admin + hồ sơ + địa chỉ + membership/ban)
- Kiến trúc: event-driven + **idempotency** cho consumer
- Yêu cầu NFR nổi bật:
  - **Reliability** (consumer idempotent)
  - **Security** (requireAuth)
  - **Interoperability** (event payload contracts ổn định)
  - **Maintainability** (tách layer controller/service/repository rõ ràng)

## 2) Những gì đang làm tốt
### API (đang triển khai)
- Áp dụng auth middleware toàn router: `router.use(requireAuthMw)`
- Routes:
  - `GET /api/account/profile/me`
  - `PUT /api/account/profile/me`
  - `POST /api/account/addresses`
  - `PUT /api/account/addresses/:id`
  - `DELETE /api/account/addresses/:id`

### Validation
- Dùng Zod schema ở `account.schema.ts` + `validateZod`.

### Domain logic
- `AccountService` có logic đảm bảo:
  - chỉ 1 địa chỉ default
  - không xóa default address
  - update address phải thuộc về user profile

### Event-driven (UserRegistered)
- `UserRegisteredListener` lắng nghe `Subjects.UserRegistered` và tạo profile từ event.
- `AccountRepository.createProfileFromEvent` có cơ chế idempotency bằng ledger `processedEvent` theo `eventId`.

## 3) Vấn đề / Thiếu sót quan trọng cần sửa
### (A) Phạm vi FR chưa đủ theo spec
System Spec nêu Account Service gồm:
- membership
- ban/unban
- admin CRUD & actions

Trong code hiện chỉ thấy:
- profile + address

**Hệ quả:** có thể bị thiếu điểm functional nếu giảng viên yêu cầu đủ FR.

> Nếu bạn đã làm membership/ban trong branch khác hoặc chưa triển khai, cần document rõ phạm vi làm được và kế hoạch hoàn thiện.

### (B) Event contract & error handling
- `UserRegisteredListener` hiện dùng `console.log`.
- Không thấy cơ chế bắt lỗi/retry rõ trong listener (có thể BaseListener xử lý, nhưng nên bảo đảm).
- payload event dùng `data.id` nhưng trong handler dùng `data.userId/data.email` và `eventId: data.id` => đảm bảo event payload có `id` là đúng contract.

### (C) Idempotency ledger — cần kiểm tra schema unique constraint
- Repository check `processedEvent.findUnique({ where: { eventId }})`.
- Cần đảm bảo trong Prisma schema `processedEvent.eventId` là unique (để findUnique hoạt động đúng nghĩa idempotency).

### (D) Interoperability/RBAC
- `requireAuth` đang lấy `req.currentUser`.
- Cần đảm bảo Auth Service và middleware dùng cùng cách “attach user” (đặc biệt role fields).

## 4) Checklist nâng cấp để đáp ứng yêu cầu môn học
### 4.1 Functional completeness
- [ ] Nếu cần đủ spec: thêm các module cho:
  - membership: CRUD/update points/tiers (hoặc ít nhất endpoints + data model)
  - ban/unban: endpoint admin + logic từ event hoặc direct command
  - admin xem danh sách/báo cáo người dùng

### 4.2 Reliability — idempotency & error paths
- [ ] Kiểm tra và đảm bảo `processedEvent(eventId)` là unique index.
- [ ] Thêm logging structured ở listener:
  - `eventId`, `subject`, `queueGroupName`
- [ ] Xử lý lỗi DB rõ ràng:
  - Nếu createProfile fail do transient => throw để retry
  - Nếu do payload invalid => mark/skip (tùy BaseListener)

### 4.3 Observability & manageability
- [ ] Thay `console.log` -> pino logger.
- [ ] Thêm audit log (nếu muốn đồng bộ với auth-service):
  - profile created/duplicate ignored

### 4.4 Security
- [ ] Đảm bảo validate address ownership:
  - hiện đã làm `address.profileId !== profile.id` => đúng.
- [ ] Thêm guard role (nếu có admin routes): hiện router toàn requireAuth, nhưng chưa thấy role-based.

## 5) Các file liên quan
- `account-service/src/events/listeners/user-registered-listener.ts`
- `account-service/src/modules/account/*`
- `account-service/src/events/*` (nếu có nhiều listener khác)
- `account-service/prisma/schema.prisma` (kiểm tra `processedEvent` unique)

## 6) Kế hoạch test smoke
- [ ] Signup -> account-service tạo profile
- [ ] Re-deliver event `UserRegistered` -> không tạo duplicate profile (idempotency)
- [ ] Update address default:
  - đặt default mới -> địa chỉ cũ bị unset
  - cố gắng unset default nếu không có địa chỉ khác -> trả lỗi đúng

