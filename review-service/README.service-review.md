# Review Service — Nhận xét & Checklist nâng cấp (Create/Delete + Permission via OrderCompleted)

## 1) Bối cảnh theo System Spec
- Review Service:
  - tạo review, xóa review
  - chặn review nếu chưa mua
  - rating product
- Event-driven:
  - `OrderCompleted` -> cập nhật quyền review (purchaseRecord)
  - `ReviewCreated/Deleted` -> catalog service cập nhật ratingAverage

## 2) Những gì đang làm tốt
### API
- GET `/:productId` (public)
- POST `/` (protected): create review

### Domain logic
- `ReviewService.createReview`:
  - check `hasPurchased(userId, productId)` (đúng spec “chỉ review sau khi đã mua & nhận hàng”)
  - check existing review (unique user+product) → throw BadRequest

### Event-driven permission
- Listener `OrderCompletedListener`:
  - idempotency qua `InboxRepository.isEventProcessed(eventId)`
  - transaction tạo `purchaseRecord` cho từng item trong order
  - sau đó `markAsProcessed`

### Correlation/Trace
- có log `correlationId/eventId/orderId` trong listener

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Thiếu endpoint DELETE review
- `ReviewService` có `deleteReview(reviewId, userId)` nhưng route `review.route.ts` hiện chỉ có:
  - GET `/:productId`
  - POST `/`

=> Chưa đáp ứng FR: “Create / Delete review”.

### (B) Payload validation cho rating/comment
- Trong controller, `validateZod(createReviewSchema)` đang dùng `createReviewSchema`.
- Nhưng mình chưa đọc schema/tối ưu: cần đảm bảo rating range (vd 1..5) và comment length.

### (C) Security/Authorization rõ ràng
- RequireAuth có nhưng chưa thấy kiểm tra role (spec có RBAC: Seller/Customer khác nhau).

### (D) Observability
- controller có pino log, nhưng nên include `correlationId` và `productId`/`reviewId` (nếu delete).

## 4) Checklist nâng cấp để đáp ứng yêu cầu môn học
### 4.1 Functional completeness
- [ ] Thêm route DELETE review:
  - `DELETE /api/reviews/:reviewId` (hoặc `/reviews/:id`)
  - requireAuth
  - gọi `ReviewService.deleteReview(reviewId, req.currentUser.id)`

### 4.2 Event-driven integrity
- [ ] Khi create/delete review:
  - review-service cần publish `ReviewCreated`/`ReviewDeleted` events ra RabbitMQ.
  - catalog-service listeners hiện đã lắng nghe `ReviewCreated/ReviewDeleted`.
- Kiểm tra review-service có outbox/event publisher cho 2 event này chưa.

### 4.3 Reliability/Idempotency
- [ ] Consumer idempotency (OrderCompleted) đã có.
- [ ] Producer side: createReview phải idempotent theo (userId, productId) (đã có unique check).

### 4.4 Validation & constraints
- [ ] Xác nhận `createReviewSchema` enforce rating range + comment length.
- [ ] Rate limit createReview để tránh spam.

## 5) File liên quan
- `review-service/src/modules/review/review.route.ts`
- `review-service/src/modules/review/review.controller.ts`
- `review-service/src/modules/review/review.service.ts`
- `review-service/src/events/listeners/order-completed-listener.ts`
- `review-service/src/workers/outbox.worker.ts` (nếu có outbox)

## 6) Smoke test đề xuất
- [ ] OrderCompleted event -> purchaseRecord tạo đúng cho từng item
- [ ] Customer chưa mua -> POST review trả Forbidden
- [ ] Customer đã mua -> POST review tạo thành công
- [ ] Review deleted -> publish ReviewDeleted (nếu implement) và catalog ratingAverage cập nhật

