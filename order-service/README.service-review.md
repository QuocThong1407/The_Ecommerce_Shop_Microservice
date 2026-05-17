# Order Service — Nhận xét & Checklist nâng cấp (Saga, lifecycle, OCC, Outbox)

## 1) Bối cảnh theo System Spec
- Order Service responsibilities:
  - checkout/order lifecycle
  - cancellation/returns
  - saga orchestrator (hoặc saga-based state machine)
- Events theo spec:
  - `OrderCreated`, `InventoryReserved/Failed` (Product), `PaymentSucceeded/Failed` (Payment)
  - `OrderCancelled` (release inventory) and payment refund path
  - return flow (ReturnApproved/Returned/Refunded)

## 2) Những gì đang làm tốt
### API
- Router có:
  - `POST /api/orders/` (create)
  - `GET /api/orders/` (list)
  - `GET /api/orders/:id`
  - `POST /api/orders/:id/cancel`
  - `POST /api/orders/:id/return`

### Saga initializer + integrations
- `OrderService.createOrder`:
  - gọi Catalog Service `validate-prices` để chống price tampering
  - gọi Promotion Service reserve coupon
  - tạo order PENDING và outbox event `OrderCreated`

### Reliability
- `OrderRepository.updateOrderStatus` có OCC (optimistic concurrency) thông qua `version` trong update where clause.

### Event-driven consumers
- `InventoryReservedListener`: nếu order PENDING thì chuyển sang `AWAITING_PAYMENT`.
- `PaymentCompletedListener`: nếu order `AWAITING_PAYMENT` thì chuyển sang `PROCESSING`.

### Outbox worker
- `outbox.worker.ts` (order-service): dynamic publisher theo subject, mark published/failed.

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Saga “state machine” chưa đủ nhánh
- Có consumer cho InventoryReserved và PaymentCompleted.
- Nhưng mình chưa thấy:
  - consumer cho `InventoryReservationFailed`
  - consumer cho `PaymentFailed`
  - consumer/logic cho shipped/completed/cancellation/refund/return approval.

### (B) Checkout flow spec vs implementation
- Spec: OrderCreated -> Product reserve inventory -> nếu fail publish InventoryReservationFailed -> Order cancels.
- Implementation: Catalog on inventory fail ghi Outbox InventoryFailed, nhưng chưa thấy Order service có listener để nhận InventoryFailed.

### (C) REST internal dependencies (hardcoded URLs)
- `OrderService.createOrder` hardcode:
  - Catalog: `http://localhost:3003/...`
  - Promotion: `http://localhost:3008/...`

=> Thiếu manageability/portability (khi chạy multi-env). Cần env config.

### (D) Pricing/coupon reservation transactional boundary
- createOrder gọi external services (axios) rồi mới tạo order+outbox.
- Nếu Promotion reserve succeeds nhưng sau đó Inventory reserve fails, cần đảm bảo coupon reservation released/rolled back.

### (E) Idempotency for createOrder
- Khi client retry `POST /orders`, code không thấy idempotency key theo request/order.

## 4) Checklist nâng cấp để đáp ứng yêu cầu môn học
### 4.1 Completeness của Saga
- [ ] Thêm listeners + state transitions cho:
  - `InventoryFailed` -> Order -> CANCELLED (và release coupon reservation nếu có)
  - `PaymentFailed` -> Order -> CANCELLED (refund/rollback logic nếu có)
  - return flow: ReturnApproved/Returned/Refunded (nếu spec yêu cầu)

### 4.2 NFR — Manageability
- [ ] Replace hardcoded URLs bằng env:
  - `CATALOG_SERVICE_URL`, `PROMOTION_SERVICE_URL`

### 4.3 NFR — Reliability
- [ ] Thêm idempotency cho `POST /orders`:
  - dựa theo `idempotencyKey` header hoặc `orderId` client-provided

### 4.4 Security
- [ ] Đảm bảo Authorization “internal” khi gọi Promotion/Catalog:
  - token/secret phù hợp để tránh gọi public endpoint lạm dụng

### 4.5 Observability
- [ ] Log/trace correlationId end-to-end:
  - axios calls cần forward `X-Correlation-ID`
  - listeners cần log correlationId

## 5) File liên quan
- `order-service/src/modules/order/order.controller.ts`
- `order-service/src/modules/order/order.service.ts`
- `order-service/src/modules/order/order.repository.ts`
- `order-service/src/events/listeners/*`
- `order-service/src/workers/outbox.worker.ts`

## 6) Smoke test đề xuất
- [ ] Checkout thành công:
  - OrderCreated -> InventoryReserved -> PaymentCompleted -> order chuyển PROCESSING đúng điều kiện
- [ ] Checkout fail inventory:
  - InventoryFailed -> order CANCELLED
- [ ] Checkout fail payment:
  - PaymentFailed -> order CANCELLED
- [ ] Cancel order:
  - OrderCancelled event được publish

