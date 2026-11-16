# AGENTS.md: Developer & AI Agent Guidelines for CuraOne

> **Target Audience**: Autonomous coding agents (Claude, Gemini 3, Copilot, Cursor, Roo, Windsurf) and software engineers maintaining or extending the CuraOne codebase.
> **Repository Root**: `d:\CuraOne-fyp`

---

## 1. 🤖 Core Invariants & Architectural Non-Negotiables

Before modifying, creating, or refactoring any code in this repository, you **MUST strictly enforce these invariants**:

1. **Zero-Trust Retrieval Boundary**: Vector (`pgvector`) and lexical (`BM25`) candidate searches **must always be pre-filtered at the database query boundary** using `WHERE hospital_id = ANY($authorizedHospitalIds)`.
   - **NEVER** retrieve records across all hospitals and filter in Node.js memory. Post-filtering leaks unauthorized data pointers, risks memory disclosure, and violates HIPAA/GDPR data custody invariants.
2. **Dual-Key Institutional Governance**: Unlocking external hospital records requires **both keys**:
   - **Key 1**: Sovereign Patient Consent (`patient_consents.status = 'APPROVED'`).
   - **Key 2**: Target Custodial Hospital Clearance (`hospital_clearances.status = 'APPROVED'`).
   - *Emergency Exception*: `is_break_glass = true` temporarily bypasses patient consent for strictly **24 hours** with mandatory physician attestation and bi-lateral audit flagging.
3. **Layered Architecture**: Strictly maintain the **Route ➔ Controller ➔ Service ➔ Database** pattern.
   - Controllers handle HTTP parsing, status codes, and input validation using Zod.
   - Services execute pure business logic, Drizzle ORM queries, and transaction management.
   - Never write database queries inside controllers or route handlers.
4. **4 Distinct Actor Roles**:
   - `SYSTEM_ADMIN`: Global platform superuser (stored in `system_admins`).
   - `HOSPITAL`: Institutional node administrator. Credentials (`admin_email`, `password_hash`) are stored **directly on the `hospitals` table**.
   - `DOCTOR`: Clinical practitioner affiliated with a specific `hospital_id` (stored in `doctors`).
   - `PATIENT`: Healthcare record owner holding sovereign rights over consent and disclosure (stored in `patients`).
5. **Sovereign Patient Timeline**: The route `GET /api/patients/me/timeline` must **unconditionally return 100% of records** across all hospitals as `UNLOCKED`. Patients own their entire longitudinal record.
6. **Provider Gated Timeline**: The route `GET /api/patients/:id/timeline` must return external hospital encounters as `LOCKED` with redacted descriptions and empty clinical events (`clinicalEvents: []`) unless an active approved grant exists.
7. **Vector Embeddings Dimension**: Vector embeddings are strictly **768 dimensions**, matching Google Gemini `gemini-embedding-001` (or deterministic fallback vector).
8. **Universal Demo Password**: All seeded synthetic accounts share the exact password: `password123` (bcrypt cost factor 10).
9. **No Silent Bug Fixing**: Do not silently alter existing database schemas or application logic without explicit user instructions.

---

## 2. 🗂️ Repository Topology & Module Responsibilities

