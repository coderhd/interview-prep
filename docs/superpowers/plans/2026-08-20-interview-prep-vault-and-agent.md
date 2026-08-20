# Interview Prep Vault & Multi-Agent Interview Buddy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, production-grade interview preparation repository featuring a curated knowledge base of 35+ senior/staff-level skill guides and an autonomous Multi-Agent Interview Buddy system with A2A, A2UI/AGUI, persistent memory, and modular skills.

**Architecture:** Monorepo architecture separating the markdown knowledge vault (`skills/`) from the agent system (`agent/`). The agent platform employs an Orchestrator-Specialist multi-agent pattern with A2A communication, streaming A2UI declarative rendering, AGUI event loop, persistent SQLite/JSON knowledge graph memory, and pluggable skill tools.

**Tech Stack:** TypeScript, Node.js, Markdown, Vitest, Zod, Cheerio/PDF-parse utilities.

## Global Constraints

- Strict TypeScript (`strict: true`, ES2022/NodeNext).
- Code style: tabs for indentation, single quotes, no trailing semicolons, space after keywords, strict equality `===`.
- All skill guides must strictly follow the approved 7-part standardized Senior & Staff Deep Dive template.
- All code blocks in skill guides must be syntactically valid TypeScript/React/Node with complete error handling.

---

### Task 1: Master Roadmap & Repository Documentation

**Files:**
- Create: `README.md`
- Create: `skills/README.md`

**Interfaces:**
- Consumes: Spec prioritization matrix & domain breakdown
- Produces: Master index linking to all 5 domain modules, role-based track matrices (Senior Frontend vs Full Stack), study timeline, and agent usage guide.

- [ ] **Step 1: Write `README.md` with priority tier matrix, domain navigation, and role tracks**
- [ ] **Step 2: Write `skills/README.md` with deep-dive study instructions and checklist**
- [ ] **Step 3: Commit master documentation**

```bash
git add README.md skills/README.md
git commit -m "docs: add master roadmap, priority matrix, and skills navigation"
```

---

### Task 2: Frontend & Mobile Skills Knowledge Base (`skills/01-frontend/`)

**Files:**
- Create: `skills/01-frontend/01-react.md`
- Create: `skills/01-frontend/02-nextjs.md`
- Create: `skills/01-frontend/03-typescript.md`
- Create: `skills/01-frontend/04-zustand.md`
- Create: `skills/01-frontend/05-redux-toolkit.md`
- Create: `skills/01-frontend/06-tailwind-css.md`
- Create: `skills/01-frontend/07-websockets.md`
- Create: `skills/01-frontend/08-framer-motion.md`
- Create: `skills/01-frontend/09-react-native.md`

**Interfaces:**
- Consumes: Approved 7-section template
- Produces: 9 senior/staff level guides with internals (Fiber, RSC wire format, AST narrowing, transient subscriptions), live coding challenges, debugging scenarios, and project STAR talking points (AmEx, Convertcart, Lekhan, DIYPC).

- [ ] **Step 1: Generate Tier 1 Core Guides (React, Next.js, TypeScript, Tailwind CSS)**
- [ ] **Step 2: Generate Tier 2 State & Realtime Guides (Zustand, Redux Toolkit, WebSockets)**
- [ ] **Step 3: Generate Tier 3 Specialized Guides (Framer Motion, React Native)**
- [ ] **Step 4: Commit frontend skills**

```bash
git add skills/01-frontend/
git commit -m "feat(skills): add comprehensive frontend and mobile deep-dive guides"
```

---

### Task 3: Backend & Cloud Skills Knowledge Base (`skills/02-backend-cloud/`)

**Files:**
- Create: `skills/02-backend-cloud/01-nodejs-express.md`
- Create: `skills/02-backend-cloud/02-supabase.md`
- Create: `skills/02-backend-cloud/03-firebase.md`
- Create: `skills/02-backend-cloud/04-postgresql.md`
- Create: `skills/02-backend-cloud/05-oracle-db.md`
- Create: `skills/02-backend-cloud/06-spring-boot.md`
- Create: `skills/02-backend-cloud/07-rest-graphql.md`
- Create: `skills/02-backend-cloud/08-docker.md`
- Create: `skills/02-backend-cloud/09-gcp.md`

**Interfaces:**
- Consumes: Approved 7-section template
- Produces: 9 full-stack backend guides covering event loop phases, Supabase RLS/realtime, PostgreSQL indexing & locks, Spring Boot microservices, N+1 GraphQL solutions, Docker multi-stage optimization, and GCP serverless architectures.

