# Technical Design Spec: Interview Prep Vault & Multi-Agent Interview Buddy

**Date**: 2026-08-20  
**Status**: Approved  
**Repository**: `interview-prep`  
**Target Roles**: Senior Frontend Engineer & Full Stack Developer  

---

## 1. Executive Summary

This project delivers an end-to-end interview preparation ecosystem composed of two complementary subsystems:
1. **The Curated Skills Knowledge Base (`/skills`)**: A repository containing 35+ production-grade, senior/staff-level markdown prep guides covering every skill from the candidate's resume across Frontend, Backend & Cloud, AI & LLM Integration, Tools & Quality, and Engineering Architecture, organized by domain and prioritized by role relevance.
2. **The Multi-Agent Interview Buddy System (`/agent` & `/apps/web`)**: An autonomous agent platform utilizing an Agent-to-Agent (A2A) orchestrator-specialist architecture, Agent-to-UI (A2UI) / AGUI streaming protocols, pluggable Agent Skills, and persistent memory to ingest candidate profiles (Resume, GitHub, LinkedIn), conduct adaptive diagnostic assessments, identify skill gaps, and generate customized, deployable preparation vaults.

---

## 2. System Architecture & Repository Layout

### 2.1 Workspace Structure (Monorepo)

```text
interview-prep/
├── README.md                      # Master Roadmap, Priority Matrix & Navigation Hub
├── docs/                          # Architecture & System Design Specifications
│   └── superpowers/specs/
│       └── 2026-08-20-interview-prep-vault-and-agent-design.md
├── skills/                        # Curated Markdown Knowledge Base
│   ├── 01-frontend/               # React, Next.js, TypeScript, Zustand, Redux Toolkit,
│   │                              # Tailwind CSS, WebSockets, Framer Motion, React Native
│   ├── 02-backend-cloud/          # Node.js/Express, Supabase, Firebase, PostgreSQL,
│   │                              # Oracle DB, Spring Boot, REST & GraphQL, Docker, GCP
│   ├── 03-ai-llm-integration/     # OpenAI APIs, Gemini 2.5, Groq/Ollama, Vercel AI SDK,
│   │                              # Streaming SSE, Structured Outputs, Function Calling,
│   │                              # Zod Schemas, Prompt Optimization
│   ├── 04-tools-quality/          # Playwright, Jest & RTL, Storybook, Vite & Webpack,
│   │                              # Git & GitHub, CI/CD Pipelines, ESLint & Prettier
│   └── 05-engineering-focus/      # Local-First Sync, Core Web Vitals, SOLID Architecture,
│                                  # Design Systems, Product Engineering
├── agent/                         # Multi-Agent Orchestrator & Specialist System (Node/TS)
│   ├── src/
│   │   ├── orchestrator/          # MasterInterviewOrchestrator implementation
│   │   ├── agents/                # Domain-expert sub-agents (A2A specialists)
│   │   │   ├── frontend-agent.ts
│   │   │   ├── backend-agent.ts
│   │   │   ├── ai-agent.ts
│   │   │   ├── architecture-agent.ts
│   │   │   ├── diagnostic-agent.ts
│   │   │   └── compiler-agent.ts
│   │   ├── skills/                # Modular agent toolkits
│   │   │   ├── resume-parser.skill.ts
│   │   │   ├── github-analyzer.skill.ts
│   │   │   ├── code-evaluator.skill.ts
│   │   │   ├── rubric-grader.skill.ts
│   │   │   └── vault-generator.skill.ts
│   │   ├── memory/                # Persistent memory layer (session buffer + profile graph)
│   │   │   ├── memory-store.ts
│   │   │   └── knowledge-graph.ts
│   │   ├── protocols/             # A2A, A2UI, and AGUI message definitions
│   │   │   ├── a2a-protocol.ts
│   │   │   └── a2ui-protocol.ts
│   │   └── prompts/               # Prompt templates & question banks
│   ├── tsconfig.json
│   └── package.json
└── apps/web/                      # Interactive Interview Buddy UI (Next.js App Router)
    ├── app/                       # Dashboard, Live Assessment, and Prep Kit viewer
    ├── components/                # A2UI renderer components (Radar charts, Code editor, Quiz)
    └── package.json
```

---

## 3. Sub-Project 1: Skills Knowledge Base Specification

### 3.1 Prioritization Matrix

