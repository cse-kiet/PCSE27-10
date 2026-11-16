# CuraOne: Comprehensive System Documentation & Technical Architecture Guide

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x%20%7C%207.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.2-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle%20ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

---

## 📖 Executive Summary & Project Purpose

**CuraOne** is a full-stack, research-grade electronic health record (EHR) prototype and Final Year Project (FYP). It is designed to resolve a fundamental dilemma in modern digital healthcare:

1. **The Silo Problem**: Patients receive medical care across multiple independent institutions (e.g., primary care clinics, regional community hospitals, specialized surgical centers, and emergency rooms). Because these institutions maintain isolated Electronic Health Record (EHR) systems, a patient's historical diagnoses, medication regimens, and surgical interventions are fragmented. Attending physicians often treat patients without access to external records, leading to adverse drug interactions, duplicate diagnostic procedures, and misdiagnoses.
2. **The Centralization Hazard**: The conventional remedy—aggregating all patient records into a centralized cloud "health data lake"—violates institutional custody, breaches jurisdictional privacy regulations (HIPAA in the US, GDPR in Europe), and creates high-risk single points of failure susceptible to catastrophic data breaches.

**CuraOne resolves this conflict by combining Decentralized Multi-Hospital Data Custody with an In-Database Zero-Trust Retrieval-Augmented Generation (RAG) Engine.**

Hospitals remain autonomous custodians of the records generated within their facilities. Cross-institutional record sharing is governed by an asymmetric **Dual-Key Authorization State Machine** requiring both **Sovereign Patient Consent (Key 1)** and **Custodial Hospital Clearance (Key 2)**. When a clinician queries a patient's longitudinal history, CuraOne's clinical retrieval pipeline enforces this authorization directly at the database query boundary (`WHERE hospital_id IN ($authorizedHospitalIds)`). Records from external, unauthorized facilities are mathematically excluded prior to similarity scoring and context assembly, achieving **0.00% privacy leakage** while delivering clinician-facing answers grounded by verified institutional provenance citations.

---

## 📚 Technical Glossary

To aid new developers and college teammates preparing for FYP viva presentations, the following technical and healthcare terms are defined in the context of CuraOne:

| Term | Technical Definition in CuraOne |
| :--- | :--- |
| **Longitudinal Medical Record** | A chronological, cumulative health record spanning a patient's entire lifetime across multiple healthcare providers and encounters. |
| **Data Custodian** | An institutional hospital node that stores, maintains, and legally protects clinical encounter records generated within its jurisdiction. |
| **Dual-Key Authorization** | A cryptographic and state-machine governance policy where record disclosure requires two independent approvals: the record owner (`patient_consents`) and the custodial facility (`hospital_clearances`). |
| **Break-Glass Emergency** | A legally sanctioned override protocol allowing an attending emergency clinician to temporarily bypass normal patient consent during acute life-threatening situations, triggering strict 24-hour TTL clamps and bi-lateral audit notifications. |
| **RAG (Retrieval-Augmented Generation)** | A paradigm where an LLM is provided with relevant factual context retrieved from a database before generating an answer, preventing hallucinations. |
| **Dense Vector Retrieval** | Using numerical vector embeddings (768 dimensions) to measure conceptual semantic similarity between a clinician's query and clinical notes using cosine distance (`<=>` in `pgvector`). |
| **BM25 Lexical Retrieval** | A probabilistic keyword matching algorithm implemented in PostgreSQL using full-text search dictionaries, `to_tsvector`, `plainto_tsquery`, and `ts_rank_cd` cover density ranking. |
| **Reciprocal Rank Fusion (RRF)** | An Information Retrieval algorithm that merges rankings from disparate search strategies (BM25 + Vector) into a single unified score using the formula $\text{RRF}(d) = \sum \frac{1}{60 + \text{Rank}(d)}$. |
| **In-Database Zero-Trust Boundary** | Filtering out unauthorized data in the SQL `WHERE` clause before vector nearest-neighbor or text search takes place. Contrast with "post-filtering," which retrieves all records into application memory and filters later, risking memory leakage. |
| **Synthea™** | An open-source, synthetic patient generator developed by MITRE that creates realistic, clinically valid medical histories in FHIR and CSV formats without using real protected health information (PHI). |

---

## 🏛️ System Architecture & Data Flow

CuraOne implements a layered, zero-trust architecture spanning a decoupled TypeScript/Node.js backend, a PostgreSQL persistence engine with vector extensions, and a modern React 19 single-page application.

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND CLIENT (SPA)                           │
│     Vite 8 + React 19 + Tailwind CSS v4 + shadcn/ui (radix-nova)       │
│                                                                        │
│   Doctor Workstation   Hospital Workstation   Patient Portal   Admin   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP / JSON (Bearer JWT)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        BACKEND API (EXPRESS 5)                         │
│                                                                        │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │ Middleware Layer: CORS, JWT Auth, Role-Based Access Control     │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
│                                   │                                    │
│   ┌───────────────────────────────▼────────────────────────────────┐   │
│   │ Controller Layer: Zod Input Validation & HTTP Serialization   │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
│                                   │                                    │
│   ┌───────────────────────────────▼────────────────────────────────┐   │
│   │ Service Layer: Pure Business Logic & State Machines           │   │
│   │   • auth.service.ts       • patient.service.ts                 │   │
│   │   • grant.service.ts      • rag.service.ts                     │   │
│   │   • chunking.service.ts   • gemini.service.ts                  │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
│                                   │ Drizzle ORM / pg SQL Pool          │
│                                   ▼                                    │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │ PostgreSQL Database (curaone_db)                               │   │
│   │   • Relational: hospitals, doctors, patients, encounters       │   │
│   │   • Gated State: access_requests, patient_consents, clearances │   │
│   │   • Vector / FTS: clinical_embeddings (pgvector 768-dim + GIN) │   │
│   └────────────────────────────────────────────────────────────────┘   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Context Prompt / Normalized Query
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   EXTERNAL AI / LLM INFERENCE ENGINE                   │
│   Google Gemini API: gemini-3.6-flash & gemini-embedding-001 (768-dim) │
│   (With Deterministic Local Fallback Synthesizer for Zero Downtime)    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 📂 Repository Directory Topology

