# Cart Service — Nhận xét & Checklist nâng cấp (Redis cart + Event-driven cleanup)

## 1) Bối cảnh theo System Spec
- Cart Service:
  - Guest cart (localStorage) + User cart (Redis)
  - Merge cart khi login
- Trong code hiện đang có **consumer** để cleanup cart khi tạo order.

## 2) Những gì đang làm tốt
### API
- Controller có:
  - `GET /api/cart` (getCart)
  - `POST /api/cart/items` (addItem)
  - `PATCH /api/cart/items/:variantId` (updateQuantity)
  - `DELETE /api/cart/items/:variantId` (removeItem)

*(Tên route cần đối chiếu thêm với `cart.route.ts`, nhưng controller logic đã rõ.)*

### Domain logic
- add/update/remove xử lý quantity <= 0 theo hướng remove.

### Redis cart
- Có `redis-wrapper.ts` và `CartRepository` lưu/merge cart theo userId.

### Event-driven (Cart cleanup)
- Listener `OrderCreatedListener`:
  - idempotent bằng Redis key `processed_event:${eventId}`
  - khi OrderCreated tới: clearCart(userId)

## 3) Vấn đề / Thiếu sót quan trọng
### (A) Merge cart (spec yêu cầu) chưa thấy
- System Spec có “merge cart” khi login.
- Trong các file đã xem (controller/service/listener) chưa thấy API/logic merge cart.

### (B) Input validation
- Controller nhận `productId/variantId/quantity` nhưng chưa thấy validate Zod ở đoạn controller.
- Nên đảm bảo validate route/middleware.

### (C) Event contract subject naming
- Listener dùng `subject: any = 'OrderCreated'` thay vì `Subjects.OrderCreated`.

### (D) Idempotency key correctness
- Listener lấy `eventId = data.id || data.eventId`.
- Trường hợp Order Service publish field khác contract (ví dụ dùng `eventId` luôn), cần chuẩn.

## 4) Checklist nâng cấp
- [ ] Implement **merge cart**:
  - [ ] endpoint internal/user login -> merge guest cart vào redis cart
  - [ ] strategy: cộng quantity theo variantId, xử lý trùng
- [ ] Thêm/đảm bảo validate Zod:
  - addItem/updateQuantity schema
- [ ] Chuẩn hóa event contract:
  - [ ] dùng `Subjects.OrderCreated`
  - [ ] thống nhất payload `eventId` (không dùng dual fields)
- [ ] Nâng Observability:
  - log correlationId (nếu event payload có)
  - thêm metrics: số items cart, clearCart count

## 5) File liên quan
- `cart-service/src/modules/cart/*`
- `cart-service/src/events/listeners/order-created-listener.ts`
- `cart-service/src/redis/redis-wrapper.ts`

## 6) Smoke test đề xuất
- [ ] Add/update/remove item -> cart đúng trong Redis
- [ ] OrderCreated event -> cart được clear đúng 1 lần khi re-deliver (idempotency)
- [ ] Merge cart scenario (guest->customer): cộng quantity không mất dữ liệu

