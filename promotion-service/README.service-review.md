# Promotion Service — Nhận xét & Checklist nâng cấp (Coupons/Promotions + Reservation)

## 1) Bối cảnh theo System Spec
- Promotion Service: CRUD **coupon** và **promotion event**, validate mã giảm giá, giữ/chuyển đổi reservation theo đặt hàng.
- NFR trọng tâm:
  - Reliability (reservation expiry worker)
  - Interoperability (contract với Order/Cart/Payment qua internal APIs/event)
  - Observability (log/metrics)

## 2) Những gì đang làm tốt
### REST API
- `/api/promotions/*` với các controller:
  - Coupon: create/get/list/update/delete
  - Promotion: create/get/list/update/delete
  - Internal APIs:
    - `reserveCoupon` (reserve coupon theo userId/orderId/code/orderAmount)
    - `getActivePromotions(productIds, categoryIds)`

### Worker reservation expiry
- `reservation-expiry.worker.ts`:
  - setInterval 60s
  - tìm `couponReservation` status=RESERVED và `expiresAt < now`
  - gọi `PromotionRepository.releaseReservation(orderId)`

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Thiếu event-driven reservation lifecycle (nếu spec kỳ vọng)
- System Spec mô tả `Promotion Service` apply mã và **giữ chỗ** rồi “release khi hết hạn/rollback”.
- Hiện code thể hiện reservation expiry bằng DB query + release, nhưng:
  - chưa thấy rõ Promotion Service tạo/consume events liên quan checkout saga.
  - `reserveCoupon` đang là **internal API** (REST) chứ không thấy messaging contract.

### (B) Validate payload / input schemas chưa rõ
- Trong `PromotionService`, methods nhận `data: any` (createCoupon/createPromotion) → thiếu type safety + Zod validation.

### (C) Rate limiting / abuse protection cho reserveCoupon
- reserveCoupon dễ bị spam nếu gọi internal API mà không có guard.

### (D) Worker reliability
- setInterval có thể overlap nếu releaseReservation lâu.
- Không có retry/backoff cho từng reservation.

## 4) Checklist nâng cấp để đáp ứng yêu cầu môn học
### 4.1 Functional completeness
- [ ] Chuẩn hóa lifecycle reservation theo saga:
  - khi Order bắt đầu checkout: reserve coupon (internal API hoặc event)
  - khi checkout success: commit usage (hoặc set status)
  - khi fail/cancel: release reservation (event hoặc internal call)
- [ ] Đảm bảo repository có các trạng thái couponReservation: RESERVED/USED/RELEASED/EXPIRED (nếu chưa có thì thêm)

### 4.2 NFR — Reliability
- [ ] Worker expiry: chuyển sang loop có lock + retry cho DB errors
- [ ] Thêm idempotency cho `reserveCoupon` và `releaseReservation`:
  - cùng (orderId, code) không được double-reserve

### 4.3 NFR — Security/Validation
- [ ] Dùng Zod schema cho create/update coupon/promotion và reserveCoupon input.
- [ ] Kiểm tra authorization:
  - coupon/promotion CRUD chỉ cho role Seller/Admin
  - internal reserve/getActive có thể chỉ cho Order Service (có thể bằng internal JWT/secret)

### 4.4 Observability
- [ ] Log structured với `correlationId` (hiện controller reserveCoupon log userId/orderId/code nhưng chưa thấy correlationId)

## 5) File liên quan
- `promotion-service/src/modules/promotion/promotion.controller.ts`
- `promotion-service/src/modules/promotion/promotion.service.ts`
- `promotion-service/src/workers/reservation-expiry.worker.ts`
- `promotion-service/src/modules/promotion/promotion.repository.ts`
- `promotion-service/prisma/schema.prisma` (đặc biệt model couponReservation)

## 6) Smoke test đề xuất
- [ ] Create coupon -> getActivePromotions trả về coupon hợp lệ
- [ ] reserveCoupon với orderAmount thỏa minOrderValue
- [ ] Wait expired -> worker releaseReservation
- [ ] Reserve lại cùng orderId/code không tạo duplicate reservation