The repository is structured into modular subsystems:

```text
CuraOne-fyp/
├── .agents/                                # AI Agent guidelines, rules, and skills
│   ├── AGENTS.md                           # Core agent invariants & architectural rules
│   ├── rules/                              # Domain-specific rulebooks
│   │   ├── auth.md                         # 4 actor roles, JWT payload, demo passwords
│   │   ├── backend.md                      # Layered patterns, Drizzle, error conventions
│   │   ├── clinical_records.md             # Custodial timeline gating & dual-key rules
│   │   ├── dataset.md                      # Synthea cohort scouting & unified events
│   │   └── frontend.md                     # Vite 8, React 19, shadcn component standards
│   └── skills/                             # Custom agent skills (frontend-design, react-best-practices)
├── backend/                                # Node.js + Express + TypeScript API server
│   ├── src/
│   │   ├── controllers/                    # Zod schema validation & HTTP status handlers
│   │   │   ├── admin.controller.ts         # Hospital provisioning & admin listing
│   │   │   ├── auth.controller.ts          # Unified multi-role login & registration
│   │   │   ├── grant.controller.ts         # Dual-key consent & break-glass endpoints
│   │   │   ├── health.controller.ts        # Database health ping & table statistics
│   │   │   ├── hospital.controller.ts      # Doctor provisioning & medical staff directory
│   │   │   ├── patient.controller.ts       # Directory search, gated & sovereign timelines
│   │   │   └── rag.controller.ts           # Clinical Copilot Q&A, compare benchmark, status
│   │   ├── db/
│   │   │   ├── index.ts                    # PostgreSQL pg pool & Drizzle ORM client
│   │   │   ├── migrate_normalized_grants.ts# DDL script for dual-key schema transition
│   │   │   ├── schema.ts                   # Master Drizzle schema (10 relational tables)
│   │   │   └── seed.ts                     # Idempotent Synthea cohort scout & seeder
│   │   ├── middlewares/
│   │   │   ├── auth.middleware.ts          # Bearer JWT verification & requireRole guard
│   │   │   ├── error.middleware.ts         # Global error formatting & Zod error mapping
│   │   │   └── notFound.middleware.ts      # 404 handler for unmatched routes
│   │   ├── routes/
│   │   │   ├── admin.routes.ts             # Routes mounted under /api/admin
│   │   │   ├── auth.routes.ts              # Routes mounted under /api/auth
│   │   │   ├── grant.routes.ts             # Routes mounted under /api/grants
│   │   │   ├── health.routes.ts            # Routes mounted under /api/health
│   │   │   ├── hospital.routes.ts          # Routes mounted under /api/hospitals
│   │   │   ├── index.ts                    # Master router mounting all sub-routers
│   │   │   ├── patient.routes.ts           # Routes mounted under /api/patients
│   │   │   └── rag.routes.ts               # Routes mounted under /api/rag
│   │   ├── scripts/
│   │   │   ├── indexClinicalChunks.ts      # Pre-indexes narrative chunks into pgvector
│   │   │   ├── realWorldClinicalScenarioTest.ts # End-to-end clinical workflow script
│   │   │   ├── testHttpEndpoints.ts        # Live HTTP endpoint test suite
│   │   │   └── testRagPipeline.ts          # 8-step RAG verification test suite
│   │   ├── services/
│   │   │   ├── admin.service.ts            # Hospital creation and directory
│   │   │   ├── auth.service.ts             # Password verification & JWT issuance
│   │   │   ├── chunking.service.ts         # Encounter narrative synthesis & provenance headers
│   │   │   ├── gemini.service.ts           # Gemini API client & deterministic offline fallback
│   │   │   ├── grant.service.ts            # Dual-key state transitions, break-glass, disputes
│   │   │   ├── health.service.ts           # Lightweight ping (<5ms) & table counts
│   │   │   ├── hospital.service.ts         # Doctor provisioning logic
│   │   │   ├── patient.service.ts          # Gated provider timeline & sovereign self-timeline
│   │   │   ├── rag.service.ts              # BM25, pgvector, and Hybrid (RRF) search engine
│   │   │   └── ragTelemetry.service.ts     # Disk telemetry logger (CSV/JSONL)
│   │   ├── types/
│   │   │   └── auth.types.ts               # User roles, JWT payload, Express type declaration
│   │   ├── app.ts                          # Express application initialization & middleware setup
│   │   └── index.ts                        # Server entry point & graceful shutdown hooks
│   ├── .env                                # Backend environment configuration
│   ├── drizzle.config.ts                   # Drizzle Kit configuration
│   ├── package.json                        # Backend scripts & runtime dependencies
│   └── tsconfig.json                       # TypeScript compiler options (Target: ES2022, CommonJS)
├── frontend/                               # Vite 8 + React 19 + Tailwind v4 web client
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/                      # System Admin: ProvisionHospitalModal, AdminHospitalsView, AdminAuditView
│   │   │   ├── auth/                       # Demo Quick Sign-in cards & patient registration form
│   │   │   ├── copilot/                    # ClinicalCopilotView, RagBenchmarkModal
│   │   │   ├── grants/                     # DoctorGrantsView, RequestGrantModal
│   │   │   ├── hospital/                   # HospitalDoctorsView, Outbound/Inbound Grants, Facility Info
│   │   │   ├── layout/                     # Navbar, DoctorSidebar, HospitalSidebar, PatientSidebar, AdminSidebar
│   │   │   ├── patient/                    # PatientSovereignTimelineView, ConsentInbox, SecurityAuditView
│   │   │   ├── patients/                   # PatientSearchDirectory, PatientTimelineView, RecordEncounterModal
│   │   │   └── ui/                         # shadcn/ui components (buttons, cards, dialogs, badges, tabs)
│   │   ├── context/
│   │   │   └── AuthContext.tsx             # JWT session provider, login/register methods, auto-logout on 401
│   │   ├── lib/
│   │   │   ├── api.ts                      # Axios instance with JWT interceptor & error parsing
│   │   │   └── utils.ts                    # Class name merger (clsx + tailwind-merge)
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx           # Role-based workstation switcher
│   │   │   └── LoginPage.tsx               # Login, registration, and demo role buttons
│   │   ├── types/                          # Frontend TypeScript interfaces (auth, grant, patient, rag)
│   │   ├── App.tsx                         # Root app wrapper with AuthProvider & QueryClientProvider
│   │   ├── index.css                       # Tailwind CSS v4 directives & OKLCH color palettes
│   │   ├── main.tsx                        # React DOM client entry point
│   │   └── router.tsx                      # Object-based router (react-router-dom v7)
│   ├── package.json                        # Frontend dependencies & scripts
│   └── vite.config.ts                      # Vite configuration with React & Tailwind plugins
├── curaone_research/                       # Offline Synthea benchmark package (Python)
│   ├── figures/                            # Output charts (Precision, Recall, MRR)
│   ├── results/                            # Benchmark CSV metric summaries
│   ├── scripts/                            # run_benchmark.py, make_figures.py, statistical_analysis.py
│   └── README.md                           # Offline benchmark scope and documentation
├── dataset/                                # Raw Synthea Massachusetts CSV files
│   └── csv/                                # allergies, careplans, conditions, encounters, etc.
├── research/                               # Live PostgreSQL/pgvector telemetry & paper figures
│   ├── figures/                            # Publication-grade 300 DPI plots (Figures 1-4)
│   │   ├── figure1_privacy_leakage/
│   │   ├── figure2_retrieval_latencies/
│   │   ├── figure3_k_efficiency_pareto/
│   │   └── figure4_context_contamination/
│   ├── rag_benchmark_telemetry.csv         # Live execution telemetry (38 test runs)
│   └── rag_benchmark_telemetry.jsonl
├── demo_credentials.txt                    # Reference login accounts for all 4 roles
├── CuraOne_Postman_Collection.json         # Postman collection for API verification
└── walkthrough.md                          # Vertical slice milestone verification logs
```

