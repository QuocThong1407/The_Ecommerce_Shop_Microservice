# MICROSERVICES SYSTEM SPECIFICATION - THE ECOMMERCE SHOP

---

# 1. Mục tiêu hệ thống (System Objectives)

- **Hệ thống làm gì:**  
  The Ecommerce Shop là một nền tảng thương mại điện tử đa ngành, cho phép quản lý:
  - Danh mục sản phẩm
  - Danh mục hàng hóa
  - Danh sách người đăng ký
  - Khuyến mãi
  - Sự kiện
  - Hạng thành viên
  - Giỏ hàng
  - Đặt hàng
  - Đánh giá
  - Thanh toán
  - Báo cáo doanh thu

- **Dành cho ai:**  
  - Customer / Guest
  - Seller
  - Admin

- **Phạm vi:**  
  Sử dụng kiến trúc Event-Driven Microservices gồm 10 services nhằm:
  - Tăng khả năng mở rộng độc lập
  - Cô lập lỗi
  - Database-per-service
  - Đảm bảo tốt chất lượng phần mềm, áp dụng các thuộc tính chất lượng vào phần mềm đảm bảo hệ thống chuẩn chỉnh như một đồ án thật (1. Chất lượng hệ thống (gồm Supportability, Testability). 2. Chất lượng thời gian thực thi (gồm Availability, Interoperability, Manageability, Performance, Reliability, Scalability, Security). 3. Chất lượng thiết kế (gồm Conceptual Integrity, Flexibility, Maintainability, Reusability). 4. Chất lượng người dùng (gồm Usability))
  - Áp dụng các design pattern cho từng service

---

# 2. Kiến trúc Công nghệ (Tech Stack)

## Frontend
- React (SPA)
- Vite
- Redux
- React Router
- Ant Design
- SCSS / CSS

## Backend
- Node.js
- TypeScript
- ExpressJS

## Database
### Relational
- PostgreSQL
- Prisma ORM

### In-memory / Cache
- Redis

## Object Storage
- MinIO (S3-compatible)

## Message Broker
- RabbitMQ

## API Gateway
- Traefik

## Orchestration
- K3s

## Payment
- Mock VNPay
- Stripe

## Observability
- Prometheus
- Grafana

## DevOps
- Docker
- GitHub Actions
- Jest

---

# 3. Tác nhân & RBAC Matrix (Actors & Permissions)

| Chức năng | Guest | Customer | Seller | Admin |
|---|---|---|---|---|
| Catalog | Xem, tìm kiếm | Xem, tìm kiếm | CRUD | Xem |
| Cart | LocalStorage | Redis | Không | Không |
| Order | Không | Tạo, hủy, trả hàng | Duyệt, đổi trạng thái | Xem tổng quan |
| Review | Xem | Tạo review | Phản hồi, ẩn | Xóa |
| Promotion | Không | Áp dụng mã | CRUD Coupon | CRUD Event |
| Account | Đăng ký, đăng nhập | Cập nhật profile | Xem profile | CRUD + Ban |
| Report | Không | Không | Báo cáo shop | Báo cáo toàn hệ thống |

---

# 4. Phân rã Microservices & Data Model

> Quy tắc: Mỗi service sở hữu schema riêng. Không dùng Foreign Key chéo service.

---

## 4.1 Auth Service

### Nhiệm vụ
- Xác thực
- JWT
- Hash password


### Data Model

#### User
- Id
- Email
- PasswordHash
- OAuthProvider
- Role
- Status
- CreatedAt
- UpdatedAt

#### RefreshToken
- Id
- UserId
- Token
- ExpiresAt
- CreatedAt

---

## 4.2 Account Service

### Nhiệm vụ
- Quản lí người dùng (admin)
- Hồ sơ người dùng
- Địa chỉ
- Membership


### Data Model

#### UserProfile
- Id
- UserId
- Email
- FullName
- Phone
- AvatarUrl
- Address
- UpdatedAt

#### Address
- Id
- ProfileId
- UserId
- ReceiverName
- ReceiverPhone
- Street
- City
- District
- Ward
- Type
- IsDefault

