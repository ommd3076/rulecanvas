# RuleCanvas by ENNORM — Viva & Syllabus Verification Guide

## 1. BISFS507 Full Stack Development Syllabus Map

| Experiment | Topic | Exact File Path | What to Show Examiner |
| :--- | :--- | :--- | :--- |
| **Exp 1–3** | Express App, Security Headers, CORS, Logging, Centralized Error Middleware, Rate Limiting | `server/src/app.js`<br>`server/src/middleware/errorHandler.js`<br>`server/src/middleware/rateLimiter.js` | `helmet()`, credentialed `cors()`, `morgan()`, 4-argument `errorHandler`, `authRateLimiter` + `evaluateRateLimiter` emitting `RateLimit` headers |
| **Exp 4** | Hierarchical Modular Routing | `server/src/routes/index.js`<br>`server/src/routes/*.js` | Versioned `/api/v1` mounting `/auth`, `/policies` (nested `/:id/compile`, `/:id/versions`, `/:id/drift`, `/:id/test`), `/evaluate`, `/audit`, `/reviews`, `/users` |
| **Exp 5** | Request Input Validation | `server/src/middleware/validators.js` | `express-validator` chains (`registerValidator`, `loginValidator`, `policySaveValidator`, `evaluateValidator`, `reviewDecisionValidator`) |
| **Exp 6–8** | MongoDB + Mongoose Schemas, Hooks & Methods | `server/src/config/db.js`<br>`server/src/models/User.js`<br>`server/src/models/Policy.js`<br>`server/src/models/PolicyVersion.js`<br>`server/src/models/EvaluationRun.js` | Mongoose connection, `User` `pre('save')` bcrypt hook + `comparePassword()`, `Policy`, immutable `PolicyVersion`, `EvaluationRun` receipts |
| **Exp 9** | Passport.js Local Authentication | `server/src/config/passport.js`<br>`server/src/controllers/authController.js` | `LocalStrategy` verifying email + bcrypt digest, `serializeUser`/`deserializeUser` |
| **Exp 10** | Role-Based Access Control (RBAC) | `server/src/middleware/rbac.js`<br>`server/src/controllers/userController.js` | `requireAuth` (Session or JWT) + `authorizeRoles('admin', 'architect', 'reviewer')` guarding publish, adjudication, and user admin |
| **Exp 11** | Stateful Express Sessions in MongoDB | `server/src/config/session.js` | `express-session` persisted via `connect-mongo` (`sessions` collection visible in Governance page) |
| **Exp 12** | Stateless JWT Authentication | `server/src/middleware/jwtAuth.js`<br>`server/src/routes/evaluateRoutes.js` | `signApiToken` & `requireJwtAuth` protecting `POST /api/v1/evaluate/:slug` |

---

## 2. Core Pure-JS Engine Files

- **Pre-Publish Policy Compiler & 4-Point Safety Checker:** `server/src/engine/compiler.js`
  1. **Dead-Rule Detection** (BFS reachability from Start)
  2. **Loop Prevention** (3-Color DFS cycle check)
  3. **Missing-Path Guard** (`true`/`false` branch completeness and valid schema references)
  4. **Numeric Threshold Gap Detector** (spots uncovered equality boundaries like `amount_usd > 50000` paired with `amount_usd < 50000`)
- **Deterministic Evaluator & SHA-256 Fingerprinter:** `server/src/engine/evaluator.js`
- **Shadow-Mode Drift Simulator:** `server/src/engine/drift.js`

---

## 3. Two-Minute Live Demo Walkthrough

1. **Sign In (`/login`):** Click **Elena Vance (Admin)** (`admin@ennorm.io`). Show the **Operations Overview (`/`)** 4-column KPIs, PanelUI dark Decision Volume stacked bar chart, Outcome Distribution donut chart, and Active Enterprise Policies frame.
2. **Global Command Launcher (`Cmd+K` / `⌘K`):** Press `⌘K` (or click **Search commands…** in the top bar) to jump between Overview, Policy Studio, Drift Lab, Audit & Escalations, and Governance.
3. **Policy Studio (`/studio` or `/policies/:id/studio`):** Open `Cross-Border Treasury & AML Wire Clearinghouse`.
   - Select **Live Path Trace Runner** in the right `Inspector` rail and execute a wire payload (`amount_usd: 38500`) — show the highlighted traversal across the dark `Flow` canvas (with non-traversed nodes dimmed cleanly).
   - Click the **4-Point Static Compiler Safety** pill to inspect the diagnostic checks, or view the 4-point bar below the canvas, then click **Compile & Publish v2** to freeze a new SHA-256 Version Fingerprint.
4. **Shadow-Mode Drift Lab (`/drift` or `/policies/:id/drift`):** Compare **Published v1** vs **Current Studio Draft** (or **Published v2**). Show the flipped decision count (`CLEAR_INSTANT -> HOLD_COMPLIANCE`), transition breakdown matrix, Panelo UI Candidate Outcome Share chart, and click any flipped row to inspect the side-by-side Trace Diff sheet.
5. **Audit Ledger & Escalation Review Queue (`/audit`):** Inspect the paginated **Audit Ledger** (`Pagination` + `Chip.Group` filters), then switch to **Escalation Review Queue** (`LaneBoard`), click a `PENDING_REVIEW` case, inspect its deterministic rule trace, enter a compliance note, and click **Approve** or **Reject** (`AlertDialog` confirmation).
6. **Governance & Live JWT API (`/governance`):** Click **Mint Fresh Bearer JWT**, click **Send Stateless JWT Request** to invoke `POST /api/v1/evaluate/treasury-aml-wire`, inspect the HTTP `201` Decision Receipt + `RateLimit` header, and view the live RBAC User & MongoDB Session tables.
