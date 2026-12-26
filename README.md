# PixelMart Server — Express 5 & MongoDB Marketplace API

REST API backend for **PixelMart**, powering catalog filtering, product moderation, Stripe Checkout & webhook verification, promo coupons, signed Cloudinary private asset downloads, verified buyer reviews, role dashboards, and Google Gemini AI shopping recommendations & catalog assistant.

- **Live Server API URL:** https://pixelmart-server.vercel.app
- **Live Client Web App:** https://pixelmart-client.vercel.app
- **Health Check Endpoint:** https://pixelmart-server.vercel.app/api/health
- **GitHub Repository:** https://github.com/shantokumarBD/pixelmart-server

---

## Architecture & Security Design

Built with **Express 5**, **TypeScript**, and **Mongoose 9** tailored for serverless Vercel execution:

```mermaid
flowchart LR
    C["pixelmart-client Server Action / RSC"] -->|"Bearer JWT (HS256)"| MW["verifyToken Middleware"]
    MW -->|"1. Verify Signature & exp via jose"| DB[("MongoDB Atlas (Cached Connection)")]
    MW -->|"2. Lookup Live User Role & Status"| R{"ACTIVE & Allowed Role?"}
    R -->|"BLOCKED"| B["403 ACCOUNT_BLOCKED"]
    R -->|"Authorized"| RT["Domain Routers (/api/*)"]
    RT -->|"Zod Strict Validation"| SV["Service Layer"]
    SV --> DB
    SV --> ST["Stripe Checkout & Coupons"]
    SV --> CL["Cloudinary Raw Authenticated Files"]
    SV --> AI["Google Gemini Flash Discovery"]
```

### How Better Auth Sessions Are Verified by Express
- Next.js authenticates browser users via **Better Auth** (MongoDB Adapter) and keeps session cookies same-origin on `pixelmart-client`.
- On server-side Server Components and Server Actions, `authFetch()` mints a short-lived (`10m`) `HS256` JWT (`sub`, `exp`) signed with the shared `JWT_SECRET` using `jose`.
- `verifyToken` middleware in Express verifies the `Authorization: Bearer <jwt>` signature and expiry via `jose`, extracts `sub`, loads the live `User` document from MongoDB, and enforces live `role` and `status` (`BLOCKED` -> `403 ACCOUNT_BLOCKED`). Role and ownership checks are always resolved server-side from MongoDB—never from client payloads.

### Core Safeguards
- **Stripe Raw Body Ordering:** `POST /api/payments/webhook` mounts `express.raw({ type: "application/json" })` **before** `express.json()`, preserving the exact payload signature for `stripe.webhooks.constructEvent()`.
- **MongoDB Cold-Start Resilience:** Connection pooling and promises are cached on `globalThis` (`src/configs/db.ts`) with `bufferCommands: false`; middleware returns `503 DB_UNAVAILABLE` if Atlas is unreachable.
- **Layered Rate Limiting (`src/middlewares/rateLimiter.ts`):** Enforces burst limits across `/api/*` (`120/min`), guest AI recommendations (`15/min`), authenticated AI chat (`25/min/user`), and sensitive order/upload/download actions (`20/min/user`) returning `429 RATE_LIMITED`, while exempting Stripe webhooks and `/api/health`.
- **Uniform Error Envelope:** All errors flow to `globalErrorHandler` (`src/middlewares/globalErrorHandler.ts`) returning `{ success: false, message, code, details }` with zero stack traces or secret leaks.
- **Deliverable Privacy:** `storageKey` and `storageKeySnapshot` are stripped from all public/list projections and only signed into a `120s` Cloudinary URL after verifying `order.buyerId === userId` and `paymentStatus === "PAID"`.
- **AI Role & Guest Gating (`src/modules/ai/`):**
  - `POST /api/ai/recommend` (Guest): Only returns approved catalog suggestions, product details, and public/filtered Explore navigation; Cart, Wishlist, Compare, Checkout, Orders, and Promo Coupons return `action: { type: "REQUIRE_AUTH", lockedFeature }` with unlock prompts.
  - `POST /api/ai/chat` (`verifyToken`): Enriches Gemini prompts with verified live MongoDB buyer context (`ownedIds`, `wishlistIds`, active `promoCoupons`, product `version` / `updateNote`, `cartProductIds`) plus server-validated `NAVIGATE_EXPLORE` (`exploreParams`) and `NAVIGATE_COMPARE` actions, while blocking 13–19 digit card numbers.

---

## Business Logic Highlights

- **Pricing & Units:** Stored in integer **paisa** (`100 paisa = ৳1 BDT`), minimum listing price `10000` paisa (`৳100`).
- **90 / 10 Revenue Split:** Creators earn `90%` (`SELLER_NET_RATE = 0.9`) and the platform retains `10%` (`PLATFORM_COMMISSION_RATE = 0.1`). Promo coupon discounts are allocated proportionally across line items so `sum(commissionAmount + sellerNetAmount) === Order.finalAmount`.
- **Order Race & Duplicate Protection:** Before expiring conflicting `PENDING` orders or cancelling checkout, `expireOrSyncStripeSession` queries Stripe first; if already paid, it syncs the order to `PAID` immediately instead of marking it `CANCELLED`. Concurrent purchases of already-owned products return `409 ALREADY_PURCHASED`.
- **Moderation & Archiving:** Core edits (`title`, `categoryId`, `price`, `discountPrice`, `storageKey`, `fileType`) move a product back to `PENDING`; products with `PAID` orders soft-archive (`ARCHIVED`) on delete so buyers keep download access and sellers cannot resubmit archived items.
- **Seller Verification & Category Sync:** Admins can grant/revoke verified creator status, and renaming a category propagates `categoryName` across associated products.