#### Membership
- UserId
- Tier
- Points
- TotalSpent
- JoinedAt

---

## 4.3 Catalog Service (Core Domain)

### Nhiệm vụ
- Danh sách danh mục
- Danh sách sản phẩm
- Danh sách biến thể
- Full-text search


### Data Model

#### Product
- Id
- SellerId
- Name
- Description
- CategoryId
- Variants
- Status
- RatingAverage
- ReviewCount
- CreatedAt
- UpdatedAt

#### ProductVariant
- Id
- ProductId
- SKU
- attributes 
- Stock
- ImageUrl
- Price

#### Category
- Id
- ParentId
- Name
- Description
- ThumbnailUrl

#### Coupon
- Id
- Code
- DiscountType
- Value
- MinOrderValue
- ValidFrom
- ValidTo
- UsageLimit
- UsedCount
- Status

#### Promotion
- Id
- Name
- Description
- StartDate
- EndDate
- DiscountRate
- TargetProductIds
- Status

#### Review
- Id
- ProductId
- UserId
- Rating
- Comment
- Status
- CreatedAt
- UpdatedAt

---

## 4.4 Cart Service

### Nhiệm vụ
- Quản lý giỏ hàng tạm


### Data Model (Redis)

#### Cart
```json
{
  "UserId": [
    {
      "VariantId": "...",
      "Quantity": 1,
      "AddedAt": "..."
    }
  ]
}
```

---

## 4.5 Order Service

### Nhiệm vụ
- Order lifecycle
- Cancellation
- Returns
- Saga Orchestrator


### State Machine

```text
PENDING
→ AWAITING_PAYMENT
→ PROCESSING
→ SHIPPED
→ COMPLETED
→ CANCELLED
→ RETURN_REQUESTED
→ RETURNED
→ REFUNDED
```

### Data Model

#### Order
- Id
- CustomerId
- TotalAmount
- ShippingFee
- CouponCode
- Discount
- Status
- ShippingAddress
- PaymentMethod
- OrderItems
- CreatedAt
- UpdatedAt

#### OrderItem
- Id
- OrderId
- SellerId
- VariantId
- UnitPrice
- Quantity

#### Cancellation
- Id
- OrderId
- Reason
- CancelledBy
- CreatedAt

#### ReturnRequest
- Id
- OrderId
- CustomerId
- Reason
- Condition
- Status
- RefundAmount
- RequestedAt
- ResolvedAt

#### OrderHistory
- Id
- OrderId
- Status
- CreatedBy
- CreatedAt

---

## 4.6 Payment Service

### Nhiệm vụ
- VNPay
- Stripe


### Data Model

#### PaymentTransaction
- Id
- OrderId
- CustomerId
- Amount
- Method
- Status
- ProviderTxnId
- ErrorCode
- CreatedAt
- UpdatedAt

---

## 4.7 Report Service

### Nhiệm vụ
- Reporting store
- Event aggregation


### Data Model

#### InventoryReport
- Id
- ReportDate
- TotalProducts
- LowStockCount
- OutOfStockCount

#### OrderAnalytics
- Id
- ReportDate
- TotalOrders
- TotalRevenue
- CancelledOrders
- ReturnedOrders

#### ClearanceRevenue
- Id
- EventId
- TotalRevenue
- ItemsSold
- Date

#### AuditLogs
- Id
- UserId
- Action
- Entity
- EntityId
- Timestamp
- Details

---

## 4.8 Notification & Upload Service

### Nhiệm vụ
- Email / SMS
- Upload MinIO


### Data Model

#### NotificationLog
- Id
- Type
- Recipient
- Subject
- Content
- Status
- SentAt
- ErrorMessage

#### MediaRecord
- Id
- Url
- OriginalName
- MimeType
- Size
- UploadedBy
- CreatedAt

---

# 5. Repository & Shared Library

## Polyrepo

Mỗi service là một repository độc lập:
- Auth
- Account
- Catalog
- Review
- Promotion
- Cart
- Order
- Payment
- Report
- Notification
- Frontend
- Infrastructure
- Shared Library

---

## Shared Library

