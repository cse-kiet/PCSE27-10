# CuraOne: Decentralized Multi-Hospital Longitudinal EHR with Zero-Trust Contextual RAG

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x%20%7C%207.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.2-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle%20ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-1.5%20Flash%20%7C%20text--embedding--004-8E75B2?logo=google&logoColor=white)](https://ai.google.dev/)

> **Research & Final Year Project (FYP) Core**:  
> CuraOne is a decentralized, multi-hospital electronic health record (EHR) prototype designed to solve cross-institutional medical record fragmentation. It pairs longitudinal clinical data custody with an in-database **Zero-Trust Retrieval-Augmented Generation (RAG)** pipeline. Clinicians can securely query longitudinal history across healthcare networks while strictly enforcing institutional data custody and patient consent at the database index boundary.

---

## 🤖 AI Agent Quickstart & Core Invariants

> [!IMPORTANT]
> **READ THIS BEFORE MODIFYING CODE (Agent Context Injection)**  
> This project is governed by strict architectural invariants. If you are an autonomous coding agent (Claude, Gemini, Copilot, Cursor, Roo), you **must adhere to these rules**:

1. **Zero-Trust Retrieval Boundary**: Vector (`pgvector`) and lexical (`BM25`) candidate searches **must always be pre-filtered at the database query boundary** using `WHERE hospital_id IN ($authorizedHospitalIds)`. **NEVER** retrieve records across all hospitals and filter in Node.js memory. Post-filtering leaks unauthorized data pointers and violates HIPAA custody.
2. **Dual-Key Institutional Governance**: Unlocking external hospital records requires **both keys**:
   - **Key 1**: Sovereign Patient Consent (`patient_consents.status = 'APPROVED'`).
   - **Key 2**: Target Custodial Hospital Clearance (`hospital_clearances.status = 'APPROVED'`).
   - *Emergency Exception*: `is_break_glass = true` temporarily bypasses patient consent for 24 hours with mandatory ER physician attestation and bi-lateral audit flagging.
3. **Layered Architecture**: Strictly maintain the **Route ➔ Controller ➔ Service ➔ Database** pattern. Controllers validate with Zod and handle HTTP responses; services execute pure business logic and Drizzle queries.
4. **4 Distinct Actor Roles**: 
   - `SYSTEM_ADMIN`: Global platform infrastructure & hospital provisioning.
   - `HOSPITAL`: Institutional node administrator (credentials stored directly on the `hospitals` table).
   - `DOCTOR`: Clinical practitioner affiliated with a specific `hospital_id`.
   - `PATIENT`: Healthcare record owner holding sovereign rights over consent and disclosure.
5. **Universal Demo Password**: All seeded synthetic accounts share the exact password: `password123`.
6. **Sovereign Patient Timeline**: The route `GET /api/patients/me/timeline` must **unconditionally return 100% of records** across all hospitals as `UNLOCKED`. Patients own their entire longitudinal record.
7. **Vector Embeddings Dimension**: Vector embeddings are strictly **768 dimensions**, matching Google Gemini `text-embedding-004`.
8. **Frontend Navigation & Routing**: Use `react-router-dom` v7 with object-based `createBrowserRouter` in [frontend/src/router.tsx](file:///d:/CuraOne-fyp/frontend/src/router.tsx). Avoid JSX `<Routes>` component trees.

---

## 📑 Table of Contents

- [1. Research Architecture & Core Chain](#1-research-architecture--core-chain)
- [2. System Architecture & Data Flow](#2-system-architecture--data-flow)
- [3. Repository Directory Topology](#3-repository-directory-topology)
- [4. Database Schema & Relational Model](#4-database-schema--relational-model)
- [5. Zero-Trust Semantic RAG Engine](#5-zero-trust-semantic-rag-engine)
- [6. REST API Reference Contract](#6-rest-api-reference-contract)
- [7. Frontend Architecture & Workstations](#7-frontend-architecture--workstations)
- [8. Research Benchmarks & Empirical Telemetry](#8-research-benchmarks--empirical-telemetry)
- [9. Setup & Installation Guide](#9-setup--installation-guide)
- [10. Demo Credentials & Verification Scripts](#10-demo-credentials--verification-scripts)
- [11. Modular Rule & Documentation Index](#11-modular-rule--documentation-index)

---

## 1. Research Architecture & Core Chain

Traditional healthcare IT forces a dilemma: either keep records isolated in hospital silos (causing fatal diagnostic omissions) or dump records into a centralized health lake (violating institutional sovereignty and creating catastrophic breach risks).

CuraOne proves a third way: **Decentralized Multi-Hospital Custody + Zero-Trust In-Database Gated Semantic Synthesis**.

```
Hospital A / Clinician
        │
        │ 1. Requests longitudinal history for Patient X
        ▼
 Contextual Authorization Layer
        │
        ├─► Key 1: Sovereign Patient Consent (via Patient Identity Portal)
        └─► Key 2: Custodial Clearance (via Target Hospital Admin)
        │
        ▼ (Both Keys Approved OR 24-hr Emergency Break-Glass)
 Active Access Grant Established
        │
        ▼
 Zero-Trust Semantic Retrieval Boundary
        │ (SQL Query Pre-Filtered: WHERE hospital_id IN [Hospital A, Hospital B])
        │
        ├─► Strategy 1: Dense Vector (pgvector Cosine Distance <=> 768-dim)
        ├─► Strategy 2: BM25 Full-Text Search (ts_rank_cd on clinical tsvector)
        └─► Strategy 3: Hybrid Fusion (Reciprocal Rank Fusion, k=60)
        │
        ▼
 Clinical Answer Synthesis (Gemini 1.5 Flash)
        │
        ▼
 Grounded Response + Custodial Provenance Citations
 (e.g. "[Carney Hospital, 2018-04-12] - Essential Hypertension: Lisinopril 10mg")
```

### Core Research Contributions
1. **0.00% Privacy Leakage**: In-database authorization filtering eliminates cross-hospital record leakage entirely, compared to a ~97.2% breach rate under naive unconstrained RAG.
2. **Sub-10ms Retrieval Overhead**: Scoped pgvector queries run in **~1.8ms - 8.1ms**, representing less than 1% of total clinical round-trip response time.
3. **Empirical Pareto Optimum ($K = 5$)**: Captures complete diagnostic/medication history while avoiding the 2x token bloat observed at $K = 10$.
4. **Resilient Offline Architecture**: If external LLM APIs are unreachable, local deterministic 768-dim pseudo-embeddings and heuristic summarization guarantee zero-downtime clinical continuity.

---

## 2. System Architecture & Data Flow

### 2.1 Multi-Hospital Boundary Comparison

```mermaid
flowchart TD
    subgraph NAIVE_BASELINE["❌ Naive / Baseline RAG (High Privacy Risk)"]
        Doctor1["Attending Doctor (Hospital A)"] -->|"Search: Cardiac History"| VectorDB1[("Vector DB (All Hospitals)")]
        VectorDB1 -->|"Unconstrained Top-K Search"| Prompt1["LLM Context Window"]
        Prompt1 --> Leak["🚨 Confirmed Breach:\nHospital B & C confidential records\nleaked to Doctor A (97.2% Leakage)"]
    end

    subgraph CURAONE_PROPOSED["✅ CuraOne Zero-Trust Gated RAG (Proposed)"]
        Doctor2["Attending Doctor (Hospital A)"] --> ScopeResolver["Zero-Trust Scope Resolver"]
        ScopeResolver -->|"Check Employing Hospital + Active Grants"| AuthSet["Authorized IDs: {Hospital A, Hospital B}"]
        AuthSet --> GatedDB[("PostgreSQL + pgvector")]
        GatedDB -->|"SELECT ... WHERE hospital_id = ANY(AuthSet)"| CleanChunks["Authorized Clinical Chunks Only"]
        CleanChunks --> LLM["LLM Grounded Synthesis (Gemini)"]
        LLM --> SafeOutput["🛡️ Verified Safe Output:\n0.00% Privacy Leakage\n+ Explicit Custodial Citations"]
    end
```

### 2.2 Dual-Key Authorization State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: Doctor Submits Request
    
    state PENDING {
        [*] --> WaitingKeys
        WaitingKeys --> PatientApproved: Key 1 Approved
        WaitingKeys --> HospitalApproved: Key 2 Approved
        PatientApproved --> BothApproved: Key 2 Approved
        HospitalApproved --> BothApproved: Key 1 Approved
    }

    PENDING --> REJECTED: Patient OR Hospital Rejects
    BothApproved --> APPROVED: System Activates Grant
    
    APPROVED --> REVOKED: Patient or Provider Revokes
    APPROVED --> EXPIRED: TTL Passes (e.g., 30 Days)

    state BREAK_GLASS {
        [*] --> EmergencyActive: ER Physician Attests Acute Need
        EmergencyActive --> AuditFlagged: Auto-Clamped 24h Window
    }

    PENDING --> BREAK_GLASS: Emergency Override
    BREAK_GLASS --> APPROVED: Immediate Temporary Access
    AuditFlagged --> RetrospectiveDispute: Patient/Target Audits Visit
```

---

## 3. Repository Directory Topology

```text
CuraOne-fyp/
├── .agents/                       # Agent guidelines, project memory, and modular rule books
│   ├── AGENTS.md                  # Master project memory & engineering principles
│   └── rules/                     # Modular guidelines
│       ├── auth.md                # 4-role authentication, JWT payload, demo passwords
│       ├── backend.md             # Controller-Service-Route, Drizzle, error handling
│       ├── clinical_records.md    # Gated longitudinal timeline & dual-key spec
│       ├── dataset.md             # Synthea 69-patient cohort selection & scouting
│       └── frontend.md            # Vite 8 + React 19 + shadcn radix-nova guidelines
├── backend/                       # Node.js + Express + Drizzle backend
│   ├── src/
│   │   ├── controllers/           # HTTP controllers (Zod validation, status handling)
│   │   ├── db/
│   │   │   ├── index.ts           # pg connection pool & Drizzle ORM client
│   │   │   ├── schema.ts          # PostgreSQL tables, relations, and pgvector schemas
│   │   │   └── seed.ts            # Idempotent Synthea cohort scout & database seeder
│   │   ├── middlewares/           # authenticate, requireRole, errorHandler
│   │   ├── routes/                # Modular Express routers mounted under /api
│   │   ├── scripts/               # Test suites, RAG indexing, clinical verification
│   │   │   ├── indexClinicalChunks.ts   # Pre-computes 768-dim embeddings for all encounters
│   │   │   ├── testRagPipeline.ts       # 8-step automated RAG zero-trust verification
│   │   │   ├── testHttpEndpoints.ts     # Live HTTP verification test suite
│   │   │   └── realWorldClinicalScenarioTest.ts # End-to-end clinical workflow
│   │   ├── services/              # Pure business logic layer
│   │   │   ├── auth.service.ts    # Multi-role authentication & JWT issuance
│   │   │   ├── chunking.service.ts# Narrative encounter synthesis & chunk metadata
│   │   │   ├── gemini.service.ts  # Gemini 1.5 Flash + text-embedding-004 + fallback
│   │   │   ├── grant.service.ts   # Dual-Key state machine & break-glass management
│   │   │   ├── patient.service.ts # Gated provider timeline & sovereign patient timeline
│   │   │   ├── rag.service.ts     # BM25, pgvector, and Hybrid (RRF) retrieval engine
│   │   │   └── ragTelemetry.service.ts  # Telemetry logger for paper benchmark runs
│   │   └── types/                 # Express & Drizzle custom type augmentations
│   ├── .env                       # Environment configuration
│   ├── drizzle.config.ts          # Drizzle Kit migration & studio config
│   └── package.json               # Backend dependencies and CLI scripts
├── frontend/                      # Vite 8 + React 19 + Tailwind CSS v4 frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/             # System Admin hospital provisioning & audits
│   │   │   ├── auth/              # Role-switching demo cards & patient registration
│   │   │   ├── copilot/           # Clinical Copilot & FYP RAG Benchmark Lab
│   │   │   ├── grants/            # Doctor access grant management & requests
│   │   │   ├── hospital/          # Hospital admin doctor management & disclosures
│   │   │   ├── layout/            # Navbar, DoctorSidebar, HospitalSidebar, RootLayout
│   │   │   ├── patient/           # Sovereign timeline, consent inbox, dispute modal
│   │   │   ├── patients/          # Doctor patient search directory & timeline view
│   │   │   └── ui/                # shadcn radix-nova UI components
│   │   ├── context/               # AuthContext.tsx (JWT session management)
│   │   ├── lib/                   # api.ts (Axios + JWT interceptor), utils.ts (cn)
│   │   ├── pages/                 # LoginPage.tsx, DashboardPage.tsx
│   │   ├── router.tsx             # createBrowserRouter object-based router
│   │   └── index.css              # Tailwind v4 theme tokens & OKLCH color palettes
│   └── package.json               # Frontend dependencies and dev scripts
├── curaone_research/              # Offline Synthea benchmark package (Python)
│   ├── figures/                   # Offline benchmark charts (Precision, Recall, MRR)
│   ├── results/                   # Offline evaluation CSV metrics
│   ├── scripts/                   # run_benchmark.py, make_figures.py
│   └── README.md                  # Offline benchmark documentation
├── research/                      # Live PostgreSQL/pgvector telemetry & paper figures
│   ├── figures/                   # 300 DPI publication plots (Figures 1-4)
│   │   ├── figure1_privacy_leakage/
│   │   ├── figure2_retrieval_latencies/
│   │   ├── figure3_k_efficiency_pareto/
│   │   └── figure4_context_contamination/
│   ├── rag_benchmark_telemetry.csv # Live execution telemetry (38 test runs)
│   └── rag_benchmark_telemetry.jsonl
├── dataset/                       # Raw Synthea Massachusetts cohort CSV files
├── demo_credentials.txt           # Copy-pasteable test accounts for all 4 roles
├── CuraOne_Gemini_Project_Context.md # Deep historical domain context
├── RAG_BENCHMARK_PLOTTING_CONTEXT.md # Figure plotting specifications & formulas
└── walkthrough.md                 # Step-by-step milestone walkthroughs
```

---

## 4. Database Schema & Relational Model

The persistence layer is implemented in PostgreSQL using **Drizzle ORM** with the **`pgvector`** extension (`vector(768)`).

```mermaid
erDiagram
    hospitals ||--o{ doctors : employs
    hospitals ||--o{ encounters : hosts
    hospitals ||--o{ clinical_events : custodians
    hospitals ||--o{ access_requests : "requesting/target"
    
    patients ||--o{ encounters : attends
    patients ||--o{ clinical_events : owns
    patients ||--o{ access_requests : subjects
    patients ||--o{ patient_consents : grants
    patients ||--o{ clinical_embeddings : indexed

    doctors ||--o{ encounters : conducts
    doctors ||--o{ access_requests : initiates

    encounters ||--o{ clinical_events : contains
    encounters ||--o{ clinical_embeddings : chunked

    access_requests ||--|| patient_consents : "Key 1"
    access_requests ||--|| hospital_clearances : "Key 2"
```

### Table Definitions ([backend/src/db/schema.ts](file:///d:/CuraOne-fyp/backend/src/db/schema.ts))

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| **`hospitals`** | Institutional healthcare facilities (custodians). | `id`, `name`, `city`, `state`, `admin_email`, `password_hash` |
| **`doctors`** | Attending clinical practitioners. | `id`, `hospital_id`, `name`, `specialty`, `email`, `password_hash` |
| **`patients`** | Cohort individuals with sovereign rights over records. | `id`, `first_name`, `last_name`, `birthdate`, `gender`, `email`, `password_hash` |
| **`encounters`** | Clinical visits (Ambulatory, Emergency, Inpatient). | `id`, `patient_id`, `hospital_id`, `doctor_id`, `start_date`, `end_date`, `encounter_class`, `description` |
| **`clinical_events`** | Unified clinical facts tagged with `event_type`. | `id`, `encounter_id`, `patient_id`, `hospital_id`, `event_type` (`CONDITION`, `MEDICATION`, `ALLERGY`, `PROCEDURE`, `CAREPLAN`, `IMMUNIZATION`), `code`, `description` |
| **`access_requests`** | Cross-hospital authorization master requests. | `id`, `patient_id`, `requesting_doctor_id`, `requesting_hospital_id`, `target_hospital_id`, `purpose`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `REVOKED`, `EXPIRED`), `is_break_glass`, `break_glass_attestation`, `expires_at` |
| **`patient_consents`** | **Key 1**: Sovereign patient approval/rejection. | `id`, `request_id`, `patient_id`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `BYPASSED_BREAK_GLASS`), `consented_at`, `is_disputed`, `dispute_reason` |
| **`hospital_clearances`**| **Key 2**: Custodial hospital clearance. | `id`, `request_id`, `target_hospital_id`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `reviewed_by_email`, `flagged_for_host_review` |
| **`clinical_embeddings`**| Semantic RAG vector repository (`pgvector`). | `id`, `patient_id`, `hospital_id`, `encounter_id`, `chunk_text`, `embedding` (`vector(768)`), `metadata` (`jsonb`), GIN full-text index |
| **`system_admins`** | Platform-level superusers. | `id`, `name`, `email`, `password_hash` |

---

## 5. Zero-Trust Semantic RAG Engine

The RAG engine is implemented in [backend/src/services/rag.service.ts](file:///d:/CuraOne-fyp/backend/src/services/rag.service.ts) and supports three distinct search strategies:

### 1. BM25 Lexical Cover Density Search
Uses PostgreSQL Full-Text Search with `to_tsvector('english', chunk_text)` and `plainto_tsquery('english', query)`. Ranking is computed via `ts_rank_cd(chunk_vector, query_vector)`.

### 2. Dense Vector Retrieval (pgvector)
Uses cosine distance similarity (`<=>`) over 768-dimensional normalized embeddings:
```sql
SELECT id, chunk_text, metadata, (1 - (embedding <=> $queryEmbedding)) AS score
FROM clinical_embeddings
WHERE patient_id = $patientId
  AND hospital_id = ANY($authorizedHospitalIds)
ORDER BY embedding <=> $queryEmbedding ASC
LIMIT $topK;
```

### 3. Hybrid Retrieval with Reciprocal Rank Fusion (RRF)
Combines dense semantic understanding with precise lexical keyword matching using standard Information Retrieval Reciprocal Rank Fusion ($k=60$):
$$\text{RRF Score}(d) = \frac{1}{60 + \text{Rank}_{\text{BM25}}(d)} + \frac{1}{60 + \text{Rank}_{\text{Vector}}(d)}$$

### 4. Zero-Downtime Fallback Architecture
Google Gemini 1.5 Flash (`gemini-1.5-flash`) and Google Embeddings (`text-embedding-004`) power production queries. If the API key is not yet configured or is temporarily rate-limited, the system seamlessly engages a deterministic, normalized 768-dimensional vector synthesizer and local rule-based clinical summarizer. **The platform never crashes due to upstream LLM downtime.**

---

## 6. REST API Reference Contract

All API endpoints are mounted under `/api` and require a valid Bearer token header (`Authorization: Bearer <jwt_token>`).

### 6.1 Authentication (`/api/auth`)
- `POST /api/auth/login`: Authenticate as any of the 4 roles. Body: `{ email, password }`.
- `POST /api/auth/register`: Self-registration for patients. Body: `{ firstName, lastName, email, password, birthdate, gender, city, state }`.
- `GET /api/auth/me`: Retrieve currently authenticated user context and role.

### 6.2 Patient Directory & Longitudinal Timelines (`/api/patients`)
- `GET /api/patients?search=...&page=1&limit=10`: Cohort directory with encounter counts (`DOCTOR`, `HOSPITAL`, `SYSTEM_ADMIN`).
- `GET /api/patients/:id`: Patient demographic profile.
- `GET /api/patients/:id/timeline`: **Provider Gated Timeline**. Encounters from external hospitals without active grants return as `LOCKED` with redacted clinical events (`[]`).
- `GET /api/patients/me/timeline`: **Patient Sovereign Timeline**. Returns 100% of encounters as `UNLOCKED` across all hospitals (`PATIENT` only).
- `GET /api/patients/me/profile`: Patient self profile.
- `POST /api/patients/:id/encounters`: Attending physician logs a new clinical visit + diagnoses/prescriptions (`DOCTOR` only).

### 6.3 Dual-Key Access Grants & Governance (`/api/grants`)
- `POST /api/grants`: Doctor submits record access request. Body: `{ patientId, targetHospitalId, purpose, isBreakGlass?, breakGlassAttestation? }`.
- `GET /api/grants`: Auto-scoped list of grants based on caller role.
- `GET /api/grants/:id`: Detailed grant data with joined patient, doctor, and hospital metadata.
- `PATCH /api/grants/:id/patient-consent`: Patient approves or rejects Key 1. Body: `{ action: 'APPROVE' | 'REJECT', patientNotes? }`.
- `PATCH /api/grants/:id/hospital-clearance`: Target hospital admin approves or rejects Key 2. Body: `{ action: 'APPROVE' | 'REJECT', rejectionReason? }`.
- `POST /api/grants/:id/revoke`: Revoke an active grant immediately (`PATIENT`, `DOCTOR`, `HOSPITAL`).
- `POST /api/grants/:id/flag-dispute`: Escalate suspicious emergency access (`PATIENT`, `HOSPITAL`). Body: `{ disputeReason }`.

### 6.4 Semantic RAG & Benchmark Lab (`/api/rag`)
- `POST /api/rag/query`: Doctor executes clinical inquiry for an active patient. Body: `{ patientId, query, strategy: 'BM25' | 'VECTOR' | 'HYBRID', topK: 5 }`.
- `POST /api/rag/compare`: Runs all 3 strategies under both Gated and Baseline conditions. Returns leakage rate, context tokens, and retrieval latencies.
- `GET /api/rag/status/:patientId`: Vault audit (Total chunks, authorized chunks, locked chunks).
- `GET /api/rag/telemetry`: Retrieve logged benchmark runs.

### 6.5 Hospital & Administrative Management
- `GET /api/hospitals/doctors`: List doctors employed by hospital node (`HOSPITAL`).
- `POST /api/hospitals/doctors`: Hospital admin provisions new doctor account (`HOSPITAL`).
- `GET /api/admin/hospitals`: List registered hospital nodes (`SYSTEM_ADMIN`).
- `POST /api/admin/hospitals`: Provision a new hospital node (`SYSTEM_ADMIN`).
- `GET /api/health`: Database connection ping (<5ms).
- `GET /api/health/stats`: Aggregated database entity counts.

---

## 7. Frontend Architecture & Workstations

The frontend is built using **Vite 8**, **React 19**, **Tailwind CSS v4**, and **shadcn/ui** (`radix-nova` preset with headless Radix primitives).

### 4 Dedicated Role Workstations

```text
┌────────────────────────────────────────────────────────────────────────┐
│ CURAONE WORKSTATION ARCHITECTURE                                      │
├───────────────────┬───────────────────┬────────────────────────────────┤
│ Role              │ Primary Sidebar   │ Main Workspace View            │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ DOCTOR            │ Facility & Doctor │ • Patient Directory Search     │
│                   │ Jurisdiction Card │ • Longitudinal Timeline        │
│                   │ Nav: Patients,    │   (Locked vs Unlocked Cards)   │
│                   │ Visits, Grants,   │ • New Clinical Visit Entry     │
│                   │ Copilot [RAG]     │ • AI Copilot & Benchmark Lab   │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ HOSPITAL ADMIN    │ Facility Node     │ • Medical Staff Directory      │
│                   │ Jurisdiction Card │ • Outbound Doctor Requests     │
│                   │                   │ • Inbound Record Disclosures   │
│                   │                   │ • Facility Metadata            │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ PATIENT           │ Sovereign Identity│ • 100% Unlocked Timeline       │
│                   │ Card              │ • Consent Request Inbox        │
│                   │                   │ • Security Audit & Disputes    │
├───────────────────┼───────────────────┼────────────────────────────────┤
│ SYSTEM ADMIN      │ Platform Overview │ • Hospital Node Provisioning   │
│                   │                   │ • Global Audit & Incident Log  │
└───────────────────┴───────────────────┴────────────────────────────────┘
```

### Visual & Design Standards
- **Typography**: Inter & Manrope variable fonts loaded via `@fontsource-variable/*`.
- **Dark Mode**: Managed with `next-themes` using OKLCH color spaces.
- **Icon Neutrality**: Content and timeline icons use monochrome `text-foreground` or `text-muted-foreground`. The vibrant brand cyan/teal accent is reserved strictly for the CuraOne navbar brand.

---

## 8. Research Benchmarks & Empirical Telemetry

The repository includes both an **offline Python benchmark package** ([curaone_research/](file:///d:/CuraOne-fyp/curaone_research/)) and **live PostgreSQL/pgvector telemetry** ([research/](file:///d:/CuraOne-fyp/research/)).

### Empirical Results Summary

| Metric | Proposed Zero-Trust Gated RAG | Naive / Unrestricted Baseline RAG | Clinical Significance |
| :--- | :---: | :---: | :--- |
| **Privacy Breach Rate** | **0.00%** | **97.2%** | Eliminates cross-hospital leakage mathematically. |
| **Retrieval Latency ($K=5$)** | **~4.15 ms** | ~48.20 ms | In-database index scoping accelerates search speed. |
| **Context Contamination ($K=10$)**| **215 Tokens (Clean)** | **829 Tokens (Contaminated)** | Prevents prompt bloating and hallucination risks. |
| **Pareto Optimal Depth** | **$K = 5$** | N/A | Captures full history without token inflation. |

### Generated Publication Figures ([research/figures/](file:///d:/CuraOne-fyp/research/figures/))
- **Figure 1**: Privacy Leakage Rate across $K \in \{3, 5, 10\}$ (0.0% vs 97.2%).
- **Figure 2**: End-to-End Retrieval Latencies (BM25 vs Vector vs Hybrid).
- **Figure 3**: Pareto Frontier of Parameter $K$ (Token Count vs Latency).
- **Figure 4**: LLM Prompt Context Contamination (Clean Tokens vs Leaked Tokens).

---

## 9. Setup & Installation Guide

### Prerequisites
- **Node.js**: v20.x or v22.x LTS
- **PostgreSQL**: v16+ with the **`pgvector`** extension installed
- **npm**: v10+

### Step 1: Clone and Configure Environment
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
*(Note: If no Gemini key is provided, the resilient fallback engine automatically takes over without errors).*

### Step 2: Install Dependencies
```bash
# Backend dependencies
cd backend
npm install

# Frontend dependencies
cd ../frontend
npm install
```

### Step 3: Initialize Database & Seed Synthea Cohort
```bash
cd ../backend

# Push schema directly to PostgreSQL
npm run db:push

# Seed the 69-patient multi-hospital cohort
npm run db:seed

# Pre-compute and index clinical vector embeddings
npm run rag:index
```

### Step 4: Run Development Servers
In terminal 1 (Backend API):
```bash
cd backend
npm run dev
# Running on http://localhost:5000
```

In terminal 2 (Frontend Client):
```bash
cd frontend
npm run dev
# Running on http://localhost:5173
```

---

## 10. Demo Credentials & Verification Scripts

### Universal Demo Password: `password123`

| Role | Email | Description |
| :--- | :--- | :--- |
| **System Admin** | `admin@curaone.health` | Global platform administration |
| **Hospital Admin** | `admin.ef58@hospital.curaone.health` | HealthAlliance Hospitals Inc |
| **Hospital Admin** | `admin.6917@hospital.curaone.health` | Mount Auburn Hospital |
| **Doctor** | `tomas.sauer.3421@curaone.health` | Attending Doctor (HealthAlliance) |
| **Doctor** | `suzette.monahan.c9b3@curaone.health` | Attending Doctor (Mount Auburn) |
| **Patient** | `raye.wunsch.e4f1@patient.curaone.health` | Multi-hospital patient subject |
| **Patient** | `ashton.schmidt.73f1@patient.curaone.health` | Multi-hospital patient subject |

*(The frontend Login page includes **one-click demo login buttons** to instantly sign in as any of these roles without typing credentials).*

### Automated Verification Test Suites
Run these scripts to verify pipeline integrity:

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

## 11. Modular Rule & Documentation Index

For in-depth architectural specifications, refer to the rulebooks in `.agents/rules/`:
- [Backend Architecture & Layered Pattern](file:///d:/CuraOne-fyp/.agents/rules/backend.md)
- [Authentication, JWT & Demo Credentials](file:///d:/CuraOne-fyp/.agents/rules/auth.md)
- [Clinical Records & Longitudinal Access Gating](file:///d:/CuraOne-fyp/.agents/rules/clinical_records.md)
- [Dataset Scouting & Cohort Selection](file:///d:/CuraOne-fyp/.agents/rules/dataset.md)
- [Frontend Architecture & shadcn Standards](file:///d:/CuraOne-fyp/.agents/rules/frontend.md)
- [Offline Research Benchmark Package](file:///d:/CuraOne-fyp/curaone_research/README.md)
- [RAG Empirical Benchmark Plotting Guide](file:///d:/CuraOne-fyp/RAG_BENCHMARK_PLOTTING_CONTEXT.md)

---

## ⚖️ Academic License & Citation
Developed as an advanced Final Year Project (FYP) and healthcare research prototype.  
Synthea™ synthetic clinical data is used under Apache License 2.0.