### Payment & Download State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /api/orders (Stripe Session Created)
    PENDING --> PAID: Stripe Webhook completed OR /checkout/status sync
    PENDING --> CANCELLED: Buyer cancels (only if unpaid on Stripe)
    PENDING --> FAILED: Stripe checkout.session.expired
    PAID --> [*]: Unlocks 120s Signed Cloudinary Downloads & Verified Reviews
```

---

## API Endpoints Overview

| Module | Endpoints | Auth / Role |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public |
| **Users & Creators** | `GET /api/users/me`, `PATCH /api/users/me`, `GET /api/users/creators`, `GET /api/users/sellers/:id`, `GET/POST/DELETE /api/users/me/wishlist/:productId`, `GET /api/users`, `PATCH /api/users/:id/role`, `PATCH /api/users/:id/status` | Public / Auth / Admin |
| **Categories** | `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id` | Public / Admin |
| **Products** | `GET /api/products`, `GET /api/products/compare`, `GET /api/products/:slug`, `GET /api/products/mine`, `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id`, `GET /api/products/admin`, `PATCH /api/products/:id/moderation`, `PATCH /api/products/:id/archive` | Public / Seller / Admin |
| **Uploads** | `POST /api/uploads/cloudinary-sign` | Seller / Admin |
| **Seller Applications** | `GET /api/seller-applications/me`, `POST /api/seller-applications`, `POST /api/seller-applications/verification`, `GET /api/seller-applications`, `PATCH /api/seller-applications/:id/review`, `GET /api/seller-applications/verification`, `PATCH /api/seller-applications/verification/:id` | Buyer / Seller / Admin |
| **Orders & Coupons** | `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders/my`, `GET /api/orders/updates`, `GET /api/orders/seller`, `GET /api/orders/admin`, `GET/POST /api/orders/coupons`, `PATCH /api/orders/coupons/:code/toggle`, `DELETE /api/orders/coupons/:code` | Buyer / Seller / Admin |
| **Payments** | `POST /api/payments/webhook`, `GET /api/payments/checkout/status`, `POST /api/payments/cancel`, `GET /api/payments` | Stripe / Buyer / Admin |
| **Downloads** | `GET /api/downloads/recent`, `POST /api/downloads/:orderId/:productId` | Buyer / Seller (owner) |
| **Reviews** | `GET /api/reviews/home`, `GET /api/reviews/product/:productId`, `GET /api/reviews/my`, `POST /api/reviews`, `PATCH/DELETE /api/reviews/:id`, `GET /api/reviews/seller`, `GET /api/reviews/admin`, `PATCH /api/reviews/:id/moderate` | Public / Buyer / Seller / Admin |
| **Dashboards** | `GET /api/dashboards/buyer`, `GET /api/dashboards/seller`, `GET /api/dashboards/admin` | Role-scoped |
| **AI Assistant** | `POST /api/ai/recommend`, `POST /api/ai/chat` | Public / Authenticated |

---

## NPM Packages Used

### Production Dependencies (`package.json`)

| Package | Version | Purpose |
| :--- | :--- | :--- |
| `express` | `^5.3.0` | HTTP server, routing, and native async error propagation |
| `express-rate-limit` | `^8.7.6` | Request rate limiting across API, AI, checkout, upload, and download routes |
| `mongoose` | `^9.12.3` | MongoDB ODM schemas, transactions, indexes, and aggregations |
| `zod` | `^4.6.7` | Strict `.strict()` request body, query, and environment validation |
| `jose` | `^6.3.1` | Stateless `HS256` JWT verification for cross-service auth |
| `stripe` | `^23.4.0` | Stripe Checkout sessions, promo coupons, and webhook signature validation |
| `cloudinary` | `^2.12.0` | Private deliverable verification and `120s` signed download URL generation |
| `cors` | `^2.8.6` | Strict `FRONTEND_URL` origin allowlist with credentials support |
| `helmet` | `^9.0.0` | Secure HTTP response headers |
| `dotenv` | `^16.4.7` | Environment variable loading for local development and scripts |

### Development Dependencies

- `typescript` (`^5.8.2`), `tsx` (`^4.23.16`), `@types/express` (`^5.0.6`), `@types/cors` (`^2.8.19`), `@types/node` (`^22.13.10`)

---

## Environment Variables (`.env`)

Create `pixelmart-server/.env` (never commit `.env`):

```env
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000
JSON_BODY_LIMIT=1mb
TRUST_PROXY=1

MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/
MONGODB_DB_NAME=pixelmart

# Must match pixelmart-client JWT_SECRET (32+ chars)
JWT_SECRET=<same_32+_character_secret_as_client>

CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>

STRIPE_SECRET_KEY=<sk_test_...>
STRIPE_WEBHOOK_SECRET=<whsec_...>

# Optional (AI Assistant Catalog Search & Chat)
GEMINI_API_KEY=<optional_gemini_api_key>
```

---

## Local Setup, Scripts & Verification

```bash
# 1. Install dependencies
cd pixelmart-server
npm install

# 2. Seed initial marketplace categories (idempotent)
npm run seed:categories

# 3. Promote an existing registered account to ADMIN
npm run promote:admin -- user@example.com

# 4. Run development server (http://localhost:5000)
npm run dev

# 5. Type-check and compile TypeScript build
npm run type-check && npm run build
```