```text
CuraOne-fyp/
├── .agents/                                # Agent system memory & rules
│   ├── AGENTS.md                           # Master project memory
│   └── rules/                              # Modular rules (auth, backend, clinical_records, dataset, frontend)
├── backend/                                # Node.js + Express + Drizzle backend
│   ├── src/
│   │   ├── controllers/                    # Zod validation & HTTP response handling
│   │   │   ├── admin.controller.ts         # Hospital provisioning & directory
│   │   │   ├── auth.controller.ts          # Login, patient registration, getMe
│   │   │   ├── grant.controller.ts         # Dual-key consent, break-glass, disputes
│   │   │   ├── health.controller.ts        # Database health check (<5ms) & entity counts
│   │   │   ├── hospital.controller.ts      # Doctor provisioning & staff directory
│   │   │   ├── patient.controller.ts       # Directory search, gated & sovereign timelines
│   │   │   └── rag.controller.ts           # Copilot queries, compare benchmark, vault status
│   │   ├── db/
│   │   │   ├── index.ts                    # PostgreSQL pg pool & Drizzle ORM client
│   │   │   ├── migrate_normalized_grants.ts# Dual-key migration script
│   │   │   ├── schema.ts                   # 10 tables, relations, and pgvector types
│   │   │   └── seed.ts                     # 69-patient multi-hospital cohort seeder
│   │   ├── middlewares/
│   │   │   ├── auth.middleware.ts          # Bearer JWT verification & requireRole guard
│   │   │   ├── error.middleware.ts         # Centralized error handler & Zod formatter
│   │   │   └── notFound.middleware.ts      # 404 handler
│   │   ├── routes/
│   │   │   ├── admin.routes.ts             # /api/admin
│   │   │   ├── auth.routes.ts              # /api/auth
│   │   │   ├── grant.routes.ts             # /api/grants
│   │   │   ├── health.routes.ts            # /api/health
│   │   │   ├── hospital.routes.ts          # /api/hospitals
│   │   │   ├── index.ts                    # Master router mounting /api/*
│   │   │   ├── patient.routes.ts           # /api/patients
│   │   │   └── rag.routes.ts               # /api/rag
│   │   ├── scripts/
│   │   │   ├── indexClinicalChunks.ts      # Embeds encounter chunks into pgvector
│   │   │   ├── realWorldClinicalScenarioTest.ts # End-to-end scenario verification
│   │   │   ├── testHttpEndpoints.ts        # Live HTTP test suite
│   │   │   └── testRagPipeline.ts          # 8-step RAG verification test suite
│   │   ├── services/
│   │   │   ├── admin.service.ts            # Hospital creation & directory queries
│   │   │   ├── auth.service.ts             # Multi-table login & JWT generation
│   │   │   ├── chunking.service.ts         # Structured clinical narrative chunker
│   │   │   ├── gemini.service.ts           # Gemini 3.6 Flash + Embedding + local fallback
│   │   │   ├── grant.service.ts            # Dual-key state machine, break-glass, disputes
│   │   │   ├── health.service.ts           # Lightweight ping (<5ms) & table counts
│   │   │   ├── hospital.service.ts         # Doctor provisioning & listing
│   │   │   ├── patient.service.ts          # Gated provider timeline & sovereign timeline
│   │   │   ├── rag.service.ts              # BM25, pgvector, and Hybrid (RRF) retrieval
│   │   │   └── ragTelemetry.service.ts     # Telemetry logging to CSV/JSONL
│   │   ├── types/
│   │   │   └── auth.types.ts               # AuthUserPayload, UserRole, Express.Request.user
│   │   ├── app.ts                          # Express configuration
│   │   └── index.ts                        # Server entry point & graceful shutdown
│   ├── .env                                # Backend environment configuration
│   ├── package.json                        # Dependencies & scripts
│   └── tsconfig.json                       # TS 7.x, CommonJS, ES2022
├── frontend/                               # Vite 8 + React 19 + Tailwind CSS v4 frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/                      # AdminHospitalsView, AdminAuditView, ProvisionHospitalModal
│   │   │   ├── auth/                       # Quick demo sign-in buttons & register form
│   │   │   ├── copilot/                    # ClinicalCopilotView, RagBenchmarkModal
│   │   │   ├── grants/                     # DoctorGrantsView, RequestGrantModal
│   │   │   ├── hospital/                   # HospitalDoctorsView, Outbound/Inbound Grants, Facility Info
│   │   │   ├── layout/                     # Navbar, DoctorSidebar, HospitalSidebar, PatientSidebar, AdminSidebar
│   │   │   ├── patient/                    # PatientSovereignTimelineView, ConsentInbox, SecurityAuditView
│   │   │   ├── patients/                   # PatientSearchDirectory, PatientTimelineView, RecordEncounterModal
│   │   │   └── ui/                         # shadcn/ui radix-nova components
│   │   ├── context/
│   │   │   └── AuthContext.tsx             # JWT session provider
│   │   ├── lib/
│   │   │   ├── api.ts                      # Axios instance with JWT interceptor & error parsing
│   │   │   └── utils.ts                    # Class name merger (clsx + tailwind-merge)
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx           # Workstation renderer by role
│   │   │   └── LoginPage.tsx               # Login page with demo buttons
│   │   ├── types/                          # Frontend interfaces (auth, grant, patient, rag)
│   │   ├── App.tsx                         # Root app wrapper
│   │   ├── index.css                       # Tailwind v4 directives & OKLCH color palettes
│   │   ├── main.tsx                        # DOM mount
│   │   └── router.tsx                      # Object-based router (react-router-dom v7)
│   ├── package.json                        # Frontend dependencies & scripts
│   └── vite.config.ts                      # Vite configuration
├── curaone_research/                       # Offline benchmark package (Python)
├── dataset/csv/                            # Raw Synthea Massachusetts cohort CSV files
├── research/                               # Live telemetry (CSV/JSONL) & publication plots
├── demo_credentials.txt                    # Reference login accounts
├── DOCUMENTATION.md                        # Comprehensive human-friendly guide
└── walkthrough.md                          # Milestone verification log
```

