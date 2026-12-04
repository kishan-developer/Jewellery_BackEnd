## Project notes

- Commands (run from `BackEnd/`): `npm run dev`, `npm test`, `npm run seed`, `npm run db` + `npm run db:init` for a local replica set. Verify changes with `npm test`.
- Stack: Node.js ESM (no build step), Express 5, Mongoose 9, Zod 4, JWT. No dotenv: scripts load `.env` with `node --env-file`.
- Each module in `src/modules/<name>/` has model, validation (Zod), service (all logic), controller (thin) and routes. Mount new routers in `src/routes/index.js`.
- Express 5 forwards rejected promises to the error handler, so handlers throw `ApiError` and never call `next(error)`. Validated input is on `req.valid.body|query|params`, not `req.body`.
- New permissions go in `PERMISSIONS` in `src/modules/roles/role.constants.js`; protect routes with `requirePermission(...)` and scope branch data with `branchFilter`/`assertBranchAccess`.
- Anything that changes stock or money must run inside `withTransaction` and pass `session` to every query; do not run queries in parallel on one session.
- Tests use `node:test`, supertest and mongodb-memory-server (replica set); they reuse a local `mongod` if one is on PATH.
- Install dependencies with `npm install --before=<date 7+ days ago>` so brand-new releases are not picked up.