### Middlewares
- requireAuth
- errorHandler
- requestLogger
- validateRequest

### Custom Exceptions
- BadRequestError
- NotFoundError
- NotAuthorizedError

### Event DTOs
- OrderCreatedEvent
- PaymentSucceededEvent
- InventoryReservedEvent

### Base Event Classes
- Event Publisher
- Event Listener

---

# 6. Functional Requirements (FRs)

## FR1 - Auth & Account
- Đăng ký
- Đăng nhập
- JWT
- Quản lý profile
- Membership
- Ban / Unban

## FR2 - Catalog
- CRUD Product
- CRUD Category
- Inventory
- Search

## FR3 - Cart
- Add / Update / Remove item
- Guest cart
- Redis cart
- Merge cart

## FR4 - Review
- Create / Delete review
- Rating product 

## FR5 - Promotion
- CRUD coupon 
- CRUD promotion
- Áp dụng mã giảm giá cho sản phẩm
- Giữ chỗ cho mã giảm giá sản phẩm đang được sủ dụng
- Áp dụng sự kiện cho toàn sản phẩm hoặc danh mục 

## FR6 - Order
- Checkout
- Order lifecycle
- Cancellation
- Returns
- Restock

## FR7 - Payment
- VNPay
- Stripe
- Pending / Paid / Refunded

## FR8 - Report
- Dashboard
- CSV Export
- PDF Export

## FR9 - Notification & Media
- Email
- Upload Image
- MinIO URL

---

# 7. Event Catalog (RabbitMQ)

| Event | Producer | Consumer | Purpose |
|---|---|---|---|
| OrderCreated | Order Service | Product, Report | Start Saga |
| InventoryReserved | Product Service | Order, Payment | Reserve stock |
| InventoryReservationFailed | Product Service | Order | Cancel order |
| PaymentSucceeded | Payment Service | Order, Product | Commit stock |
| PaymentFailed | Payment Service | Order, Product | Rollback |
| OrderCancelled | Order Service | Product, Notification | Release stock |
| ReturnApproved | Order Service | Product, Payment | Restock |
| NotificationRequested | Any Service | Notification | Send Email |

---

# 8. Checkout Saga Pattern

## Workflow

1. Customer checkout
2. Order Service tạo order trạng thái CREATED
3. Publish `OrderCreated`
4. Product Service reserve inventory
5. Nếu đủ:
   - Publish `InventoryReserved`
6. Nếu thiếu:
   - Publish `InventoryReservationFailed`
7. Order Service gọi Promotion Service kiểm tra, áp dụng mã giảm giá và giữ chỗ mã giảm giá
8. Order Service gọi Payment Service
9. Payment Service xử lý
10. Publish:
   - `PaymentSucceeded`
   - hoặc `PaymentFailed`

## Resolution

### Success
- Order → CONFIRMED
- Commit inventory
- Send email

### Failure
- Order → CANCELLED
- Release ReservedQty

---

# 9. Internal API Contract

## REST Communication

### Order → Product
```http
GET /api/internal/products/:id
```

### Validate Promotion
```http
POST /api/internal/promotions/validate
```

### Payment Callback
```http
Webhook → Order Service
```

---

# 10. UI Flow

## UI.1 Checkout
- Async processing
- Polling mỗi 3 giây
- Không block UI

## UI.2 Graceful Degradation
- Nếu Report Service lỗi:
  - Core system vẫn hoạt động
  - Dashboard hiển thị bảo trì

---

# 11. Non-Functional Requirements (NFRs)

## NFR.1 API Gateway & Authentication
- Traefik routing
- JWT validation

## NFR.2 Correlation ID
- `X-Correlation-ID`
- Trace xuyên suốt REST + RabbitMQ

## NFR.3 Idempotency
- Consumer RabbitMQ phải idempotent

## NFR.4 Retry & DLQ
- Retry 3 lần
- DLQ sau 3 lần thất bại

## NFR.5 Scaling & Infrastructure
- Replica >= 2
- HPA > 70% CPU
- RabbitMQ Cluster
- Redis Cluster
- MinIO Cluster
