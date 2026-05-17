# Catalog Service — Nhận xét & Checklist nâng cấp (Category/Product/Inventory-ready)

## 1) Bối cảnh theo System Spec
- Catalog Service: **Category, Product, Variants, Full-text search/Inventory logic**
- Trong đồ án của bạn: cũng có consumer để xử lý **OrderCreated** và cập nhật **InventoryReserved / InventoryFailed**.

## 2) Những gì đang làm tốt
### API
- `/api/category` (categoryRouter)
- `/api/product` (productRouter)

### Validation & Permission
- Product create/update có Zod schema và check seller ownership / ADMIN.

### Event-driven (inventory reserve)
- Có `OrderCreatedListener`:
  - idempotency qua `InboxRepository.isEventProcessed(eventId)`
  - transactional stock decrement theo từng item
  - success ghi `outboxEvent` subject `InventoryReserved`
  - fail ghi `outboxEvent` subject `InventoryFailed`

### Correlation/Tracing (một phần)
- Listener có log `correlationId/eventId/orderId`.
- Product service truyền `correlationId` vào outbox payload (ProductCreated/Updated).

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Inventory event contract: payload cần chuẩn
Trong `OrderCreatedListener`:
- outboxPayload dùng `{ eventId: crypto.randomUUID(), type: Subjects.InventoryReserved, correlationId, orderId }`

**Rủi ro:**
- Spec mong event field thống nhất (ví dụ `subject`, `orderId`, `orderEventId`, `items`/`reservedItems` nếu downstream cần).
- `type` trong payload và `subject` trong outboxEvent đôi khi bị trộn (code đang set `outboxEvent.data.subject = Subjects.InventoryReserved`, nhưng payload lại set `type: Subjects.InventoryReserved`). Cần thống nhất naming để giảm lỗi consumer.

### (B) Error handling idempotency: vẫn cần rà soát reliability của outbox
- Trường hợp fail: code vẫn `markAsProcessed(eventId, this.subject, tx)` rồi ghi `InventoryFailed` outbox.
- Nếu BaseListener re-deliver, consumer sẽ skip và không publish lại `InventoryFailed` (đúng idempotency).
- Điểm cần kiểm tra thực tế: **worker outbox của catalog-service** có retry/backoff/DLQ để bảo đảm publish reliable không (hiện tại vẫn là polling `setInterval`).


### (C) Logging & typed Subjects
- listener dùng `subject: any = 'OrderCreated'` thay vì `Subjects.OrderCreated`.
- Điều này dễ gây mismatch khi hệ thống subscribe theo subject constant.

### (D) ProductRepository.updateProduct có “hack upsert variant không có id”
- `upsert where: { id: variant.id || 'new-uuid-that-does-not-exist' }`

**Rủi ro:**
- Prisma upsert yêu cầu duy nhất theo unique field; việc hardcode id có thể tạo hành vi khó dự đoán.
- Nên tách: nếu `variant.id` có -> upsert; nếu không -> create.

### (E) Full-text search (optional)
- `findProducts` chỉ dùng `name contains` (không phải full-text search theo spec).

## 4) Checklist nâng cấp (NFR + thực tế)
### 4.1 Reliability/Idempotency/Outbox
- [ ] Chuẩn hóa event contract: thống nhất field payload:
  - dùng `eventId` duy nhất
  - dùng trường `subject`/`type` thống nhất (chọn 1)
  - thêm `occurredAt/version`
- [ ] Đổi `subject: any = 'OrderCreated'` -> dùng `Subjects.OrderCreated` từ `@teleshop/common`.
- [ ] Kiểm tra `outboxEvent` worker của catalog-service: có retry/DLQ/backoff chưa (nếu hiện tại giống auth-service thì bổ sung).

### 4.2 Data integrity
- [ ] Refactor `updateProduct` để xử lý variants:
  - `variant.id` có: update/upsert
  - `variant.id` không có: create variant mới
- [ ] Xác định cách xử lý xóa variant:
  - hiện deleteMany phần tử không nằm trong incoming ids

### 4.3 Performance
- [ ] `findProducts` sorting theo `variants: { _count: sortOrder }` là bất thường (sortOrder không khớp input kỳ vọng). Nếu là lỗi typing runtime cần fix.
- [ ] Search: cân nhắc dùng Postgres full-text index (document cách làm) hoặc ít nhất mô tả giới hạn.

### 4.4 Observability
- [ ] Thay console/pino không nhất quán (code đang pino tốt).
- [ ] Log theo correlationId cho tất cả path error/success.

## 5) File liên quan
- `catalog-service/src/events/listeners/order-created-listener.ts`
- `catalog-service/src/modules/product/product.service.ts`
- `catalog-service/src/modules/product/product.repository.ts`
- `catalog-service/src/modules/category/*`
- `catalog-service/src/workers/outbox.worker.ts`

## 6) Smoke test đề xuất
- [ ] Create product -> ProductCreated outbox được publish
- [ ] OrderCreated event -> variant stock giảm đúng và InventoryReserved được publish
- [ ] OrderCreated với số lượng vượt stock -> InventoryFailed được publish và stock không giảm
- [ ] Update product variants:
  - có id -> update
  - không id -> create
  - loại variant cũ -> deleteMany đúng

