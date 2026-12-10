# RuleCanvas by ENNORM

**Deterministic Decision Automation Compiler & Policy Governance Engine (MERN Stack)**

RuleCanvas by ENNORM lets risk, treasury, and compliance engineering teams visually author Policy Graphs, verify them statically with a 4-Point Logic Safety Checker, freeze immutable SHA-256 Version Fingerprints, simulate Shadow-Mode Drift against historical MongoDB payloads, serve stateless JWT decisions at `/api/v1/evaluate/:slug`, and adjudicate escalations in a human review queue.

---

## Architecture

- **Backend (`server/`)**: Node.js + Express 4, MongoDB + Mongoose, Passport Local Strategy, `connect-mongo` Express Sessions, stateless JWT (`jsonwebtoken`), `express-validator`, `express-rate-limit`, `helmet`, `cors`, `morgan`.
- **Pure JS Policy Engine (`server/src/engine/`)**:
  - `compiler.js`: 4-Point Pre-Publish Logic Safety Checker (`Dead-Rule Detection` via BFS, `Loop Prevention` via 3-Color DFS, `Missing-Path Guard`, and `Numeric Threshold Gap Detector`).
  - `evaluator.js`: Strict runtime input validation (zero silent coercion), deterministic path traversal independent of canvas coordinates, and canonical SHA-256 Version Fingerprinting.
  - `drift.js`: Shadow-Mode Policy Drift Simulator replaying historical `EvaluationRun` payloads across any two versions.
- **Frontend (`client/`)**: React 19, Vite, TypeScript, Tailwind CSS v4, Base UI via **PanelUI Web** (`client/src/components/panelui/`) and **Panelo UI** (`client/src/components/panelo-ui/`) under a unified flat pastel-mint light design system.

---

## Pre-Seeded Enterprise Domains

1. **Cross-Border Treasury & AML Wire Clearinghouse** (`treasury-aml-wire`)
   - Typed inputs: `amount_usd`, `kyc_tier`, `velocity_24h`, `sanction_match`, `jurisdiction_risk`
   - Outcomes: `CLEAR_INSTANT`, `HOLD_COMPLIANCE`, `BLOCK_REGULATORY`
2. **Parametric Freight & Supply-Chain Insurance Adjudicator** (`freight-parametric-claim`)
   - Typed inputs: `claim_usd`, `delay_hours`, `sensor_verified`, `policy_active_days`, `prior_claims`
   - Outcomes: `AUTO_SETTLE`, `AUDIT_ESCALATE`, `DENY_CLAIM`

---

## Quick Start

1. Configure environment variables:
   ```bash
   cp .env.example server/.env
   ```
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Ensure MongoDB is running on `MONGO_URI` (`mongodb://127.0.0.1:27017/rulecanvas`), then seed (also runs automatically if empty on server start):
   ```bash
   npm run seed
   ```
4. Run development servers (`server` on `:4000`, `client` on `:5173`):
   ```bash
   npm run dev
   ```
5. Run engine unit tests:
   ```bash
   npm test
   ```
6. Build frontend & run single-server production mode:
   ```bash
   npm run build
   npm start
   ```

---

## Demo Accounts

The demo accounts are created by the seed script (`npm run seed`), which also runs on server start when the database is empty.

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Admin** | `admin@ennorm.io` | Full governance, RBAC user/session management, compile/publish, escalation adjudication |
| **Architect** | `architect@ennorm.io` | Edit Policy Graphs, run 4-Point Safety Checker, publish versions, simulate drift |
| **Reviewer** | `reviewer@ennorm.io` | Inspect rule traces and adjudicate Escalation Review Queue cases |