- [ ] **Step 1: Generate Core Backend Guides (Node.js/Express, PostgreSQL, REST & GraphQL)**
- [ ] **Step 2: Generate Cloud & BaaS Guides (Supabase, Firebase, Docker, GCP)**
- [ ] **Step 3: Generate Enterprise Database & Backend Guides (Oracle DB, Spring Boot)**
- [ ] **Step 4: Commit backend skills**

```bash
git add skills/02-backend-cloud/
git commit -m "feat(skills): add comprehensive backend and cloud deep-dive guides"
```

---

### Task 4: AI & LLM Integration Skills Knowledge Base (`skills/03-ai-llm-integration/`)

**Files:**
- Create: `skills/03-ai-llm-integration/01-openai-apis.md`
- Create: `skills/03-ai-llm-integration/02-gemini.md`
- Create: `skills/03-ai-llm-integration/03-groq-ollama.md`
- Create: `skills/03-ai-llm-integration/04-vercel-ai-sdk.md`
- Create: `skills/03-ai-llm-integration/05-streaming-sse.md`
- Create: `skills/03-ai-llm-integration/06-structured-outputs.md`
- Create: `skills/03-ai-llm-integration/07-function-calling.md`
- Create: `skills/03-ai-llm-integration/08-zod-schemas.md`
- Create: `skills/03-ai-llm-integration/09-prompt-optimization.md`

**Interfaces:**
- Consumes: Approved 7-section template
- Produces: 9 advanced AI guides covering SSE backpressure, Vercel AI SDK Core/RSC/UI, OpenAI/Gemini 2.5 structured outputs, Zod schema validation, local Ollama/Groq fast inference, tool calling protocols, and prompt engineering.

- [ ] **Step 1: Generate Core LLM & Streaming Guides (OpenAI, Gemini, Streaming SSE, Vercel AI SDK)**
- [ ] **Step 2: Generate Structured Data & Tool Use Guides (Structured Outputs, Function Calling, Zod Schemas)**
- [ ] **Step 3: Generate Local Inference & Prompt Guides (Groq/Ollama, Prompt Optimization)**
- [ ] **Step 4: Commit AI & LLM integration skills**

```bash
git add skills/03-ai-llm-integration/
git commit -m "feat(skills): add comprehensive AI and LLM integration deep-dive guides"
```

---

### Task 5: Tools, Quality & Engineering Architecture Guides (`skills/04-tools-quality/` & `skills/05-engineering-focus/`)

**Files:**
- Create: `skills/04-tools-quality/01-playwright.md`
- Create: `skills/04-tools-quality/02-jest-rtl.md`
- Create: `skills/04-tools-quality/03-storybook.md`
- Create: `skills/04-tools-quality/04-vite-webpack.md`
- Create: `skills/04-tools-quality/05-git-github.md`
- Create: `skills/04-tools-quality/06-cicd-pipelines.md`
- Create: `skills/04-tools-quality/07-eslint-prettier.md`
- Create: `skills/05-engineering-focus/01-product-engineering.md`
- Create: `skills/05-engineering-focus/02-local-first-sync.md`
- Create: `skills/05-engineering-focus/03-core-web-vitals.md`
- Create: `skills/05-engineering-focus/04-solid-architecture.md`
- Create: `skills/05-engineering-focus/05-design-systems.md`

**Interfaces:**
- Consumes: Approved 7-section template
- Produces: 12 testing, tooling, and architectural guides covering E2E Playwright, RTL best practices, bundler optimization (Vite/Webpack), Local-First CRDT synchronization, Core Web Vitals optimization (LCP, INP, CLS), SOLID design patterns in TypeScript, and enterprise Design Systems.

- [ ] **Step 1: Generate Tools & Quality Guides (`04-tools-quality/`)**
- [ ] **Step 2: Generate Engineering Architecture & Focus Guides (`05-engineering-focus/`)**
- [ ] **Step 3: Commit tools, quality, and architecture guides**

```bash
git add skills/04-tools-quality/ skills/05-engineering-focus/
git commit -m "feat(skills): add tools, testing, quality, and architecture deep-dive guides"
```

---

### Task 6: Multi-Agent Core Engine & Protocol Layer (`agent/`)

**Files:**
- Create: `agent/package.json`
- Create: `agent/tsconfig.json`
- Create: `agent/src/protocols/a2a-protocol.ts`
- Create: `agent/src/protocols/a2ui-protocol.ts`
- Create: `agent/src/protocols/agui-protocol.ts`
- Create: `agent/src/memory/memory-store.ts`
- Create: `agent/src/memory/knowledge-graph.ts`
- Create: `agent/tests/protocols.test.ts`