---

## 3. 💾 Database Schema Reference (`backend/src/db/schema.ts`)

### Primary Tables & Columns

| Table | Drizzle Export | Primary Key | Critical Fields | Foreign Keys |
| :--- | :--- | :--- | :--- | :--- |
| `hospitals` | `hospitals` | `id` (uuid) | `name`, `adminEmail` (unique), `passwordHash`, `city`, `state` | None |
| `doctors` | `doctors` | `id` (uuid) | `name`, `email` (unique), `passwordHash`, `specialty` | `hospitalId` -> `hospitals.id` |
| `patients` | `patients` | `id` (uuid) | `firstName`, `lastName`, `email` (unique), `passwordHash`, `birthdate` | None |
| `encounters` | `encounters` | `id` (uuid) | `startDate`, `endDate`, `encounterClass`, `description`, `reasonDescription` | `patientId` -> `patients.id`<br>`hospitalId` -> `hospitals.id`<br>`doctorId` -> `doctors.id` |
| `clinical_events` | `clinicalEvents` | `id` (uuid) | `eventType` (CONDITION, MEDICATION, ALLERGY, PROCEDURE, CAREPLAN, IMMUNIZATION), `code`, `description` | `encounterId` -> `encounters.id`<br>`patientId` -> `patients.id`<br>`hospitalId` -> `hospitals.id` |
| `access_requests` | `accessRequests` (alias: `accessGrants`) | `id` (uuid) | `purpose`, `status` (PENDING, APPROVED, REJECTED, REVOKED, EXPIRED), `isBreakGlass`, `breakGlassAttestation`, `expiresAt`, `revokedAt` | `patientId` -> `patients.id`<br>`requestingDoctorId` -> `doctors.id`<br>`requestingHospitalId` -> `hospitals.id`<br>`targetHospitalId` -> `hospitals.id` |
| `patient_consents` | `patientConsents` | `id` (uuid) | `status` (PENDING, APPROVED, REJECTED, BYPASSED_BREAK_GLASS), `consentedAt`, `patientNotes`, `isDisputed`, `disputeReason` | `requestId` -> `accessRequests.id`<br>`patientId` -> `patients.id` |
| `hospital_clearances` | `hospitalClearances` | `id` (uuid) | `status` (PENDING, APPROVED, REJECTED), `reviewedByEmail`, `clearedAt`, `rejectionReason`, `flaggedForHostReview`, `hostReviewNotes` | `requestId` -> `accessRequests.id`<br>`targetHospitalId` -> `hospitals.id` |
| `clinical_embeddings`| `clinicalEmbeddings` | `id` (uuid) | `chunkText`, `embedding` (`vector(768)`), `metadata` (`jsonb`) | `patientId` -> `patients.id`<br>`hospitalId` -> `hospitals.id`<br>`encounterId` -> `encounters.id` |
| `system_admins` | `systemAdmins` | `id` (uuid) | `name`, `email` (unique), `passwordHash` | None |

---

## 4. 🌐 API Route Contract & Middleware Reference

