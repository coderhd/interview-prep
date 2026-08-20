# Curated Skills Knowledge Base (`/skills/`)

> **39 Senior & Staff Production-Grade Deep Dive Preparation Guides**  
> *Structured Study Guidelines, Domain Checklists & Self-Assessment Rubric*

[![Knowledge Base](https://img.shields.io/badge/Guides-39_Total-success)](#-master-domain-checklist)
[![Architecture](https://img.shields.io/badge/Standard-7--Part_Template-blue)](#-the-standardized-7-section-guide-anatomy)
[![Target](https://img.shields.io/badge/Target-Senior_Frontend_•_Full_Stack-orange)](#-self-assessment-rubric--readiness-scoring)

---

## 📖 Overview

The `/skills/` directory contains an exhaustive, production-grade knowledge base specifically engineered for **Senior Frontend (L5/L6, Staff)** and **Senior Full Stack Developer** technical interviews.

Unlike generic cheat sheets or basic trivia collections, every guide in this vault provides **internals-first mental models**, **production trade-off matrices**, **live coding implementations in strict TypeScript**, **system design architectures**, **real-world debugging post-mortems**, and **resume STAR stories**.

---

## 🔬 The Standardized 7-Section Guide Anatomy

Every single guide in this repository adheres strictly to a 7-section template designed to systematically prepare you for any interview format (screening, live coding, system design, architectural defense, or behavioral):

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Header Metadata (Domain, Tier, Roles, Projects)          │
├─────────────────────────────────────────────────────────────┤
│ 2. Mental Model & Runtime Internals (Fiber, Event Loop, etc)│
├─────────────────────────────────────────────────────────────┤
│ 3. Production Trade-Offs & Scaling Constraints              │
├─────────────────────────────────────────────────────────────┤
│ 4. Senior & Staff Interview Scenarios                       │
│    ├─ Conceptual Deep Dives (3-5 questions)                 │
│    ├─ Live Coding Challenge (Strict TS + Edge Cases)        │
│    ├─ System Design & Scalability Scenario                  │
│    └─ Real-World Root Cause Analysis / Debugging Post-Mortem│
├─────────────────────────────────────────────────────────────┤
│ 5. Anti-Patterns & Interviewer Traps (Defensive Strategies) │
├─────────────────────────────────────────────────────────────┤
│ 6. Resume STAR Project Talking Points (AmEx, Lekhan, etc.)  │
├─────────────────────────────────────────────────────────────┤
│ 7. 5-Minute Rapid Refresher (Pre-Interview Cheat Sheet)     │
└─────────────────────────────────────────────────────────────┘
```

### Breakdown of Guide Sections:
1. **Header Metadata**: Identifies domain classification, priority tier (`Tier 1`, `Tier 2`, `Tier 3`), target role suitability, and linked resume projects.
2. **Mental Model & Internal Architecture**: Core runtime mechanics, memory management, scheduler lane mechanics, data structures, and protocol handshakes visualized with Mermaid diagrams.
3. **Production Decisions & Trade-Offs**: When to adopt vs. avoid, performance limits, memory overhead, and failure mitigation strategies.
4. **Senior & Staff Interview Scenarios**:
   - **Deep Conceptual Questions**: Architectural explanations with zero buzzword fluff.
   - **Live Coding Challenge**: Complete, type-safe implementation with test cases, time/space complexity analysis, and edge case handling.
   - **System Design Scenario**: High-level and component-level architecture for high-throughput enterprise systems.
   - **Debugging & Root Cause Analysis**: Step-by-step triage of insidious production race conditions, memory leaks, or rendering thrash.
5. **Common Anti-Patterns & Interviewer Traps**: Misconceptions, footguns, and how to counter aggressive interviewer trap questions.
6. **Resume Talking Points (STAR Method)**: Situation, Task, Action, and Result mapped directly to candidate resume projects (*American Express*, *Convertcart*, *Lekhan*, *DIYPC*, *VahanSaathi*).
7. **5-Minute Rapid Refresher**: Dense bullet points for immediate review 10 minutes before a live interview loop.

---

## ✅ Master Domain Checklist

Use this checklist to track your preparation across all 39 skills.

### Domain 1: Frontend & Mobile Architecture (`skills/01-frontend/`)

| Status | Guide | Priority Tier | Target Focus | Core Topics |
| :---: | :--- | :---: | :--- | :--- |
| [ ] | [01-react.md](01-frontend/01-react.md) | `Tier 1` | Senior FE / FS | Fiber reconciliation, lanes, `useActionState`, transitions, concurrency |
| [ ] | [02-nextjs.md](01-frontend/02-nextjs.md) | `Tier 1` | Senior FE / FS | App Router, RSC wire format, streaming SSR, server actions, PPR |
| [ ] | [03-typescript.md](01-frontend/03-typescript.md) | `Tier 1` | Senior FE / FS | Type-level computation, conditional types, template literals, AST narrowing |
| [ ] | [04-zustand.md](01-frontend/04-zustand.md) | `Tier 2` | Senior FE | Vanilla store closure, transient updates, selector equality, slice pattern |
| [ ] | [05-redux-toolkit.md](01-frontend/05-redux-toolkit.md) | `Tier 2` | Senior FE / FS | RTK Query, Immer proxy mechanics, cache normalization, listener middleware |
| [ ] | [06-tailwind-css.md](01-frontend/06-tailwind-css.md) | `Tier 1` | Senior FE / FS | JIT engine, CSS variables token architecture, arbitrary variants, container queries |
| [ ] | [07-websockets.md](01-frontend/07-websockets.md) | `Tier 2` | Senior FE / FS | Framing, exponential backoff reconnect, ping-pong heartbeats, multiplexing |
| [ ] | [08-framer-motion.md](01-frontend/08-framer-motion.md) | `Tier 3` | Senior FE | FLIP layout animations, spring physics, layoutId morphing, GPU layer promotion |
| [ ] | [09-react-native.md](01-frontend/09-react-native.md) | `Tier 3` | Senior Mobile / FE | Fabric renderer, TurboModules, JSI bridge-less architecture, Hermes engine |

### Domain 2: Backend, Cloud & Data Engineering (`skills/02-backend-cloud/`)

| Status | Guide | Priority Tier | Target Focus | Core Topics |
| :---: | :--- | :---: | :--- | :--- |
| [x] | [01-nodejs-express.md](02-backend-cloud/01-nodejs-express.md) | `Tier 1` | Full Stack | Libuv event loop, microtask queues, stream backpressure, cluster IPC |
| [x] | [02-supabase.md](02-backend-cloud/02-supabase.md) | `Tier 3` | Full Stack | Postgres RLS, Realtime CDC (WAL), Edge Functions, Auth session handling |
| [x] | [03-firebase.md](02-backend-cloud/03-firebase.md) | `Tier 3` | Full Stack / Mobile | Firestore document modeling, offline synchronization, Security Rules, Auth tokens |
| [x] | [04-postgresql.md](02-backend-cloud/04-postgresql.md) | `Tier 1` | Full Stack | B-Tree & GIN indexing, MVCC, transaction isolation, PgBouncer pooling |
| [x] | [05-oracle-db.md](02-backend-cloud/05-oracle-db.md) | `Tier 3` | Enterprise FS | PL/SQL package optimization, execution plans, partitioning, enterprise ACID |
| [x] | [06-spring-boot.md](02-backend-cloud/06-spring-boot.md) | `Tier 3` | Enterprise FS | IoC container, Spring MVC pipeline, JPA dirty checking, distributed transactions |
| [x] | [07-rest-graphql.md](02-backend-cloud/07-rest-graphql.md) | `Tier 1` | Full Stack | Idempotency keys, cursor pagination, token bucket rate limiting, DataLoader N+1 |
| [x] | [08-docker.md](02-backend-cloud/08-docker.md) | `Tier 2` | Full Stack | Cgroups & namespaces, multi-stage build caching, distroless hardening |
| [x] | [09-gcp.md](02-backend-cloud/09-gcp.md) | `Tier 3` | Full Stack | Cloud Run autoscaling, Pub/Sub delivery, Cloud Storage signed URLs, IAM |

### Domain 3: AI & LLM Integration (`skills/03-ai-llm-integration/`)

| Status | Guide | Priority Tier | Target Focus | Core Topics |
| :---: | :--- | :---: | :--- | :--- |
| [x] | [01-openai-apis.md](03-ai-llm-integration/01-openai-apis.md) | `Tier 2` | AI / Full Stack | Chat completions, token mechanics, temperature/top-p, rate limit backoff |
| [x] | [02-gemini.md](03-ai-llm-integration/02-gemini.md) | `Tier 2` | AI / Full Stack | Multimodal tokens, 1M+ context window, Flash vs Pro latency/cost trade-offs |
| [x] | [03-groq-ollama.md](03-ai-llm-integration/03-groq-ollama.md) | `Tier 3` | AI / Full Stack | LPUs, local GGUF quantization (Q4_K_M vs Q8), Ollama API orchestration |
| [x] | [04-vercel-ai-sdk.md](03-ai-llm-integration/04-vercel-ai-sdk.md) | `Tier 2` | AI / Senior FE | Core vs UI vs RSC layers, `streamText`, `generateObject`, Generative UI |
| [x] | [05-streaming-sse.md](03-ai-llm-integration/05-streaming-sse.md) | `Tier 2` | AI / Senior FE | SSE protocol, chunk framing, HTTP/2 multiplexing, `ReadableStream` loops |
| [x] | [06-structured-outputs.md](03-ai-llm-integration/06-structured-outputs.md) | `Tier 2` | AI / Full Stack | Constrained grammar decoding, JSON Schema validation, zero drift guarantee |
| [x] | [07-function-calling.md](03-ai-llm-integration/07-function-calling.md) | `Tier 2` | AI / Full Stack | Tool schemas, multi-step execution loops, error recovery, injection defense |
| [x] | [08-zod-schemas.md](03-ai-llm-integration/08-zod-schemas.md) | `Tier 2` | Senior FE / FS | Runtime parsing, refinements, transforms, type inference (`z.infer`), OpenAPI |
| [x] | [09-prompt-optimization.md](03-ai-llm-integration/09-prompt-optimization.md) | `Tier 3` | AI Engineering | Few-shot exemplars, Chain-of-Thought (CoT), system hardening, compression |

### Domain 4: Engineering Tools, Testing & Quality (`skills/04-tools-quality/`)

| Status | Guide | Priority Tier | Target Focus | Core Topics |
| :---: | :--- | :---: | :--- | :--- |
| [ ] | [01-playwright.md](04-tools-quality/01-playwright.md) | `Tier 2` | QA / Senior FE | CDP architecture, auto-waiting, parallelization, trace viewer, visual regression |
| [ ] | [02-jest-rtl.md](04-tools-quality/02-jest-rtl.md) | `Tier 1` | Senior FE / FS | jsdom boundaries, accessibility queries (`getByRole`), asynchronous `waitFor` |
| [ ] | [03-storybook.md](04-tools-quality/03-storybook.md) | `Tier 3` | Senior FE | Component Driven Development (CDD), CSF3 format, interaction testing |
| [ ] | [04-vite-webpack.md](04-tools-quality/04-vite-webpack.md) | `Tier 3` | Senior FE / Tooling | Native ESM dev server vs AST bundle graph, Rollup bundling, code splitting |
| [ ] | [05-git-github.md](04-tools-quality/05-git-github.md) | `Tier 3` | All Roles | DAG commit graph, interactive rebase, cherry-pick, reflog recovery, conflicts |
| [ ] | [06-cicd-pipelines.md](04-tools-quality/06-cicd-pipelines.md) | `Tier 3` | DevOps / FS | GitHub Actions, matrix builds, action caching, artifacts, branch protections |
| [ ] | [07-eslint-prettier.md](04-tools-quality/07-eslint-prettier.md) | `Tier 3` | Senior FE / Tooling | Flat config architecture, AST lint rule authoring, Prettier format pipeline |

### Domain 5: Core Engineering Architecture & System Focus (`skills/05-engineering-focus/`)

| Status | Guide | Priority Tier | Target Focus | Core Topics |
| :---: | :--- | :---: | :--- | :--- |
| [ ] | [01-product-engineering.md](05-engineering-focus/01-product-engineering.md) | `Tier 3` | Senior FE / FS | Pragmatic trade-offs, A/B testing engines, feature flags, telemetry instrumentation |
| [ ] | [02-local-first-sync.md](05-engineering-focus/02-local-first-sync.md) | `Tier 2` | Senior FE / FS | CRDT primitives (Yjs/Automerge), Last-Write-Wins (LWW), offline queues |
| [ ] | [03-core-web-vitals.md](05-engineering-focus/03-core-web-vitals.md) | `Tier 1` | Senior FE | INP (Interaction to Next Paint), LCP sub-part breakdowns, CLS root causes |
| [ ] | [04-solid-architecture.md](05-engineering-focus/04-solid-architecture.md) | `Tier 2` | Senior FE / FS | SOLID principles in TypeScript, clean architecture, dependency injection |
| [ ] | [05-design-systems.md](05-engineering-focus/05-design-systems.md) | `Tier 1` | Senior FE | Multi-brand token hierarchies, headless primitives, semantic versioning |

---

## 📊 Self-Assessment Rubric & Readiness Scoring

To measure your interview readiness, evaluate each skill on the following 4-level competency rubric:

```mermaid
graph LR
    L1[Level 1: Familiar] --> L2[Level 2: Working Knowledge]
    L2 --> L3[Level 3: Senior Practitioner]
    L3 --> L4[Level 4: Staff / Principal Architect]
```

### Competency Levels:
- **Level 1: Familiar (Score: 1)**: Understands high-level concepts and basic API usage. Can build simple components/endpoints with documentation.
- **Level 2: Working Knowledge (Score: 2)**: Comfortable writing production code, debugging common errors, and using standard patterns.
- **Level 3: Senior Practitioner (Score: 3)**: Deep understanding of runtime internals, memory constraints, edge cases, performance profiling, and trade-offs. Can defend architecture decisions in live interviews.
- **Level 4: Staff / Architect (Score: 4)**: Can design complex distributed or UI systems from scratch, author custom frameworks/tooling, handle catastrophic failure modes, and mentor senior engineers.

### Interview Readiness Target Thresholds:

```
Target Score = (Sum of Competency Scores / Maximum Possible Score) * 100
```

- **Senior Frontend Engineer Screen Readiness**:
  - **Tier 1 Skills**: 100% at **Level 3+** (React, Next.js, TS, Tailwind, Core Web Vitals, Jest/RTL, Design Systems).
  - **Tier 2 Skills**: 80% at **Level 3+** (Streaming SSE, Vercel AI SDK, Zustand/Redux, WebSockets, Local-First Sync, Playwright).
  - **Overall Readiness**: $\ge 85\%$ total score across Domain 1, Domain 4 (Testing), and Domain 5.

- **Senior Full Stack Developer Screen Readiness**:
  - **Tier 1 Skills**: 100% at **Level 3+** (TypeScript, Next.js, Node.js/Express, PostgreSQL, REST/GraphQL, Jest/RTL).
  - **Tier 2 Skills**: 85% at **Level 3+** (OpenAI/Gemini, Structured Outputs, Function Calling, Docker, SOLID, WebSockets).
  - **Overall Readiness**: $\ge 85\%$ total score across Domains 1, 2, 3, and 5.

---

## 🧠 Active Retention & Study Methodology

1. **The 3-Pass Study Cycle**:
   - **Pass 1 (Mental Model & Internals)**: Read Section 2 & 3. Sketch the runtime architecture from memory on a whiteboard.
   - **Pass 2 (Live Coding Drill)**: Open an empty `.ts` file and implement Section 4's coding challenge in < 25 minutes without looking at the solution.
   - **Pass 3 (Defensive Defense & STAR)**: Verbally rehearse the conceptual answers and project STAR stories out loud using a timer.
2. **Automated Diagnostic Mock Interviews**:
   - Use the multi-agent CLI in `/agent/` to run diagnostic quizzes on your target domain:
     ```bash
     cd ../agent && npm run start -- --domain="frontend" --mode="diagnostic"
     ```
3. **Pre-Interview 10-Minute Rapid Review**:
   - Review Section 7 (**5-Minute Rapid Refresher**) of the relevant guides immediately before entering your live technical interview loop.

---

*Return to [Root Repository Roadmap](../README.md)*