**Interfaces:**
- Consumes: Zod schema validation
- Produces: Typed message brokers for agent-to-agent communication, A2UI stream payload builders, AGUI event handlers, and persistent knowledge graph memory store.

- [ ] **Step 1: Write `package.json` and `tsconfig.json` for agent workspace**
- [ ] **Step 2: Write failing unit tests for A2A message routing and Knowledge Graph persistence**
- [ ] **Step 3: Implement A2A, A2UI, AGUI protocols and Memory Store**
- [ ] **Step 4: Run tests to verify they pass**
- [ ] **Step 5: Commit core agent protocols and memory**

```bash
git add agent/
git commit -m "feat(agent): implement A2A/A2UI protocols and persistent memory layer"
```

---

### Task 7: Agent Skills Toolkits (`agent/src/skills/`)

**Files:**
- Create: `agent/src/skills/resume-parser.skill.ts`
- Create: `agent/src/skills/github-analyzer.skill.ts`
- Create: `agent/src/skills/code-evaluator.skill.ts`
- Create: `agent/src/skills/rubric-grader.skill.ts`
- Create: `agent/src/skills/vault-generator.skill.ts`
- Create: `agent/tests/skills.test.ts`

**Interfaces:**
- Consumes: Candidate profile raw data & code submissions
- Produces: Structured candidate profile graph, GitHub metrics, automated code execution/lint results, Zod-graded rubric scores, and compiled markdown prep kits.

- [ ] **Step 1: Write failing tests for Resume Parser, Rubric Grader, and Vault Generator skills**
- [ ] **Step 2: Implement Resume Parser & GitHub Analyzer skills**
- [ ] **Step 3: Implement Code Evaluator, Rubric Grader, and Vault Generator skills**
- [ ] **Step 4: Run tests to verify all skills pass**
- [ ] **Step 5: Commit agent skills**

```bash
git add agent/src/skills/ agent/tests/skills.test.ts
git commit -m "feat(agent): implement modular skills for parsing, grading, and vault generation"
```

---

### Task 8: Domain-Expert Sub-Agents & Master Orchestrator (`agent/src/agents/` & `orchestrator/`)

**Files:**
- Create: `agent/src/agents/base-agent.ts`
- Create: `agent/src/agents/frontend-agent.ts`
- Create: `agent/src/agents/backend-agent.ts`
- Create: `agent/src/agents/ai-agent.ts`
- Create: `agent/src/agents/architecture-agent.ts`
- Create: `agent/src/agents/diagnostic-agent.ts`
- Create: `agent/src/agents/compiler-agent.ts`
- Create: `agent/src/orchestrator/master-orchestrator.ts`
- Create: `agent/src/cli.ts`
- Create: `agent/tests/orchestrator.test.ts`

**Interfaces:**
- Consumes: Modular skills, protocols, and persistent memory
- Produces: Fully autonomous end-to-end interview buddy workflow executable via CLI / API.

- [ ] **Step 1: Write integration test simulating candidate profile ingestion -> diagnostic assessment -> gap evaluation -> prep kit generation**
- [ ] **Step 2: Implement BaseAgent and Domain Specialist sub-agents**
- [ ] **Step 3: Implement DiagnosticAgent and CompilerAgent**
- [ ] **Step 4: Implement MasterInterviewOrchestrator and interactive CLI runner**
- [ ] **Step 5: Run tests to verify full pipeline passes**
- [ ] **Step 6: Commit multi-agent system**

```bash
git add agent/
git commit -m "feat(agent): implement specialist sub-agents, master orchestrator, and CLI runner"
```

---

### Task 9: End-to-End Verification & Walkthrough Artifact

**Files:**
- Create: `agent/tests/e2e-workflow.test.ts`

**Interfaces:**
- Consumes: All skills and agent modules
- Produces: Complete automated test suite execution, sample generated prep kit, and final walkthrough artifact.

- [ ] **Step 1: Run comprehensive test suite across all modules**
- [ ] **Step 2: Run sample end-to-end assessment with candidate resume data and generate sample prep kit**
- [ ] **Step 3: Create `walkthrough.md` with results, usage instructions, and architecture breakdown**
- [ ] **Step 4: Final commit**

```bash
git add .
git commit -m "chore: complete interview prep vault and multi-agent interview buddy"
```