All routes are mounted under `/api` in [backend/src/routes/index.ts](file:///d:/CuraOne-fyp/backend/src/routes/index.ts):

| Path | Verb | Controller Handler | Middleware / Role Guard | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | `getHealth` | None | Lightweight ping (`SELECT 1`, <5ms) |
| `/api/health/stats` | `GET` | `getStats` | None | Database entity counts |
| `/api/auth/register` | `POST` | `register` | None | Patient self-registration |
| `/api/auth/login` | `POST` | `login` | None | Multi-role login (checks all 4 tables) |
| `/api/auth/me` | `GET` | `getMe` | `authenticate` | Fetch current session and role profile |
| `/api/admin/hospitals` | `GET` | `listHospitals` | `authenticate`, `requireRole('SYSTEM_ADMIN')` | List all registered hospital nodes |
| `/api/admin/hospitals` | `POST` | `createHospital` | `authenticate`, `requireRole('SYSTEM_ADMIN')` | Provision a new hospital node |
| `/api/hospitals` | `GET` | `getHospitals` | None (Public) | Hospital directory for UI selection |
| `/api/hospitals/doctors` | `GET` | `listDoctors` | `authenticate`, `requireRole('HOSPITAL')` | List doctors employed by hospital node |
| `/api/hospitals/doctors` | `POST` | `createDoctor` | `authenticate`, `requireRole('HOSPITAL')` | Hospital provisions a new doctor |
| `/api/patients/me/timeline` | `GET` | `getMyTimeline` | `authenticate`, `requireRole('PATIENT')` | Sovereign timeline (100% UNLOCKED) |
| `/api/patients/me/profile` | `GET` | `getMyProfile` | `authenticate`, `requireRole('PATIENT')` | Patient personal profile |
| `/api/patients` | `GET` | `searchPatients` | `authenticate`, `requireRole('DOCTOR', 'HOSPITAL', 'SYSTEM_ADMIN')` | Patient directory search with encounter counts |
| `/api/patients/:id` | `GET` | `getPatientById` | `authenticate`, `requireRole('DOCTOR', 'HOSPITAL', 'SYSTEM_ADMIN')` | Demographic profile |
| `/api/patients/:id/timeline` | `GET` | `getProviderTimeline` | `authenticate`, `requireRole('DOCTOR', 'HOSPITAL', 'SYSTEM_ADMIN')` | Gated longitudinal timeline |
| `/api/patients/:id/encounters` | `POST` | `createEncounter` | `authenticate`, `requireRole('DOCTOR')` | Doctor records live visit + events |
| `/api/grants` | `POST` | `createGrant` | `authenticate`, `requireRole('DOCTOR')` | Submit access request (Standard or Break-Glass) |
| `/api/grants` | `GET` | `listGrants` | `authenticate`, `requireRole('DOCTOR', 'HOSPITAL', 'PATIENT', 'SYSTEM_ADMIN')` | Role-scoped access grant list |
| `/api/grants/:id` | `GET` | `getGrantById` | `authenticate`, `requireRole('DOCTOR', 'HOSPITAL', 'PATIENT', 'SYSTEM_ADMIN')` | Single grant details with joined keys |
| `/api/grants/:id/patient-consent` | `PATCH` | `respondToPatientConsent` | `authenticate`, `requireRole('PATIENT')` | Key 1: Sovereign consent decision |
| `/api/grants/:id/hospital-clearance`| `PATCH`| `respondToHospitalClearance`| `authenticate`, `requireRole('HOSPITAL')` | Key 2: Institutional clearance decision |
| `/api/grants/:id/revoke` | `POST` | `revokeGrant` | `authenticate`, `requireRole('PATIENT', 'DOCTOR', 'HOSPITAL')` | Immediate access revocation |
| `/api/grants/:id/flag-dispute` | `POST` | `flagDispute` | `authenticate`, `requireRole('PATIENT', 'HOSPITAL')` | Flag break-glass or suspicious access |
| `/api/rag/query` | `POST` | `queryRagHandler` | `authenticate`, `requireRole('DOCTOR')` | Clinical Copilot Q&A with synthesis |
| `/api/rag/compare` | `POST` | `compareRagHandler` | `authenticate`, `requireRole('DOCTOR')` | BM25 vs Vector vs Hybrid comparison |
| `/api/rag/status/:patientId` | `GET` | `getPatientRagStatusHandler` | `authenticate`, `requireRole('DOCTOR')` | Vault audit (total, authorized, locked) |
| `/api/rag/telemetry` | `GET` | `getRagTelemetryHandler` | `authenticate`, `requireRole('DOCTOR')` | Logged benchmark telemetry records |

---

## 5. 🛠️ Development, Build, Seed & Test Commands

On Windows PowerShell, **always use `npm.cmd`** rather than `npm` to prevent execution policy errors on `npm.ps1`.

### Backend Commands (`cd backend`)
```powershell
# Install dependencies
npm.cmd install

# Run TypeScript typechecker (strict noEmit)
npm.cmd run typecheck

# Start development server with live reload (port 5000)
npm.cmd run dev

# Push schema directly to PostgreSQL
npm.cmd run db:push

# Generate Drizzle migration files
npm.cmd run db:generate

# Apply Drizzle migrations
npm.cmd run db:migrate

# Open Drizzle Studio visual database inspector
npm.cmd run db:studio

# Seed the 69-patient multi-hospital cohort
npm.cmd run db:seed

# Pre-compute and index clinical vector embeddings into pgvector
npm.cmd run rag:index

# Build production CommonJS bundle
npm.cmd run build
```

### Automated Verification Test Suites (`cd backend`)
```powershell
# 1. 8-Step Comprehensive RAG & Access Grant Verification
npx tsx src/scripts/testRagPipeline.ts

# 2. Live HTTP Endpoints & Leakage Verification (Requires backend running on :5000)
npx tsx src/scripts/testHttpEndpoints.ts

# 3. Real-World Multi-Hospital Clinical Scenario Test
npx tsx src/scripts/realWorldClinicalScenarioTest.ts
```

### Frontend Commands (`cd frontend`)
```powershell
# Install dependencies
npm.cmd install

# Run TypeScript typechecker
npm.cmd run typecheck

# Start Vite development server (port 5173)
npm.cmd run dev

# Format code with Prettier
npm.cmd run format

# Run ESLint
npm.cmd run lint

# Build production bundle
npm.cmd run build
```

---

## 6. 📝 Coding Conventions & Architectural Guidelines

### Controller Guidelines
- Controllers must validate incoming data using Zod (`.parse(req.body)`).
- Return standard HTTP status codes:
  - `200 OK`: Successful retrieval or update.
  - `201 Created`: Successful entity creation.
  - `400 Bad Request`: Validation failure or bad parameter.
  - `401 Unauthorized`: Missing or invalid Bearer JWT.
  - `403 Forbidden`: Authenticated user lacks permission or required role.
  - `404 Not Found`: Entity does not exist.
  - `409 Conflict`: Unique constraint violation or duplicate pending request.
- Catch all unhandled exceptions and pass them to `next(error)`.

### Service Layer Guidelines
- Pure business logic and database access only.
- Never read `req` or `res` directly in a service; receive typed parameters.
- Throw error objects with `.statusCode` properties (e.g., `const err: any = new Error(...); err.statusCode = 404; throw err;`).

### Database & Drizzle ORM Guidelines
- Define schema tables strictly in [backend/src/db/schema.ts](file:///d:/CuraOne-fyp/backend/src/db/schema.ts).
- Always use `uuid` primary keys with `.defaultRandom()`.
- Use snake_case in PostgreSQL column names and camelCase in TypeScript keys:
  `hospitalId: uuid('hospital_id').references(() => hospitals.id)`
- Use `pool.query` only for raw SQL vector operations (`<=>`) and tsquery rankings (`ts_rank_cd`), and use Drizzle ORM queries (`db.select().from(...)`) for relational queries.

### Frontend Component & State Guidelines
- Use React 19 functional components with TypeScript.
- Follow object-based routing in [frontend/src/router.tsx](file:///d:/CuraOne-fyp/frontend/src/router.tsx) (`createBrowserRouter`). Do NOT use JSX `<Routes>` trees.
- Use `@tanstack/react-query` v5 for all asynchronous server state fetching.
- Use `shadcn/ui` radix-nova components from `frontend/src/components/ui/`.
- Content icons must use monochrome styles (`text-foreground` or `text-muted-foreground`). The vibrant brand cyan/teal accent is reserved exclusively for the CuraOne navbar brand.

---

## 7. ⚠️ Technical Debt & Known Landmines

When modifying this repository, be vigilant regarding these known quirks:

1. **Zod Version Disparity**:
   - Backend uses **Zod v4** (`"zod": "^4.6.5"`): `z.email('...')` is valid directly.
   - Frontend uses **Zod v3** (`"zod": "^3.25.76"`): must use `z.string().email('...')`.
   - Do not copy-paste raw schemas between backend and frontend without adjusting this syntax.
2. **Backward-Compatibility Aliases**:
   - The table `access_requests` was previously named `access_grants`.
   - In `backend/src/db/schema.ts`, `export const accessGrants = accessRequests;` is preserved for backward compatibility. Always prefer `accessRequests` in new code.
3. **Hardcoded Linux Paths in `curaone_research`**:
   - In `curaone_research/scripts/run_benchmark.py`, lines 6–7 contain hardcoded `/mnt/data/...` paths. If modifying offline benchmark code, update them to relative paths.
4. **Git Safe Directory on Windows**:
   - If running `git` commands results in a "dubious ownership" error, pass `-c safe.directory=D:/CuraOne-fyp` or run `git config --global --add safe.directory D:/CuraOne-fyp`.
5. **Windows PowerShell Execution Policy**:
   - Running `npm` directly can trigger an execution policy error on `npm.ps1`. Always invoke `npm.cmd` in PowerShell on Windows.
6. **Gemini API Key Format**:
   - Google AI Studio keys begin with `AIzaSy...`. If a key is missing or invalid, the deterministic offline fallback synthesizer automatically engages without errors.