---

## 🗄️ Database Schemas & Relational Model

The persistence layer is implemented in PostgreSQL using **Drizzle ORM** ([backend/src/db/schema.ts](file:///d:/CuraOne-fyp/backend/src/db/schema.ts)) and the **`pgvector`** extension (`vector(768)`).

```mermaid
erDiagram
    hospitals ||--o{ doctors : employs
    hospitals ||--o{ encounters : hosts
    hospitals ||--o{ clinical_events : custodians
    hospitals ||--o{ access_requests : "requesting / target"
    hospitals ||--o{ hospital_clearances : evaluates
    
    patients ||--o{ encounters : attends
    patients ||--o{ clinical_events : owns
    patients ||--o{ access_requests : subjects
    patients ||--o{ patient_consents : evaluates
    patients ||--o{ clinical_embeddings : indexed

    doctors ||--o{ encounters : conducts
    doctors ||--o{ access_requests : initiates

    encounters ||--o{ clinical_events : contains
    encounters ||--o{ clinical_embeddings : chunked

    access_requests ||--|| patient_consents : "Key 1 (Sovereign Consent)"
    access_requests ||--|| hospital_clearances : "Key 2 (Custodial Clearance)"
```

### Table Specifications

#### 1. `hospitals`
Institutional data custodians. Origin hospital administrators log in directly using hospital credentials.
- `id` (`uuid`, Primary Key, default random)
- `name` (`text`, Not Null): Facility legal name (e.g., *HealthAlliance Hospitals Inc*)
- `city` (`text`), `state` (`text`), `phone` (`text`)
- `admin_email` (`text`, Unique): Institutional administrator login
- `password_hash` (`text`): Bcrypt hash of administrator password
- `created_at` (`timestamp`, Default `now()`)

#### 2. `doctors`
Licensed healthcare providers affiliated with a specific custodial hospital.
- `id` (`uuid`, Primary Key, default random)
- `hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `name` (`text`, Not Null): Attending doctor's name (e.g., *Dr. Tomas Sauer*)
- `specialty` (`text`): Clinical discipline (e.g., *General Practice*, *Cardiology*)
- `gender` (`varchar(10)`), `email` (`text`, Unique)
- `password_hash` (`text`), `created_at` (`timestamp`)

#### 3. `patients`
Longitudinal record subjects holding sovereign rights over record disclosure and consent.
- `id` (`uuid`, Primary Key, default random)
- `first_name` (`text`), `last_name` (`text`)
- `birthdate` (`date`), `gender` (`varchar(10)`)
- `city` (`text`), `state` (`text`)
- `email` (`text`, Unique), `password_hash` (`text`)
- `created_at` (`timestamp`)

#### 4. `encounters`
Discrete clinical interactions (Ambulatory, Inpatient, Emergency, Urgent Care).
- `id` (`uuid`, Primary Key, default random)
- `patient_id` (`uuid`, Foreign Key -> `patients.id` ON DELETE CASCADE)
- `hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `doctor_id` (`uuid`, Foreign Key -> `doctors.id` ON DELETE SET NULL)
- `start_date` (`timestamp`, Not Null), `end_date` (`timestamp`)
- `encounter_class` (`text`): e.g., `AMBULATORY`, `EMERGENCY`, `INPATIENT`
- `description` (`text`): Encounter clinical purpose
- `reason_description` (`text`): Patient-reported chief complaint or diagnosis code description
- `created_at` (`timestamp`)

#### 5. `clinical_events`
Unified clinical facts table consolidating observations across 6 medical domains:
- `id` (`uuid`, Primary Key, default random)
- `encounter_id` (`uuid`, Foreign Key -> `encounters.id` ON DELETE CASCADE)
- `patient_id` (`uuid`, Foreign Key -> `patients.id` ON DELETE CASCADE)
- `hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `event_type` (`varchar(30)`): `CONDITION`, `MEDICATION`, `ALLERGY`, `PROCEDURE`, `CAREPLAN`, or `IMMUNIZATION`
- `code` (`text`): Standard medical billing/coding identifier (SNOMED, RxNorm, LOINC)
- `description` (`text`, Not Null): Plaintext clinical description
- `reason_description` (`text`): Contextual reason
- `start_date` (`timestamp`), `end_date` (`timestamp`)
- `created_at` (`timestamp`)

#### 6. `access_requests` (Aliased as `access_grants`)
Master authorization request for cross-hospital clinical record access.
- `id` (`uuid`, Primary Key, default random)
- `patient_id` (`uuid`, Foreign Key -> `patients.id` ON DELETE CASCADE)
- `requesting_doctor_id` (`uuid`, Foreign Key -> `doctors.id` ON DELETE CASCADE)
- `requesting_hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `target_hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `purpose` (`text`, Not Null): Clinical rationale for data request
- `status` (`varchar(20)`): `PENDING`, `APPROVED`, `REJECTED`, `REVOKED`, `EXPIRED`
- `is_break_glass` (`boolean`, Default `false`): Emergency override indicator
- `break_glass_attestation` (`text`): Emergency physician attestation statement
- `created_at` (`timestamp`, Default `now()`)
- `expires_at` (`timestamp`): Time-to-live limit (24 hours for emergency, 7 days default)
- `revoked_at` (`timestamp`): Explicit revocation timestamp

#### 7. `patient_consents` (Key 1)
Sovereign patient consent decision.
- `id` (`uuid`, Primary Key, default random)
- `request_id` (`uuid`, Foreign Key -> `access_requests.id` ON DELETE CASCADE)
- `patient_id` (`uuid`, Foreign Key -> `patients.id` ON DELETE CASCADE)
- `status` (`varchar(25)`): `PENDING`, `APPROVED`, `REJECTED`, `BYPASSED_BREAK_GLASS`
- `consented_at` (`timestamp`), `patient_notes` (`text`)
- `is_disputed` (`boolean`, Default `false`): Escalation flag for retrospective audit
- `dispute_reason` (`text`), `disputed_at` (`timestamp`)
- `created_at` (`timestamp`)

#### 8. `hospital_clearances` (Key 2)
Custodial hospital institutional clearance decision.
- `id` (`uuid`, Primary Key, default random)
- `request_id` (`uuid`, Foreign Key -> `access_requests.id` ON DELETE CASCADE)
- `target_hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `status` (`varchar(20)`): `PENDING`, `APPROVED`, `REJECTED`
- `reviewed_by_email` (`text`), `cleared_at` (`timestamp`)
- `rejection_reason` (`text`)
- `flagged_for_host_review` (`boolean`, Default `false`)
- `host_review_notes` (`text`)
- `created_at` (`timestamp`)

#### 9. `clinical_embeddings`
In-database semantic vector repository for contextual RAG.
- `id` (`uuid`, Primary Key, default random)
- `patient_id` (`uuid`, Foreign Key -> `patients.id` ON DELETE CASCADE)
- `hospital_id` (`uuid`, Foreign Key -> `hospitals.id` ON DELETE CASCADE)
- `encounter_id` (`uuid`, Foreign Key -> `encounters.id` ON DELETE CASCADE)
- `chunk_text` (`text`, Not Null): Complete clinical narrative with provenance header
- `embedding` (`vector(768)`): L2-normalized 768-dimension floating-point embedding
- `metadata` (`jsonb`): Structured encounter details (diagnoses, prescriptions, date, facility)
- `created_at` (`timestamp`)

#### 10. `system_admins`
Platform governance and institutional onboarding superusers.
- `id` (`uuid`, Primary Key, default random)
- `name` (`text`), `email` (`text`, Unique)
- `password_hash` (`text`), `created_at` (`timestamp`)

---

## 🔒 Authentication & Role-Based Access Control (RBAC)

CuraOne implements standard JWT authentication (`jsonwebtoken`) with `Bearer <token>` headers. To prevent magic framework obscurity and ensure college teammates can explain authentication during viva defense, all authentication follows direct, explicit patterns:

### The 4 Actor Roles
1. **`SYSTEM_ADMIN`**: Global platform administrator. Provisions new hospital nodes and audits cross-hospital disputes.
2. **`HOSPITAL`**: Custodial hospital administrator. Credentials (`admin_email`, `password_hash`) are stored directly on the `hospitals` table. Provisions attending doctors and reviews inbound/outbound record clearances.
3. **`DOCTOR`**: Clinical practitioner affiliated with a specific `hospital_id`. Queries patient directories, requests cross-hospital access grants, enters clinical encounters, and interacts with the AI Clinical Copilot.
4. **`PATIENT`**: Healthcare record owner. Holds sovereign self-access (100% unlocked timeline) and approves/rejects Key 1 consent requests.

### Universal Demo Credentials
All synthetic users seeded from the Synthea cohort share the same password:
- **Universal Password**: `password123` (bcrypt cost factor 10)

| Role | Sample Email | Associated Facility / Subject |
| :--- | :--- | :--- |
| **System Admin** | `admin@curaone.health` | Global Platform Infrastructure |
| **Hospital Admin** | `admin.ef58@hospital.curaone.health` | HealthAlliance Hospitals Inc |
| **Hospital Admin** | `admin.6917@hospital.curaone.health` | Mount Auburn Hospital |
| **Doctor** | `tomas.sauer.3421@curaone.health` | Attending Doctor (HealthAlliance) |
| **Doctor** | `suzette.monahan.c9b3@curaone.health` | Attending Doctor (Mount Auburn) |
| **Patient** | `raye.wunsch.e4f1@patient.curaone.health` | Multi-Hospital Patient Cohort Subject |
| **Patient** | `ashton.schmidt.73f1@patient.curaone.health` | Multi-Hospital Patient Cohort Subject |

### JWT Session Flow
1. **Login Request**: `POST /api/auth/login` checks credentials in order across `system_admins`, `hospitals`, `doctors`, and `patients`.
2. **Token Issuance**: Generates a 7-day signed JWT containing:
   ```json
   {
     "id": "3421aa75-dec7-378d-a419-f5979bc63421",
     "email": "tomas.sauer.3421@curaone.health",
     "role": "DOCTOR",
     "name": "Dr. Tomas Sauer",
     "hospitalId": "ef58a2d1-419b-4654-8c01-76033d59ef58"
   }
   ```
3. **Middleware Guards**:
   - `authenticate`: Validates `Authorization: Bearer <token>` and populates `req.user`.
   - `requireRole(...roles)`: Rejects with `403 Forbidden` if caller role is not authorized.

---

## 🔑 Contextual Authorization & The Dual-Key State Machine

Cross-hospital record disclosure is governed by [backend/src/services/grant.service.ts](file:///d:/CuraOne-fyp/backend/src/services/grant.service.ts). 

```mermaid
stateDiagram-v2
    [*] --> PENDING: Doctor Submits Cross-Hospital Request
    
    state PENDING {
        [*] --> WaitingForBothKeys
        WaitingForBothKeys --> Key1Approved: Patient Approves (Key 1)
        WaitingForBothKeys --> Key2Approved: Hospital Clears (Key 2)
        Key1Approved --> BothKeysApproved: Hospital Clears (Key 2)
        Key2Approved --> BothKeysApproved: Patient Approves (Key 1)
    }

    PENDING --> REJECTED: Patient OR Custodial Hospital Rejects
    BothKeysApproved --> APPROVED: System Activates Master Grant
    
    APPROVED --> REVOKED: Patient, Doctor, or Hospital Revokes
    APPROVED --> EXPIRED: Time-To-Live Passes (e.g. 7 Days)

    state BREAK_GLASS_OVERRIDE {
        [*] --> EmergencyActive: Attending Physician Attestation
        EmergencyActive --> Clamped24h: Auto-Clamped to 24 Hours
    }

    PENDING --> BREAK_GLASS_OVERRIDE: Emergency Override Flagged
    BREAK_GLASS_OVERRIDE --> APPROVED: Immediate Temporary Clinical Access
    Clamped24h --> RetrospectiveDispute: Patient Audits & Flags Dispute
```

### The Standard Dual-Key Workflow
1. **Initiation**: An attending doctor at Hospital A submits a request for Patient X's records held at Hospital B (`POST /api/grants`). The master `access_requests` record is created in `PENDING` status. Simultaneously, `patient_consents` (Key 1) and `hospital_clearances` (Key 2) are created in `PENDING` status.
2. **Key 1 (Patient Consent)**: Patient X signs into the Patient Portal, sees the request in their Consent Inbox, and approves it (`PATCH /api/grants/:id/patient-consent` with `{ action: 'APPROVE' }`).
3. **Key 2 (Hospital Clearance)**: Hospital B administrator reviews the request under Inbound Record Disclosures and grants institutional clearance (`PATCH /api/grants/:id/hospital-clearance` with `{ action: 'APPROVE' }`).
4. **Activation**: When both Key 1 and Key 2 are approved, the master request status automatically transitions to `APPROVED`.
5. **Dynamic Unlocking**: When Dr. Sauer queries Patient X's timeline or invokes RAG, Hospital B records immediately appear as `UNLOCKED`.

### Emergency Break-Glass Override Protocol
In acute medical emergencies (e.g., patient unconscious in the emergency department), waiting for patient consent is clinically unacceptable.
- **Trigger**: Doctor submits `POST /api/grants` with `isBreakGlass: true` and a required `breakGlassAttestation`.
- **State Changes**:
  - `patient_consents.status` is set to `BYPASSED_BREAK_GLASS`.
  - `hospital_clearances.status` is set to `APPROVED`.
  - Master `access_requests.status` is set immediately to `APPROVED`.
  - **Strict 24-Hour Clamp**: Expiration (`expires_at`) is automatically clamped to 24 hours (unlike standard 7-day grants).
  - **Audit Logging**: Flagged across both institutional dashboards and the patient's Security Audit tab.
- **Retrospective Dispute Loop**:
  - The patient or target hospital can contest the emergency override at any time via `POST /api/grants/:id/flag-dispute`.
  - Escalate incident for institutional peer review (`flagged_for_host_review = true`) and optionally sever access immediately.

---

## 🔍 Longitudinal Timeline & Custodial Gating

CuraOne implements two distinct views of longitudinal patient history:

### 1. Attending Provider View (`GET /api/patients/:id/timeline`)
Enforces strict custodial access boundaries:
- **Own Facility Records**: Encounters hosted by the doctor's employing hospital (`encounter.hospital_id === doctor.hospital_id`) are unconditionally `UNLOCKED` (`accessReason: 'CUSTODIAL_OWNER'`).
- **External Facility Records (With Active Grant)**: Encounters hosted by an external hospital with an active approved grant are `UNLOCKED` (`accessReason: 'AUTHORIZED_BY_GRANT'`).
- **External Facility Records (No Grant)**: Encounters from external facilities without an active grant are returned as `LOCKED` (`isLocked: true`, `accessReason: 'REQUIRES_CROSS_HOSPITAL_GRANT'`). Sensitive diagnostic descriptions, doctor identifiers, and all clinical events are redacted:
  ```json
  {
    "id": "e0b8fb32-c118-4a9c-9c71-2b814df83c74",
    "hospitalName": "Carney Hospital",
    "startDate": "2018-04-12T00:00:00.000Z",
    "encounterClass": "EMERGENCY",
    "description": "[Protected Cross-Hospital Record - Access Grant Required]",
    "isLocked": true,
    "clinicalEvents": []
  }
  ```

### 2. Patient Sovereign View (`GET /api/patients/me/timeline`)
Patients possess sovereign, unconditional ownership of their health history. When a patient accesses their own timeline, **100% of encounters and clinical events across all network hospitals are returned as UNLOCKED** (`accessReason: 'PATIENT_SOVEREIGN_ACCESS'`).

---

## 🧠 Zero-Trust Semantic RAG Engine

The clinical retrieval and question-answering engine is implemented in [backend/src/services/rag.service.ts](file:///d:/CuraOne-fyp/backend/src/services/rag.service.ts).

### Retrieval Boundary Comparison

```mermaid
flowchart TD
    subgraph NAIVE_BASELINE["❌ Naive / Baseline RAG (High Privacy Risk)"]
        D1["Attending Doctor (Hospital A)"] -->|"Search: Cardiac History"| VDB1[("Vector DB (All Network Hospitals)")]
        VDB1 -->|"Unconstrained Top-K Nearest Search"| P1["Prompt Context Window"]
        P1 --> LEAK["🚨 Confirmed Privacy Breach:\nHospital B & C confidential records\nleaked to Doctor A (97.2% Leakage)"]
    end

    subgraph CURAONE_PROPOSED["✅ CuraOne Zero-Trust Gated RAG (Proposed)"]
        D2["Attending Doctor (Hospital A)"] --> Scope["Zero-Trust Scope Resolver"]
        Scope -->|"Employing Hospital + Active Approved Grants"| AuthSet["Authorized IDs: {Hospital A, Hospital B}"]
        AuthSet --> GatedDB[("PostgreSQL + pgvector")]
        GatedDB -->|"SELECT ... WHERE hospital_id = ANY(AuthSet)"| Chunks["Authorized Clinical Chunks Only"]
        Chunks --> LLM["LLM Grounded Synthesis (Gemini)"]
        LLM --> Safe["🛡️ Verified Safe Output:\n0.00% Privacy Leakage\n+ Custodial Provenance Citations"]
    end
```

### Retrieval Strategies

#### Strategy 1: BM25 Lexical Keyword Search
Uses PostgreSQL Full-Text Search. Encounter chunks are tokenized using `to_tsvector('english', chunk_text)`. Clinician queries are converted via `plainto_tsquery('english', query)`. Candidate scoring is computed via `ts_rank_cd` (Cover Density ranking):
```sql
SELECT ce.id, ce.chunk_text, ce.metadata,
       ts_rank_cd(to_tsvector('english', ce.chunk_text), plainto_tsquery('english', $2)) AS score
FROM clinical_embeddings ce
WHERE ce.patient_id = $1
  AND ce.hospital_id = ANY($3::uuid[])
  AND to_tsvector('english', ce.chunk_text) @@ plainto_tsquery('english', $2)
ORDER BY score DESC
LIMIT $4;
```
*(If exact tsquery yields zero matches due to out-of-vocabulary medical terms, a graceful fallback searches tokenized `ILIKE` substrings).*

#### Strategy 2: Dense Vector Retrieval (pgvector)
Uses 768-dimensional normalized embeddings generated via Gemini (`gemini-embedding-001`). Similarity is computed using the cosine distance operator (`<=>`):
$$\text{Score} = 1 - (\text{embedding} \iff \mathbf{q})$$
```sql
SELECT ce.id, ce.chunk_text, ce.metadata,
       1 - (ce.embedding <=> $2::vector) AS score
FROM clinical_embeddings ce
WHERE ce.patient_id = $1
  AND ce.hospital_id = ANY($3::uuid[])
ORDER BY ce.embedding <=> $2::vector ASC
LIMIT $4;
```

#### Strategy 3: Hybrid Retrieval with Reciprocal Rank Fusion (RRF)
Combines dense semantic understanding with lexical precision. Retrieves top $2K$ candidates from both BM25 and Vector search, then fuses their ranks using the standard Information Retrieval formula ($k=60$):
$$\text{RRF Score}(d) = \frac{1}{60 + \text{Rank}_{\text{BM25}}(d)} + \frac{1}{60 + \text{Rank}_{\text{Vector}}(d)}$$

### Grounded Clinical Synthesis & Citations
Retrieved chunks are formatted with custodial headers and passed to Google Gemini (`gemini-3.6-flash`). The system instruction enforces strict rules:
1. **Mandatory Citations**: Every clinical assertion must cite custodial provenance: `[Hospital Name, YYYY-MM-DD]`.
2. **Zero Speculation**: Facts not present in authorized records must be explicitly noted as "Not documented in authorized records."
3. **Zero Downtime Fallback**: If `GEMINI_API_KEY` is omitted, invalid, or rate-limited, the system engages a deterministic 768-dimension pseudo-embedding generator and a local heuristic clinical summarizer. **The API never crashes due to external AI downtime.**

---

## 📡 REST API Reference Contract

All API endpoints are mounted under `/api` in [backend/src/routes/index.ts](file:///d:/CuraOne-fyp/backend/src/routes/index.ts). Requests requiring authentication must include:
`Authorization: Bearer <jwt_token>`

### 1. Health & Statistics (`/api/health`)
- `GET /api/health`: Ultra-lightweight connection ping (<5ms). Returns `{ status: 'healthy', database: { status: 'connected', latencyMs } }`.
- `GET /api/health/stats`: Aggregated database counts (`systemAdmins`, `hospitals`, `doctors`, `patients`, `encounters`, `clinicalEvents`).

### 2. Authentication (`/api/auth`)
- `POST /api/auth/login`: Authenticate as any role. Body: `{ email, password }`. Returns `{ token, user }`.
- `POST /api/auth/register`: Patient self-registration. Body: `{ firstName, lastName, email, password, birthdate?, gender?, city?, state? }`.
- `GET /api/auth/me`: Fetch currently logged-in user context and role-specific details.

### 3. Patient Cohort Directory & Longitudinal Timelines (`/api/patients`)
- `GET /api/patients`: Search directory with pagination (`?search=...&limit=20&offset=0`). Roles: `DOCTOR`, `HOSPITAL`, `SYSTEM_ADMIN`.
- `GET /api/patients/:id`: Fetch patient demographic profile.
- `GET /api/patients/:id/timeline`: Gated provider timeline. Encounters outside the requesting facility without active grants are returned as `LOCKED`.
- `GET /api/patients/me/timeline`: Sovereign patient timeline (100% UNLOCKED across all network hospitals). Role: `PATIENT`.
- `GET /api/patients/me/profile`: Patient self-demographics. Role: `PATIENT`.
- `POST /api/patients/:id/encounters`: Attending physician logs a new clinical visit + diagnoses/prescriptions. Role: `DOCTOR`.

### 4. Cross-Hospital Access Grants & Dual-Key Governance (`/api/grants`)
- `POST /api/grants`: Doctor submits access request. Body: `{ patientId, targetHospitalId, purpose, durationDays?, isBreakGlass?, breakGlassAttestation? }`. Role: `DOCTOR`.
- `GET /api/grants`: Auto-scoped list of grants based on caller role (`?status=PENDING|APPROVED|...`).
- `GET /api/grants/:id`: Detailed grant data with joined patient, doctor, and hospital metadata.
- `PATCH /api/grants/:id/patient-consent`: Key 1 approval/rejection. Body: `{ status: 'APPROVED' | 'REJECTED', notes? }`. Role: `PATIENT`.
- `PATCH /api/grants/:id/hospital-clearance`: Key 2 approval/rejection. Body: `{ status: 'APPROVED' | 'REJECTED', notes? }`. Role: `HOSPITAL`.
- `POST /api/grants/:id/revoke`: Revoke active grant immediately. Body: `{ reason? }`. Roles: `PATIENT`, `DOCTOR`, `HOSPITAL`.
- `POST /api/grants/:id/flag-dispute`: Escalate suspicious emergency access. Body: `{ reason, alsoRevoke? }`. Roles: `PATIENT`, `HOSPITAL`.

### 5. Zero-Trust Semantic RAG & Benchmark Lab (`/api/rag`)
- `POST /api/rag/query`: Clinician executes clinical query with selected strategy. Body: `{ patientId, query, strategy?: 'BM25' | 'VECTOR' | 'HYBRID', k?: number }`. Role: `DOCTOR`.
- `POST /api/rag/compare`: Comparative benchmark comparing BM25 vs Vector vs Hybrid under both Gated and Baseline conditions. Body: `{ patientId, query, k?: number }`. Role: `DOCTOR`.
- `GET /api/rag/status/:patientId`: Patient vault audit (total chunks, authorized chunks, locked chunks, hospital breakdown). Role: `DOCTOR`.
- `GET /api/rag/telemetry`: Retrieve logged research benchmark telemetry records. Role: `DOCTOR`.

### 6. Hospital Administration (`/api/hospitals`)
- `GET /api/hospitals`: Public directory of registered hospitals (for dropdowns / selectors).
- `GET /api/hospitals/doctors`: Medical staff directory for the caller's hospital. Role: `HOSPITAL`.
- `POST /api/hospitals/doctors`: Provision a new attending doctor. Body: `{ name, email, password, specialty?, gender? }`. Role: `HOSPITAL`.

### 7. Platform Administration (`/api/admin`)
- `GET /api/admin/hospitals`: List all registered hospital nodes. Role: `SYSTEM_ADMIN`.
- `POST /api/admin/hospitals`: Provision a new hospital node. Body: `{ name, adminEmail, password, city?, state?, phone? }`. Role: `SYSTEM_ADMIN`.

---

## 💻 Frontend Architecture & Workstations

The frontend single-page application is built using **Vite 8**, **React 19**, **Tailwind CSS v4**, and **shadcn/ui** (`radix-nova` headless Radix UI primitives).

### Routing & Session Management
- **Object Router**: Configured in [frontend/src/router.tsx](file:///d:/CuraOne-fyp/frontend/src/router.tsx) using React Router DOM v7 `createBrowserRouter`.
- **JWT Axios Interceptor**: Configured in [frontend/src/lib/api.ts](file:///d:/CuraOne-fyp/frontend/src/lib/api.ts). Automatically attaches Bearer tokens and broadcasts `curaone:unauthorized` on 401 status to log out cleanly.
- **Server Cache & Querying**: Powered by `@tanstack/react-query` v5 for reactive state re-fetching.

### The 4 Dedicated Workstations

```text
┌────────────────────────────────────────────────────────────────────────┐
│ CURAONE ROLE WORKSTATIONS                                              │
├───────────────────┬───────────────────┬────────────────────────────────┤
│ Role              │ Sidebar           │ Main Workstation Views         │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ DOCTOR            │ Facility Card     │ • Patient Search Directory     │
│                   │ Nav: Patients,    │ • Longitudinal Timeline View   │
│                   │ Visits, Grants,   │   (Locked/Unlocked Cards)      │
│                   │ Copilot [Live]    │ • AI Clinical Copilot & RAG    │
│                   │                   │ • FYP Comparative Benchmark    │
│                   │                   │ • Live Clinical Visit Logging  │
│                   │                   │ • Cross-Hospital Grant Modal   │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ HOSPITAL ADMIN    │ Facility Node     │ • Medical Staff Directory      │
│                   │ Jurisdiction Card │ • Outbound Doctor Requests     │
│                   │                   │ • Inbound Record Disclosures   │
│                   │                   │ • Facility Profile Info        │
│                   │                   │ • Doctor Provisioning Modal    │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ PATIENT           │ Sovereign Identity│ • 100% Unlocked Timeline       │
│                   │ Card              │ • Key 1 Consent Request Inbox  │
│                   │                   │ • Security Audit & Dispute Log │
│                   │                   │ • Priority Access Severing     │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ SYSTEM ADMIN      │ Global Platform   │ • Hospital Node Directory      │
│                   │ Overview          │ • Hospital Provisioning Modal  │
│                   │                   │ • Network Audit & Incident Log │
└───────────────────┴───────────────────┴────────────────────────────────┘
```

---

## 📊 Research Benchmarks & Empirical Findings

The repository contains two empirical benchmark components:
1. **Offline Benchmark Package** ([curaone_research/](file:///d:/CuraOne-fyp/curaone_research/)): Evaluates 69 patients, 19,657 clinical events, and 370 deterministic queries using a NumPy lexical baseline.
2. **Live Telemetry & Publication Figures** ([research/](file:///d:/CuraOne-fyp/research/)): 38 live queries executed against PostgreSQL/pgvector and logged to `rag_benchmark_telemetry.csv`.

### Empirical Results Summary

| Metric | Proposed Zero-Trust Gated RAG | Naive / Unrestricted Baseline RAG | Clinical Significance |
| :--- | :---: | :---: | :--- |
| **Privacy Breach Rate** | **0.00%** | **97.2%** | Mathematically guarantees cross-hospital record privacy. |
| **Retrieval Latency ($K=5$)** | **~4.15 ms** | ~48.20 ms | Scoped index queries execute faster than table scans. |
| **Context Contamination ($K=10$)**| **215 Tokens (Clean)** | **829 Tokens (Contaminated)** | Prevents prompt bloating and clinician confusion. |
| **Pareto Optimal Depth** | **$K = 5$** | N/A | Captures complete diagnostic history without token waste. |

### Generated Publication Figures ([research/figures/](file:///d:/CuraOne-fyp/research/figures/))
- **Figure 1**: Cross-Hospital Privacy Leakage Rate vs. Retrieval Depth $K \in \{3, 5, 10\}$ (0.0% vs 97.2%).
- **Figure 2**: End-to-End Retrieval Latency across BM25, Dense Vector, and Hybrid RRF.
- **Figure 3**: Pareto Frontier of Parameter $K$ (Token Count vs Latency).
- **Figure 4**: Context Contamination (Clean Tokens vs Leaked Cross-Hospital Tokens).

---

## 🚀 Setup, Configuration & Installation

### System Prerequisites
- **Node.js**: v20.x or v22.x LTS
- **PostgreSQL**: v16+ with the **`pgvector`** extension enabled (`CREATE EXTENSION IF NOT EXISTS vector;`)
- **npm**: v10+ (On Windows PowerShell, run `npm.cmd`)

### Step 1: Clone Repository & Configure Environment
```bash
git clone https://github.com/Nishikantvr123/CuraOne.git
cd CuraOne-fyp
```

Configure `backend/.env`:
```env
DATABASE_URL=postgres://postgres:dev-postgres123@localhost:5432/curaone_db
PORT=5000
JWT_SECRET=curaone-super-secret-jwt-key-for-fyp-research-2026
GEMINI_API_KEY=AIzaSyYourGoogleAiStudioGeminiKeyHere
RAG_TOP_K=5
RAG_STRATEGY=HYBRID
```
*(Note: If no Gemini key is provided, the deterministic local fallback synthesizer operates automatically with 0 errors).*

### Step 2: Install Dependencies
```bash
# Backend dependencies
cd backend
npm.cmd install

# Frontend dependencies
cd ../frontend
npm.cmd install
```

### Step 3: Initialize Database & Seed Synthea Cohort
```bash
cd ../backend

# 1. Push schema tables directly to PostgreSQL
npm.cmd run db:push

# 2. Scout and seed the 69-patient multi-hospital cohort
npm.cmd run db:seed

# 3. Pre-compute and index clinical vector embeddings
npm.cmd run rag:index
```

### Step 4: Run Development Servers
Terminal 1 (Backend API on http://localhost:5000):
```bash
cd backend
npm.cmd run dev
```

Terminal 2 (Frontend Client on http://localhost:5173):
```bash
cd frontend
npm.cmd run dev
```

### Step 5: Run Automated Verification Tests
```bash
cd backend

# 1. 8-Step Comprehensive RAG & Access Grant Verification
npx tsx src/scripts/testRagPipeline.ts

# 2. Live HTTP Endpoints & Leakage Verification
npx tsx src/scripts/testHttpEndpoints.ts

# 3. Real-World Multi-Hospital Clinical Scenario Test
npx tsx src/scripts/realWorldClinicalScenarioTest.ts
```

---

## ⚠️ Known Limitations & Technical Debt

During our repository audit, the following technical quirks and areas for future work were cataloged:

1. **Hardcoded Linux Paths in `curaone_research/scripts/run_benchmark.py`**:
   Lines 6–7 contain hardcoded paths:
   `ROOT = '/mnt/data/curaone_work/CuraOne-2-branch/dataset/csv'`
   `OUT = '/mnt/data/curaone_research'`
   *Remedy*: When running this script outside the original Linux environment, change these paths to relative paths or accept command-line arguments.
2. **Gemini API Key Format in `.env`**:
   The sample key in `backend/.env` uses a Google Cloud / Vertex prefix (`AQ.Ab8RN6...`). Google AI Studio keys begin with `AIzaSy...`. The built-in deterministic fallback synthesizer handles this gracefully without throwing errors.
3. **Zod Version Discrepancy**:
   `backend/package.json` uses `"zod": "^4.6.5"` (Zod v4), where `z.email()` is used directly. `frontend/package.json` uses `"zod": "^3.25.76"` (Zod v3), where `z.string().email()` is required. Keep this difference in mind when sharing validation schemas.
4. **Git Safe Directory on Windows**:
   Due to Windows user SID ownership changes, running `git` commands requires `-c safe.directory=D:/CuraOne-fyp` or executing `git config --global --add safe.directory D:/CuraOne-fyp`.
5. **Windows PowerShell Execution Policy**:
   Running `npm` directly in PowerShell can trigger an execution policy error on `npm.ps1`. Always invoke `npm.cmd` in PowerShell on Windows.

---

## 🎓 Viva & Defense FAQ Guide

**Q1: Why not just store all patient records in a centralized database?**  
*Answer*: In healthcare, hospitals are independent legal entities bound by regulations like HIPAA and GDPR. Centralized databases violate institutional data custody, increase liability, and create single points of failure. CuraOne preserves custodial decentralization while enabling secure, cross-hospital access through authorized in-database RAG.

**Q2: What is the difference between pre-filtering and post-filtering in RAG?**  
*Answer*: In post-filtering, a vector database returns the top-$K$ most similar records across all hospitals, and application code filters out unauthorized ones. If the top-$K$ records all come from unauthorized hospitals, the model receives zero context, and unauthorized data was still loaded into application memory. In CuraOne's pre-filtering, the SQL `WHERE hospital_id = ANY($authorizedIds)` runs at the index level, mathematically guaranteeing 0.00% privacy leakage.

**Q3: How does the Emergency Break-Glass override maintain accountability?**  
*Answer*: Break-Glass temporarily bypasses patient consent for acute emergencies, but it mandates an attending physician attestation, clamps access to strictly 24 hours, logs an immutable record across both hospital dashboards, and alerts the patient with a one-click dispute and priority revocation mechanism.

**Q4: Why combine BM25 and Dense Vector search with Reciprocal Rank Fusion?**  
*Answer*: Dense vectors excel at conceptual similarity (e.g., matching "chest tightness" to "angina pectoris"), while BM25 excels at exact lexical matching (e.g., specific drug names like "Lisinopril 10mg" or lab codes). Reciprocal Rank Fusion ($k=60$) merges their strengths without requiring heuristic score re-normalization.