| Priority Tier | Relevance for Senior Frontend & Full Stack | Skills Included |
| :--- | :--- | :--- |
| **Tier 1: High-Frequency Core** *(Must Nail)* | Essential for technical screens, live coding, and core system design. | **React, Next.js (App Router), TypeScript, Tailwind CSS, Core Web Vitals, Node.js/Express, PostgreSQL, REST & GraphQL, Jest/RTL, Design Systems** |
| **Tier 2: High-Value Differentiators** *(Senior/Staff Edge)* | Demonstrates modern AI engineering, advanced state architecture, and enterprise real-time scale. | **Streaming (SSE), OpenAI & Gemini APIs, Vercel AI SDK, Structured Outputs & Function Calling, Zustand, Redux Toolkit, WebSockets, Local-First Sync, Playwright, Docker, SOLID Architecture** |
| **Tier 3: Specialized & Ecosystem Tools** *(Breadth & Deep Domain)* | Specialized frameworks, enterprise legacy/backend depth, and platform tooling. | **React Native, Supabase, Firebase, Spring Boot, Oracle DB, GCP, Storybook, Vite/Webpack, CI/CD, ESLint/Prettier, Groq/Ollama, Framer Motion** |

### 3.2 Standardized Skill Guide Template

Every `.md` guide in `/skills/` contains:
1. **Header Metadata**: Domain, Priority Tier, Target Roles, Key Resume Projects.
2. **Mental Model & Internal Architecture**: Core runtime mechanics (Fiber tree, V8 event loop, SSE backpressure, vector embeddings) with architecture diagrams.
3. **Production Decisions & Trade-Offs**: Comparative matrix (when to use vs avoid), scaling bottlenecks, memory considerations, failure modes.
4. **Senior & Staff Interview Scenarios**:
   - 3–5 Deep conceptual questions with comprehensive architectural answers.
   - 1 Live coding challenge with complete TypeScript code, edge cases, and performance optimizations.
   - 1 System design / integration scenario.
   - 1 Real-world debugging / root cause analysis scenario.
5. **Common Anti-Patterns & Interviewer Traps**: Subtle candidate errors and defensive answering tactics.
6. **Resume Talking Points (STAR Method)**: Custom talking points mapped to *American Express*, *Convertcart*, *Lekhan*, *DIYPC*, and *VahanSaathi*.
7. **5-Minute Rapid Refresher**: Bulleted cheat sheet for review 10 minutes before an interview.

---

## 4. Sub-Project 2: Multi-Agent Interview Buddy System

### 4.1 Multi-Agent A2A Architecture

```mermaid
flowchart TD
    User([Candidate User]) <-->|A2UI / AGUI Stream| WebUI[Agent-to-UI Web Dashboard]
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

### 4.2 A2UI & AGUI Protocol Specification

- **A2UI (Agent-to-UI)**: Structured JSON payload emitted over SSE/WebSockets for dynamic component rendering:
  - `type: "A2UI_RENDER"`
  - `component: "RADAR_CHART" | "CODE_CHALLENGE" | "QUIZ_CARD" | "PROGRESS_TIMELINE" | "STUDY_PLAN_CARD"`
  - `props: Record<string, unknown>`
- **AGUI (Agent-to-GUI)**: Interactive events dispatched by the candidate back to the Orchestrator:
  - `type: "AGUI_EVENT"`
  - `action: "SUBMIT_CODE" | "SELECT_CHOICE" | "SUBMIT_PROFILE" | "REQUEST_DRILL"`
  - `payload: Record<string, unknown>`

### 4.3 Agent Skills Framework

- `ResumeParserSkill`: Extracts claimed skills, metrics, and project history from PDF/JSON.
- `GitHubAnalyzerSkill`: Analyzes repositories, top languages, commit history, and code patterns.
- `CodeEvaluatorSkill`: Runs syntax/type checks and automated test cases against candidate code submissions.
- `RubricGraderSkill`: Evaluates open-ended and architectural responses using calibrated Zod schemas.
- `VaultGeneratorSkill`: Compiles personalized markdown vault packages, study schedules, and drill sets.

### 4.4 Persistent Memory Schema

- **Candidate Profile**: Identity, target role, years of experience, source links.
- **Skill Graph**: Nodes representing skills with confidence scores (`0.0 - 1.0`), verified evidence, last tested timestamp, and categorized status (`Mastered`, `Competent`, `Critical Gap`).
- **Assessment History**: Question logs, user answers, evaluator feedback, and timestamped progress snapshots.

---

## 5. Phased Implementation Roadmap

1. **Phase 1**: Generate the Curated Skills Knowledge Base (`/skills/` 35+ `.md` guides) and master `README.md` roadmap.
2. **Phase 2**: Scaffold the Monorepo structure, core agent framework (`/agent`), A2A/A2UI protocol types, and persistent memory layer.
3. **Phase 3**: Implement Agent Skills (Resume parser, GitHub enricher, Code evaluator, Rubric grader).
4. **Phase 4**: Implement Domain-Expert Sub-Agents & Orchestrator workflow.
5. **Phase 5**: Build the Interactive Next.js Web UI (`/apps/web`) with dynamic A2UI component rendering and vault exporter.
