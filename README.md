# Jewellery backend

REST API for the jewellery storefront and dashboard: Node.js, Express 5, MongoDB (Mongoose), JWT auth with
role-based permissions.

## Built so far

| Area | Routes under `/api/v1` |
| --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`, `GET`/`PATCH /auth/me` |
| Users | `GET`/`POST /users`, `GET`/`PATCH`/`DELETE /users/:id` |
| Roles | `GET`/`POST /roles`, `PATCH`/`DELETE /roles/:id`, `GET /permissions` |
| Branches | `GET`/`POST /branches`, `PATCH /branches/:id` |
| Categories | `GET`/`POST /categories`, `PATCH`/`DELETE /categories/:id` |
| Products | `GET`/`POST /products`, `GET /products/lookup/:code` (SKU or barcode), `GET`/`PATCH`/`DELETE /products/:id` |
| Metal rates | `GET /metal-rates` (current), `GET /metal-rates/history`, `POST /metal-rates` |
| Warehouses | `GET`/`POST /warehouses`, `PATCH /warehouses/:id` |
| Inventory | `GET /inventory/stock`, `GET /inventory/movements`, `POST /inventory/stock-in`, `/stock-out`, `/adjustments`, `/transfers` |
| Audit | `GET /audit-logs` |

Not built yet: sales/POS, invoices, quotations, purchases, suppliers, payments, finance, manufacturing, repairs,
exchanges, saving schemes, employees/attendance, reports, notifications, settings, password reset, file uploads.

## Setup

MongoDB must run as a replica set, because stock changes use transactions.

```sh
cp .env.example .env        # then fill in JWT_ACCESS_SECRET and the SEED_ADMIN_* values
npm install
npm run db                  # terminal 1: local mongod as a single-node replica set (data in .mongo-data/)
npm run db:init             # once, after the first `npm run db`
npm run seed                # roles, main branch, showroom, categories, first admin user
npm run dev                 # http://localhost:4000/api/v1
npm test                    # starts its own throwaway MongoDB replica set
```

## How it works

- **Auth**: login returns a 15-minute access token (send as `Authorization: Bearer ...`) and sets a refresh token in
  an HTTP-only cookie scoped to `/api/v1/auth`. Refresh tokens are single-use; reusing one ends all of that user's
  sessions. Browser clients must send requests with credentials and be listed in `CORS_ORIGINS`.
- **Permissions**: every protected route checks a permission such as `inventory.transfer`. Roles are stored in
  MongoDB with their permission list; the built-in roles and their defaults are in
  `src/modules/roles/role.constants.js`. The `admin` role holds `*`. Nobody can create users or roles with more
  access than they hold themselves.
- **Branches**: staff with a branch only see and change warehouses and stock in that branch. The
  `branches.access-all` permission (admin) lifts the restriction.
- **Price**: `metalValue = netWeight x ratePerGram x purityPercentage / 100`, plus making charges (fixed amount or
  percentage of metal value) and stone charges, then GST on the sum. `ratePerGram` is the latest rate of the pure
  metal. A product with `sellingPrice` set uses that as its pre-tax price instead. See `src/utils/pricing.js`.
- **Stock**: `piece` products can be in stock exactly once; `quantity` products are counted. Every change runs in a
  transaction, decrements are atomic so stock cannot go negative, and each change adds an immutable row to the
  movement ledger. Manual adjustments require a reason and are also written to the audit log.
- **Records**: metal rates are append-only, users and products are soft-deleted, and ledger and audit rows are never
  updated.
