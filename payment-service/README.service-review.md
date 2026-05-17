# Payment Service — Nhận xét & Checklist nâng cấp (VNPay/Stripe + Webhook + Outbox)

## 1) Bối cảnh theo System Spec
- Payment Service: VNPay/Stripe
- Trạng thái giao dịch: Pending/Paid/Refunded
- Event-driven:
  - producer: publish `PaymentSucceeded` hoặc `PaymentFailed`
  - consumer: Order, Product (commit/rollback)

## 2) Những gì đang làm tốt
### API
- Protected: `POST /api/payments/create-url`
- Webhook (public):
  - `GET /api/payments/vnpay-ipn`
  - `GET /api/payments/mock-ipn`

### Domain logic
- `PaymentService.processCheckout` tạo `paymentTransaction` status=PENDING.
- `handleWebhook` verify chữ ký + update status SUCCESS/FAILED.

### Outbox
- `PaymentRepository.completePayment` dùng transaction:
  - cập nhật paymentTransaction
  - ghi outboxEvent `PaymentCompleted` (subject)

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Event name contract lệch spec
- Spec: `PaymentSucceeded`/`PaymentFailed`
- Code: publisher subject `Subjects.PaymentCompleted`.

=> Nếu Product/Order service subscribe theo spec `PaymentSucceeded`, sẽ không khớp.

### (B) PaymentFailed event chưa được publish
- `PaymentRepository.failPayment` chỉ update status=FAILED, **không** ghi outbox event.

=> Saga thiếu nhánh fail.

### (C) Webhook security & correctness
- `vnpayIpn` trả luôn HTTP 200 với RspCode 00 cả khi thất bại logic (trả “Transaction Failed Logged”).
- Với gateway thật, nếu không trả code đúng, gateway có thể retry gây duplicate/side-effect.

### (D) Idempotency cho webhook
- `handleWebhook` update paymentTransaction theo orderId (unique) nhưng:
  - chưa kiểm tra trạng thái hiện tại (PENDING vs SUCCESS) để tránh double-complete.
  - không có outbox/idempotency ledger tương tự.

### (E) CorrelationId/Trace chưa end-to-end
- Controller không lấy/forward correlationId vào PaymentService/Repository.
- Outbox worker/publisher không log correlationId.

### (F) Dependency on mock VNPay
- `MockVNPayAdapter.verifyWebhookSignature` chỉ check hash literal.
- Với môn học, cần document hoặc implement cách verify theo config/secret.

## 4) Checklist nâng cấp để đáp ứng môn học
### 4.1 Functional completeness
- [ ] Thêm publish cho failed path:
  - khi `handleWebhook` nhận fail => tạo outboxEvent `PaymentFailed` (hoặc theo tên spec)
- [ ] Đồng bộ contract event names:
  - đổi subject `PaymentCompleted` -> `PaymentSucceeded`
  - hoặc cập nhật listeners ở Order/Catalog để subscribe đúng.

### 4.2 Reliability
- [ ] Idempotency webhook:
  - nếu paymentTransaction.status đã SUCCESS/FAILED => không tạo outbox event lần nữa
  - hoặc dùng ledger/eventId.
- [ ] Nâng outbox reliability (nếu đang giống setInterval): lock/backoff/retry.

### 4.3 Security
- [ ] Kiểm tra chữ ký webhook đúng chuẩn VNPay/Stripe (document secret + algorithm).
- [ ] Trả HTTP status phù hợp để giảm retry storm.

### 4.4 Observability
- [ ] Support correlation id:
  - đọc correlationId từ payload/query (nếu có) hoặc generate và log.
  - khi viết outbox payload, include correlationId/paymentTxnId.

## 5) File liên quan
- `payment-service/src/modules/payment/payment.controller.ts`
- `payment-service/src/modules/payment/payment.service.ts`
- `payment-service/src/modules/payment/payment.repository.ts`
- `payment-service/src/workers/outbox.worker.ts`
- `payment-service/src/modules/outbox/outbox.repository.ts`
- `payment-service/src/gateways/mock-vnpay.adapter.ts`

## 6) Smoke test đề xuất
- [ ] Payment success:
  - Order tạo -> Payment create-url -> mock-ipn với vnp_ResponseCode=00
  - Payment outbox event được publish -> Order cập nhật state
- [ ] Payment failed:
  - mock-ipn vnp_ResponseCode!=00
  - PaymentFailed event được publish -> Order chuyển CANCELLED
- [ ] Retry webhook:
  - gửi cùng orderId/payment txn nhiều lần
  - outbox event chỉ tạo 1 lần (idempotency)

