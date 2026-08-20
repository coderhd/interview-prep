# Interview Prep Vault & Multi-Agent Interview Buddy

> **Production-Grade Knowledge Base & Autonomous Multi-Agent Interview Preparation Platform**  
> *Targeted for Senior Frontend Engineer (L5/Staff) & Full Stack Developer Roles*

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict_Mode-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Architecture](https://img.shields.io/badge/Architecture-A2A_Orchestrator_--_Specialist-purple)](#multi-agent-system-architecture)
[![Coverage](https://img.shields.io/badge/Knowledge_Base-39_Skills_•_5_Domains-success)](#domain-navigation-hub)
[![Role Focus](https://img.shields.io/badge/Focus-Senior_Frontend_•_Full_Stack-orange)](#role-based-preparation-tracks)

---

## 📌 Executive Overview

This repository is an end-to-end interview preparation system designed for senior and staff engineering roles. It pairs a **Curated Skills Knowledge Base** of 39 in-depth, production-tested markdown guides with an **Autonomous Multi-Agent Interview Buddy** that diagnoses gaps, runs interactive mock interviews, and compiles custom preparation kits.

```
interview-prep/
├── README.md                      # Master Roadmap, Priority Matrix & Navigation Hub
├── docs/                          # Architecture & System Design Specifications
├── skills/                        # 39 Curated Senior/Staff Markdown Knowledge Guides
│   ├── 01-frontend/               # React, Next.js, TypeScript, Zustand, Redux Toolkit, Tailwind, etc.
│   ├── 02-backend-cloud/          # Node.js, Supabase, Firebase, PostgreSQL, Oracle DB, Spring Boot, Docker, GCP, etc.
│   ├── 03-ai-llm-integration/     # OpenAI, Gemini, Groq/Ollama, Vercel AI SDK, Streaming SSE, Structured Outputs, etc.
│   ├── 04-tools-quality/          # Playwright, Jest/RTL, Storybook, Vite/Webpack, CI/CD, ESLint/Prettier, etc.
│   └── 05-engineering-focus/      # Local-First Sync, Core Web Vitals, SOLID Architecture, Design Systems, etc.
├── agent/                         # Multi-Agent Orchestrator & Specialist Engine (TypeScript)
│   ├── src/
│   │   ├── orchestrator/          # MasterInterviewOrchestrator
│   │   ├── agents/                # Domain Specialist Sub-Agents (Frontend, Backend, AI, Arch, Diagnostic, Compiler)
│   │   ├── skills/                # Pluggable Agent Toolkits (ResumeParser, GitHubAnalyzer, CodeEvaluator, RubricGrader, VaultGenerator)
│   │   ├── memory/                # Persistent SQLite / JSON Knowledge Graph & Session Buffer
│   │   └── protocols/             # Typed A2A, A2UI, and AGUI Protocols
│   └── tests/                     # Vitest Unit & Integration Test Suite
└── apps/web/                      # Dynamic Web Interface with A2UI Component Rendering
```

---

## 🎯 Master 3-Tier Prioritization Matrix

Every skill across the candidate profile is classified into three priority tiers based on interview frequency, technical leverage, and seniority signaling:

| Tier | Strategic Focus | Skills Included |
| :--- | :--- | :--- |
| <br>**TIER 1**<br>`Must-Nail Core` | **High-Frequency Technical Screens & Live Coding**<br>Mandatory baseline for any senior frontend or full stack screen. Zero tolerance for hesitation. | • [React](skills/01-frontend/01-react.md)<br>• [Next.js (App Router)](skills/01-frontend/02-nextjs.md)<br>• [TypeScript](skills/01-frontend/03-typescript.md)<br>• [Tailwind CSS](skills/01-frontend/06-tailwind-css.md)<br>• [Core Web Vitals](skills/05-engineering-focus/03-core-web-vitals.md)<br>• [Node.js & Express](skills/02-backend-cloud/01-nodejs-express.md)<br>• [PostgreSQL](skills/02-backend-cloud/04-postgresql.md)<br>• [REST & GraphQL](skills/02-backend-cloud/07-rest-graphql.md)<br>• [Jest & RTL](skills/04-tools-quality/02-jest-rtl.md)<br>• [Design Systems](skills/05-engineering-focus/05-design-systems.md) |
| <br>**TIER 2**<br>`High-Value Differentiators` | **Senior & Staff Architecture Edge**<br>Separates senior engineers from mid-level candidates. Covers modern AI systems, complex state, streaming, and distributed primitives. | • [Streaming SSE](skills/03-ai-llm-integration/05-streaming-sse.md)<br>• [OpenAI APIs](skills/03-ai-llm-integration/01-openai-apis.md)<br>• [Gemini 2.5](skills/03-ai-llm-integration/02-gemini.md)<br>• [Vercel AI SDK](skills/03-ai-llm-integration/04-vercel-ai-sdk.md)<br>• [Structured Outputs](skills/03-ai-llm-integration/06-structured-outputs.md)<br>• [Function Calling](skills/03-ai-llm-integration/07-function-calling.md)<br>• [Zod Schemas](skills/03-ai-llm-integration/08-zod-schemas.md)<br>• [Zustand](skills/01-frontend/04-zustand.md)<br>• [Redux Toolkit](skills/01-frontend/05-redux-toolkit.md)<br>• [WebSockets](skills/01-frontend/07-websockets.md)<br>• [Local-First Sync](skills/05-engineering-focus/02-local-first-sync.md)<br>• [Playwright](skills/04-tools-quality/01-playwright.md)<br>• [Docker](skills/02-backend-cloud/08-docker.md)<br>• [SOLID Architecture](skills/05-engineering-focus/04-solid-architecture.md) |
| <br>**TIER 3**<br>`Specialized & Ecosystem` | **Platform Breadth & Domain Depth**<br>Specialized runtimes, enterprise backend ecosystems, build tools, and local inference models. | • [React Native](skills/01-frontend/09-react-native.md)<br>• [Framer Motion](skills/01-frontend/08-framer-motion.md)<br>• [Supabase](skills/02-backend-cloud/02-supabase.md)<br>• [Firebase](skills/02-backend-cloud/03-firebase.md)<br>• [Oracle DB](skills/02-backend-cloud/05-oracle-db.md)<br>• [Spring Boot](skills/02-backend-cloud/06-spring-boot.md)<br>• [GCP (Google Cloud)](skills/02-backend-cloud/09-gcp.md)<br>• [Groq & Ollama](skills/03-ai-llm-integration/03-groq-ollama.md)<br>• [Prompt Optimization](skills/03-ai-llm-integration/09-prompt-optimization.md)<br>• [Storybook](skills/04-tools-quality/03-storybook.md)<br>• [Vite & Webpack](skills/04-tools-quality/04-vite-webpack.md)<br>• [Git & GitHub](skills/04-tools-quality/05-git-github.md)<br>• [CI/CD Pipelines](skills/04-tools-quality/06-cicd-pipelines.md)<br>• [ESLint & Prettier](skills/04-tools-quality/07-eslint-prettier.md)<br>• [Product Engineering](skills/05-engineering-focus/01-product-engineering.md) |

---

## 🧭 Role-Based Preparation Tracks

### Track A: Senior Frontend Engineer Track (L5/L6 / Staff)

Designed for engineers targeting roles with heavy emphasis on frontend architecture, UI performance, design systems, modern React runtime internals, and AI-enabled frontend user interfaces.

```mermaid
pie title Senior Frontend Prep Weighting
    "Frontend Runtime & React Internals" : 35
    "Performance (Web Vitals) & Design Systems" : 25
    "TypeScript & State Architecture" : 20
    "AI UI & Streaming Integration" : 10
    "Testing (Jest, Playwright) & Tooling" : 10
```

#### Core Study Sequence:
1. **Week 1: Modern React & Next.js Internals**
   - [React](skills/01-frontend/01-react.md) (Fiber reconciliation, lane prioritization, `useActionState`, transitions)
   - [Next.js](skills/01-frontend/02-nextjs.md) (App Router, RSC wire format, streaming SSR, server actions, PPR)
   - [TypeScript](skills/01-frontend/03-typescript.md) (Conditional types, template literal types, AST narrowing, covariance/contravariance)
2. **Week 2: Advanced State, Performance & Design Systems**
   - [Core Web Vitals](skills/05-engineering-focus/03-core-web-vitals.md) (INP optimization, LCP sub-part breakdowns, CLS prevention)
   - [Design Systems](skills/05-engineering-focus/05-design-systems.md) (Radix UI, Tailwind tokens, compound components, accessibility WCAG AAA)
   - [Zustand](skills/01-frontend/04-zustand.md) & [Redux Toolkit](skills/01-frontend/05-redux-toolkit.md) (Transient subscriptions, slice architecture, selectors)
3. **Week 3: Real-Time, AI Streaming & Testing**
   - [Streaming SSE](skills/03-ai-llm-integration/05-streaming-sse.md) & [Vercel AI SDK](skills/03-ai-llm-integration/04-vercel-ai-sdk.md) (Generative UI, backpressure, chunk handling)
   - [WebSockets](skills/01-frontend/07-websockets.md) (Heartbeats, reconnection backoff, pub/sub client architecture)
   - [Jest & RTL](skills/04-tools-quality/02-jest-rtl.md) + [Playwright](skills/04-tools-quality/01-playwright.md) (Component contracts, flakiness elimination)
4. **Week 4: Architecture, Microfrontends & STAR Defense**
   - [SOLID Architecture](skills/05-engineering-focus/04-solid-architecture.md) & [Local-First Sync](skills/05-engineering-focus/02-local-first-sync.md) (CRDTs, optimistic UI, offline storage)
   - Mock interview drills with [DiagnosticAgent](agent/) and STAR defense on AmEx & Convertcart projects.

---

### Track B: Senior Full Stack Developer Track

Designed for candidates expected to design, build, and scale systems end-to-end: from interactive frontend interfaces to resilient microservices, databases, caching layers, and LLM pipelines.

```mermaid
pie title Senior Full Stack Prep Weighting
    "Backend Microservices & Node.js" : 25
    "Databases & Data Modeling (Postgres/SQL)" : 25
    "Frontend & Full Stack Frameworks (Next.js/TS)" : 20
    "AI & LLM Integration (OpenAI/Gemini/Tools)" : 15
    "Cloud, Containers & Infrastructure (Docker/GCP)" : 15
```

#### Core Study Sequence:
1. **Week 1: Full-Stack Architecture & Runtime Primitives**
   - [TypeScript](skills/01-frontend/03-typescript.md) & [Next.js](skills/01-frontend/02-nextjs.md) (End-to-end type safety, Server Actions, middleware)
   - [Node.js & Express](skills/02-backend-cloud/01-nodejs-express.md) (V8 libuv event loop, cluster mode, streams, backpressure)
   - [REST & GraphQL](skills/02-backend-cloud/07-rest-graphql.md) (Idempotency keys, cursor pagination, DataLoader N+1 prevention)
2. **Week 2: Database Scalability, Modeling & Caching**
   - [PostgreSQL](skills/02-backend-cloud/04-postgresql.md) (B-tree & GIN indexing, WAL, transaction isolation levels, row-level locking)
   - [Supabase](skills/02-backend-cloud/02-supabase.md) & [Firebase](skills/02-backend-cloud/03-firebase.md) (RLS policies, realtime change data capture)
   - [Oracle DB](skills/02-backend-cloud/05-oracle-db.md) & [Spring Boot](skills/02-backend-cloud/06-spring-boot.md) (Enterprise transactions, PL/SQL, JPA optimization)
3. **Week 3: AI Tooling, Structured Outputs & Infrastructure**
   - [OpenAI APIs](skills/03-ai-llm-integration/01-openai-apis.md) & [Gemini 2.5](skills/03-ai-llm-integration/02-gemini.md) (Function calling, token economics, context window management)
   - [Structured Outputs](skills/03-ai-llm-integration/06-structured-outputs.md) & [Zod Schemas](skills/03-ai-llm-integration/08-zod-schemas.md) (Schema alignment, constrained decoding)
   - [Docker](skills/02-backend-cloud/08-docker.md) & [GCP](skills/02-backend-cloud/09-gcp.md) (Multi-stage builds, Cloud Run, Pub/Sub, IAM)
4. **Week 4: Distributed Systems Design & Comprehensive Drills**
   - [SOLID Architecture](skills/05-engineering-focus/04-solid-architecture.md) & [Local-First Sync](skills/05-engineering-focus/02-local-first-sync.md)
   - Full stack system design mock interviews (Rate limiters, collaborative editors, AI agent gateways).

---

## 📚 Domain Navigation Hub

All 39 skill guides follow a strict 7-section deep-dive template: **Header Metadata**, **Mental Models & Internals**, **Production Trade-Offs**, **Interview Scenarios (Live Coding + System Design + Debugging)**, **Anti-Patterns**, **Resume STAR Stories**, and **5-Minute Rapid Refresher**.

```
skills/
├── 01-frontend/                 # 9 Guides
├── 02-backend-cloud/            # 9 Guides
├── 03-ai-llm-integration/       # 9 Guides
├── 04-tools-quality/            # 7 Guides
└── 05-engineering-focus/        # 5 Guides
```

### Domain 1: Frontend & Mobile Architecture (`skills/01-frontend/`)
- [01-react.md](skills/01-frontend/01-react.md) `Tier 1` — Fiber reconciler, lane prioritization, concurrent rendering, hook internals, custom hooks.
- [02-nextjs.md](skills/01-frontend/02-nextjs.md) `Tier 1` — App Router, Server Components vs Client Components, RSC wire payload, PPR, caching layers.
- [03-typescript.md](skills/01-frontend/03-typescript.md) `Tier 1` — Type-level computation, conditional & mapped types, branded types, infer keyword, narrowing.
- [04-zustand.md](skills/01-frontend/04-zustand.md) `Tier 2` — Vanilla store closure, selector equality, transient state updates, middleware composition.
- [05-redux-toolkit.md](skills/01-frontend/05-redux-toolkit.md) `Tier 2` — RTK Query, Immer proxy mechanics, normalized state caching, listener middleware.
- [06-tailwind-css.md](skills/01-frontend/06-tailwind-css.md) `Tier 1` — JIT compiler, AST generation, CSS variables token architecture, arbitrary variants.
- [07-websockets.md](skills/01-frontend/07-websockets.md) `Tier 2` — WS protocol handshake, frame parsing, reconnection exponential backoff, heartbeat/ping-pong.
- [08-framer-motion.md](skills/01-frontend/08-framer-motion.md) `Tier 3` — Spring physics, layout animations with FLIP technique, layoutId morphing, GPU layer promotion.
- [09-react-native.md](skills/01-frontend/09-react-native.md) `Tier 3` — Fabric renderer, TurboModules, JSI (JavaScript Interface), bridge-less architecture.

### Domain 2: Backend, Cloud & Data Engineering (`skills/02-backend-cloud/`)
- [01-nodejs-express.md](skills/02-backend-cloud/01-nodejs-express.md) `Tier 1` — Libuv event loop phases, microtask queue priority, stream backpressure, cluster IPC.
- [02-supabase.md](skills/02-backend-cloud/02-supabase.md) `Tier 3` — Postgres extensions, Row Level Security (RLS) policies, Realtime WAL logical decoding, Edge Functions.
- [03-firebase.md](skills/02-backend-cloud/03-firebase.md) `Tier 3` — Firestore document modeling, offline synchronization, Security Rules, Firebase Auth tokens.
- [04-postgresql.md](skills/02-backend-cloud/04-postgresql.md) `Tier 1` — B-Tree/GIN/BRIN indexing, EXPLAIN ANALYZE, MVCC, transaction isolation, connection pooling (PgBouncer).
- [05-oracle-db.md](skills/02-backend-cloud/05-oracle-db.md) `Tier 3` — PL/SQL package optimization, execution plans, table partitioning, enterprise ACID durability.
- [06-spring-boot.md](skills/02-backend-cloud/06-spring-boot.md) `Tier 3` — IoC container, Spring MVC request pipeline, JPA/Hibernate dirty checking, distributed transactions.
- [07-rest-graphql.md](skills/02-backend-cloud/07-rest-graphql.md) `Tier 1` — Idempotent API design, rate limiting (token bucket), GraphQL AST parsing, DataLoader N+1 batching.
- [08-docker.md](skills/02-backend-cloud/08-docker.md) `Tier 2` — Linux cgroups & namespaces, multi-stage caching, rootless containers, distroless image hardening.
- [09-gcp.md](skills/02-backend-cloud/09-gcp.md) `Tier 3` — Cloud Run autoscaling, Cloud Pub/Sub at-least-once delivery, Cloud Storage signed URLs, IAM least-privilege.

### Domain 3: AI & LLM Integration (`skills/03-ai-llm-integration/`)
- [01-openai-apis.md](skills/03-ai-llm-integration/01-openai-apis.md) `Tier 2` — Chat completions API, tokenization (cl100k/o200k), temperature/top-p mechanics, rate limit handling.
- [02-gemini.md](skills/03-ai-llm-integration/02-gemini.md) `Tier 2` — Multimodal tokens, 1M+ context window management, Gemini 2.5 Flash vs Pro latency/cost trade-offs.
- [03-groq-ollama.md](skills/03-ai-llm-integration/03-groq-ollama.md) `Tier 3` — LPUs (Language Processing Units), local GGUF quantization (Q4_K_M vs Q8), Ollama API orchestration.
- [04-vercel-ai-sdk.md](skills/03-ai-llm-integration/04-vercel-ai-sdk.md) `Tier 2` — Core vs UI vs RSC layers, `streamText`, `generateObject`, custom stream transforms.
- [05-streaming-sse.md](skills/03-ai-llm-integration/05-streaming-sse.md) `Tier 2` — Server-Sent Events protocol spec, chunk framing, HTTP/2 multiplexing, `ReadableStream` reader loops.
- [06-structured-outputs.md](skills/03-ai-llm-integration/06-structured-outputs.md) `Tier 2` — JSON Schema constrained grammar decoding, grammar-guided sampler, zero schema drift guarantee.
- [07-function-calling.md](skills/03-ai-llm-integration/07-function-calling.md) `Tier 2` — Tool definition schemas, multi-step tool execution loops, tool call error recovery and injection defense.
- [08-zod-schemas.md](skills/03-ai-llm-integration/08-zod-schemas.md) `Tier 2` — Runtime schema parsing, transformations, refinements, type inference (`z.infer`), OpenAPI bridging.
- [09-prompt-optimization.md](skills/03-ai-llm-integration/09-prompt-optimization.md) `Tier 3` — Few-shot exemplar selection, Chain-of-Thought (CoT), System prompt hardening, prompt compression.

### Domain 4: Engineering Tools, Testing & Quality (`skills/04-tools-quality/`)
- [01-playwright.md](skills/04-tools-quality/01-playwright.md) `Tier 2` — CDP architecture, auto-waiting mechanics, test parallelization, trace viewer debugging, visual regression.
- [02-jest-rtl.md](skills/04-tools-quality/02-jest-rtl.md) `Tier 1` — jsdom boundaries, accessibility-first queries (`getByRole`), asynchronous `waitFor`, mock restoration hygiene.
- [03-storybook.md](skills/04-tools-quality/03-storybook.md) `Tier 3` — Component Driven Development (CDD), CSF3 format, auto-generated documentation, interaction testing.
- [04-vite-webpack.md](skills/04-tools-quality/04-vite-webpack.md) `Tier 3` — Native ESM dev server vs Webpack AST bundle graph, Rollup production bundling, code splitting strategies.
- [05-git-github.md](skills/04-tools-quality/05-git-github.md) `Tier 3` — DAG commit graph, interactive rebase, cherry-pick internals, reflog disaster recovery, merge conflict resolution.
- [06-cicd-pipelines.md](skills/04-tools-quality/06-cicd-pipelines.md) `Tier 3` — GitHub Actions workflows, matrix builds, action caching, artifact upload/download, branch protections.
- [07-eslint-prettier.md](skills/04-tools-quality/07-eslint-prettier.md) `Tier 3` — Flat config architecture, AST lint rule authoring, Prettier format pipeline, parser integration.

### Domain 5: Core Engineering Architecture & System Focus (`skills/05-engineering-focus/`)
- [01-product-engineering.md](skills/05-engineering-focus/01-product-engineering.md) `Tier 3` — Pragmatic trade-offs, A/B testing experimentation engines, feature flag lifecycles, analytics instrumentation.
- [02-local-first-sync.md](skills/05-engineering-focus/02-local-first-sync.md) `Tier 2` — CRDT primitives (Yjs / Automerge), Last-Write-Wins (LWW) conflict resolution, offline queueing.
- [03-core-web-vitals.md](skills/05-engineering-focus/03-core-web-vitals.md) `Tier 1` — INP (Interaction to Next Paint), LCP (Largest Contentful Paint), CLS (Cumulative Layout Shift) sub-part triage.
- [04-solid-architecture.md](skills/05-engineering-focus/04-solid-architecture.md) `Tier 2` — SOLID principles in TypeScript, clean architecture, dependency injection, domain-driven design.
- [05-design-systems.md](skills/05-engineering-focus/05-design-systems.md) `Tier 1` — Multi-brand design token hierarchies, headless accessible primitives, semantic versioning, breaking change migrations.

---

## 🤖 Multi-Agent System Architecture

The `/agent` subsystem is an autonomous, event-driven multi-agent platform designed to conduct technical interviews, evaluate responses, and generate tailored learning kits.

```mermaid
flowchart TD
    Candidate([Candidate User]) <-->|A2UI / AGUI Stream| WebUI[Agent-to-UI Web Dashboard]
    WebUI <-->|WebSocket / SSE| Orchestrator[Master Interview Orchestrator Agent]
    
    subgraph MemoryLayer [Persistent Memory Layer]
        SessionMem[(Session & Turn Buffer)]
        ProfileGraph[(Candidate Knowledge Graph & Progress Store)]
        VaultStore[(Generated Prep Vault Store)]
    end
    
    Orchestrator <--> MemoryLayer
    
    subgraph A2A [A2A Specialist Sub-Agents]
        FrontendAgent[Frontend & Mobile Specialist]
        BackendAgent[Backend & Cloud Specialist]
        AIAgent[AI & LLM Specialist]
        ArchAgent[System Design & Architecture Specialist]
        DiagnosticAgent[Adaptive Assessment Agent]
        CompilerAgent[Curriculum & Vault Compiler Agent]
    end
    
    Orchestrator <-->|A2A Typed Protocol| A2A
    A2A <--> MemoryLayer
```

### Agent Roles & Specialization:
1. **`MasterInterviewOrchestrator`**: Coordinates interview lifecycle, routes candidate queries to specialists, manages state machines, and enforces timeouts.
2. **`DiagnosticAgent`**: Computes dynamic skill radar, selects calibrated adaptive questions, and tracks difficulty ladders.
3. **`FrontendAgent`**: Evaluates React/Next.js internals, UI rendering loops, state management, and CSS architectures.
4. **`BackendAgent`**: Assesses Node.js event loops, database schemas, indexing, concurrency, and API contracts.
5. **`AIAgent`**: Probes LLM integration patterns, streaming protocols, token economics, and structured outputs.
6. **`ArchitectureAgent`**: Evaluates system design, scalability trade-offs, SOLID patterns, and failure modes.
7. **`CompilerAgent`**: Aggregates diagnostic results, identifies critical gaps, and compiles personalized markdown vaults.

### Agent Toolkits & Skills:
- **`ResumeParserSkill`**: Extracts claimed skills, career timeline, and project metrics.
- **`GitHubAnalyzerSkill`**: Inspects repositories, languages, commit frequencies, and architectural patterns.
- **`CodeEvaluatorSkill`**: Executes automated syntax/type checks and test assertions against candidate live code.
- **`RubricGraderSkill`**: Evaluates architectural responses against strict calibrated Zod rubrics.
- **`VaultGeneratorSkill`**: Emits tailored study schedules, drill flashcards, and cheat sheets.

---

## ⚡ Quick Start: Running the Interview Buddy Agent

### Prerequisites
- Node.js 20+ LTS
- npm or pnpm

### Installation
```bash
# Clone the repository
git clone https://github.com/your-username/interview-prep.git
cd interview-prep

# Install agent dependencies
cd agent
npm install
```

### Run Tests
```bash
# Run unit & integration test suites
npm test
```

### Run Interactive CLI Assessment
```bash
# Start the CLI Interview Buddy
npm run start -- --role="frontend" --seniority="senior"
```

---

## 💼 Resume STAR Project Mapping

To maximize interview leverage, each skill guide connects directly to production stories from five primary candidate projects:

| Project | Primary Focus & Domain | Key Skills Mapped |
| :--- | :--- | :--- |
| **American Express (AmEx)** | High-scale enterprise frontend, design systems, Web Vitals, micro-frontends | [React](skills/01-frontend/01-react.md), [TypeScript](skills/01-frontend/03-typescript.md), [Core Web Vitals](skills/05-engineering-focus/03-core-web-vitals.md), [Design Systems](skills/05-engineering-focus/05-design-systems.md), [Jest/RTL](skills/04-tools-quality/02-jest-rtl.md) |
| **Convertcart** | High-throughput e-commerce widgets, real-time analytics, A/B testing engines | [Vite/Webpack](skills/04-tools-quality/04-vite-webpack.md), [Product Engineering](skills/05-engineering-focus/01-product-engineering.md), [Node.js](skills/02-backend-cloud/01-nodejs-express.md), [WebSockets](skills/01-frontend/07-websockets.md) |
| **Lekhan** | Real-time collaborative editor, local-first data sync, CRDT conflict resolution | [Local-First Sync](skills/05-engineering-focus/02-local-first-sync.md), [Zustand](skills/01-frontend/04-zustand.md), [WebSockets](skills/01-frontend/07-websockets.md), [Tailwind CSS](skills/01-frontend/06-tailwind-css.md) |
| **DIYPC** | Full stack e-commerce PC configurator, PostgreSQL relational schema, Docker | [Next.js](skills/01-frontend/02-nextjs.md), [PostgreSQL](skills/02-backend-cloud/04-postgresql.md), [Docker](skills/02-backend-cloud/08-docker.md), [REST & GraphQL](skills/02-backend-cloud/07-rest-graphql.md) |
| **VahanSaathi** | AI-driven automotive assistant, streaming LLM chat, structured vehicle diagnostics | [OpenAI APIs](skills/03-ai-llm-integration/01-openai-apis.md), [Streaming SSE](skills/03-ai-llm-integration/05-streaming-sse.md), [Vercel AI SDK](skills/03-ai-llm-integration/04-vercel-ai-sdk.md), [Zod](skills/03-ai-llm-integration/08-zod-schemas.md) |

---

## 🛠️ Code Style & Engineering Standards

- **TypeScript**: Strict mode enabled (`"strict": true`, `"noImplicitAny": true`).
- **Indentation**: Tabs for indentation, single quotes for strings.
- **Formatting**: Space after keywords, strict equality `===`, zero unnecessary type assertions.
- **Documentation**: GitHub-flavored alerts (`> [!IMPORTANT]`, `> [!TIP]`, `> [!WARNING]`), comprehensive diagrams, and production-grade code examples with complete error handling.
