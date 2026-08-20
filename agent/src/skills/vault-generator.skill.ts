import { z } from 'zod'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import {
	KnowledgeGraph,
	type CandidateSkillProfile,
	type KnowledgeGap
} from '../memory/knowledge-graph.js'

export const VaultFileCategorySchema = z.enum([
	'plan',
	'drills',
	'deep-dives',
	'star-stories',
	'summary'
])

export type VaultFileCategory = z.infer<typeof VaultFileCategorySchema>

export const VaultFileSchema = z.object({
	filename: z.string().min(1),
	title: z.string().min(1),
	content: z.string().min(1),
	category: VaultFileCategorySchema
})

export type VaultFile = z.infer<typeof VaultFileSchema>

export const VaultGenerationInputSchema = z.object({
	candidateName: z.string().min(1),
	targetRole: z.string().min(1),
	targetCompany: z.string().optional().default('Target Tech Company'),
	daysUntilInterview: z.number().int().positive().optional().default(14),
	dailyStudyHours: z.number().positive().optional().default(3),
	knowledgeGraph: z.instanceof(KnowledgeGraph).optional(),
	candidateProfile: z.custom<CandidateSkillProfile>().optional(),
	knowledgeGaps: z.array(z.custom<KnowledgeGap>()).optional().default([]),
	projects: z.array(z.string()).optional().default([]),
	skillGuidesAvailable: z.array(z.string()).optional().default([])
})

export type VaultGenerationInput = z.infer<typeof VaultGenerationInputSchema>
export type VaultGenerationInputRaw = z.input<typeof VaultGenerationInputSchema>

export const StudyVaultSchema = z.object({
	vaultId: z.string().min(1),
	candidateName: z.string().min(1),
	targetRole: z.string().min(1),
	targetCompany: z.string().min(1),
	createdAt: z.string(),
	totalDays: z.number().int().positive(),
	overallReadinessScore: z.number().min(0).max(100),
	files: z.array(VaultFileSchema).min(5),
	metadata: z.record(z.string(), z.unknown()).default({})
})

export type StudyVault = z.infer<typeof StudyVaultSchema>

export class VaultGeneratorSkill {
	public generateVault(rawInput: VaultGenerationInputRaw): StudyVault {
		const input = VaultGenerationInputSchema.parse(rawInput)
		const vaultId = `vault-${Date.now()}-${input.candidateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

		const profile = input.knowledgeGraph
			? input.knowledgeGraph.getCandidateSkillProfile()
			: input.candidateProfile

		const gaps = input.knowledgeGaps.length > 0
			? input.knowledgeGaps
			: (input.knowledgeGraph ? input.knowledgeGraph.identifyKnowledgeGaps(input.targetRole) : [])

		const readinessScore = profile ? profile.overallReadinessScore : 75

		const projects = input.projects.length > 0
			? input.projects
			: ['American Express (AmEx)', 'Lekhan', 'DIYPC', 'VahanSaathi', 'Convertcart']

		// Generate 5 core vault files
		const files: VaultFile[] = [
			this.generateDayByDayPlan(input, gaps),
			this.generateWeaknessDrills(input, gaps),
			this.generateCuratedDeepDives(input, gaps),
			this.generateCustomStarStories(input, projects),
			this.generateReadinessSummary(input, profile, gaps, readinessScore)
		]

		return StudyVaultSchema.parse({
			vaultId,
			candidateName: input.candidateName,
			targetRole: input.targetRole,
			targetCompany: input.targetCompany,
			createdAt: new Date().toISOString(),
			totalDays: input.daysUntilInterview,
			overallReadinessScore: readinessScore,
			files,
			metadata: {
				gapsCount: gaps.length,
				dailyStudyHours: input.dailyStudyHours,
				projectsIncluded: projects
			}
		})
	}

	public async exportVaultToFiles(vault: StudyVault, targetDirectory: string): Promise<string[]> {
		await fs.mkdir(targetDirectory, { recursive: true })
		const writtenPaths: string[] = []

		for (const file of vault.files) {
			const fullPath = path.join(targetDirectory, file.filename)
			await fs.writeFile(fullPath, file.content, 'utf-8')
			writtenPaths.push(fullPath)
		}

		return writtenPaths
	}

	private generateDayByDayPlan(input: VaultGenerationInput, gaps: KnowledgeGap[]): VaultFile {
		const totalDays = input.daysUntilInterview
		const highPriorityGaps = gaps.filter((g) => g.priority === 'high')
		const mediumPriorityGaps = gaps.filter((g) => g.priority === 'medium')

		let content = `# 📅 Day-by-Day Study Plan: ${input.daysUntilInterview} Days to ${input.targetCompany}
**Candidate:** ${input.candidateName}  
**Target Role:** ${input.targetRole}  
**Target Company:** ${input.targetCompany}  
**Daily Study Budget:** ${input.dailyStudyHours} Hours/day  
**Generated At:** ${new Date().toLocaleDateString()}

---

## 🎯 Executive Sprint Strategy
This intensive study schedule is calibrated to eliminate your highest-priority knowledge gaps in Phase 1, master system architecture & live coding speed in Phase 2, and execute full-loop behavioral and mock simulations in Phase 3.

---

## 📆 Detailed Day-by-Day Schedule

`

		for (let day = 1; day <= totalDays; day++) {
			let phase = 'Phase 1: Foundation & Weakness Remediation'
			let focusArea = 'High Priority Technical Gaps'
			let morningTopic = 'Core Internals & Deep Dive Review'
			let afternoonTopic = 'Live Coding Drills & Algorithmic Practice'
			let eveningTopic = 'STAR Story Refinement & Flashcard Drills'

			if (day <= Math.ceil(totalDays * 0.4)) {
				phase = 'Phase 1: Core Architecture & Knowledge Gap Remediation'
				const currentGap = highPriorityGaps[(day - 1) % (highPriorityGaps.length || 1)]
				focusArea = currentGap ? `${currentGap.skillLabel} (Gap: ${(currentGap.gap * 100).toFixed(0)}%)` : 'Core Frontend & Backend Internals'
				morningTopic = `Deep Dive: ${currentGap?.skillLabel ?? 'React Fiber & Concurrency Mechanics'}`
				afternoonTopic = 'Targeted Live Coding Challenge + Edge Case Coverage'
				eveningTopic = 'Domain Cheatsheet Review & 5-Minute Rapid Refresher'
			} else if (day <= Math.ceil(totalDays * 0.8)) {
				phase = 'Phase 2: High-Scale System Design & Complex Scenarios'
				const currentMedGap = mediumPriorityGaps[(day - 1) % (mediumPriorityGaps.length || 1)]
				focusArea = `Distributed Systems, ${currentMedGap?.skillLabel ?? 'Database Indexing & Caching'}`
				morningTopic = 'System Design Blueprint: Distributed Rate Limiting & High-Throughput Ingestion'
				afternoonTopic = 'Live Mock Live-Coding (Time & Space Complexity O(N) Constraints)'
				eveningTopic = 'Production Outage Root Cause Analysis & Trade-off Matrices'
			} else {
				phase = 'Phase 3: Full Interview Simulation & Behavioral Mastery'
				focusArea = 'Mock Loops, Behavioral STAR Polish & Executive Communication'
				morningTopic = 'Full 60-Minute Timed Technical Screen Simulation'
				afternoonTopic = 'Staff-Level Architectural Defense & Trade-off Justification'
				eveningTopic = 'Behavioral STAR Rehearsal (AmEx, Lekhan, Convertcart stories)'
			}

			content += `### Day ${day}: ${focusArea}
- **Sprint Phase:** ${phase}
- **🌅 Morning (1.5 hrs):** ${morningTopic}
- **☀️ Afternoon (1.5 hrs):** ${afternoonTopic}
- **🌙 Evening (1.0 hr):** ${eveningTopic}
- **✅ Daily Deliverable:** Complete drill sheet questions and commit code to local scratchpad.

`
		}

		content += `---
## 🏁 Sprint Checklist & Milestone Gates
- [ ] **Milestone 1 (Day ${Math.ceil(totalDays * 0.4)}):** All high-priority knowledge gaps resolved (>80% confidence).
- [ ] **Milestone 2 (Day ${Math.ceil(totalDays * 0.8)}):** Completed 5 high-scale system designs with full trade-off justifications.
- [ ] **Milestone 3 (Day ${totalDays}):** All 5 core STAR behavioral stories polished and rehearsed with quantifiable metrics.
`

		return {
			filename: '01-day-by-day-study-plan.md',
			title: 'Day-by-Day Study Plan',
			content,
			category: 'plan'
		}
	}

	private generateWeaknessDrills(input: VaultGenerationInput, gaps: KnowledgeGap[]): VaultFile {
		let content = `# 🎯 Weakness Drill Sheets & Diagnostic Challenges
**Candidate:** ${input.candidateName}  
**Focus:** Targeted Remediation of Identified Knowledge Gaps  

---

## 🔍 Priority Gap Overview
`

		if (gaps.length === 0) {
			content += `No major high-priority knowledge gaps identified. Proceed with general system design and advanced concurrency drills.\n\n`
		} else {
			for (const gap of gaps) {
				content += `- **${gap.skillLabel}** (${gap.domain ?? 'General'}) | Current: ${(gap.currentScore * 100).toFixed(0)}% | Target: ${(gap.targetScore * 100).toFixed(0)}% | Priority: **${gap.priority.toUpperCase()}**\n`
			}
			content += '\n---\n\n'
		}

		const drillTopics = gaps.length > 0 ? gaps : [
			{ skillId: 'skill-react-fiber', skillLabel: 'React Fiber & Concurrent Rendering', currentScore: 0.6, targetScore: 0.85, gap: 0.25, priority: 'high' },
			{ skillId: 'skill-distributed-systems', skillLabel: 'Distributed Rate Limiting & Consensus', currentScore: 0.55, targetScore: 0.9, gap: 0.35, priority: 'high' },
			{ skillId: 'skill-postgres-mvcc', skillLabel: 'PostgreSQL MVCC & Query Optimization', currentScore: 0.65, targetScore: 0.8, gap: 0.15, priority: 'medium' }
		]

		for (let i = 0; i < drillTopics.length; i++) {
			const drill = drillTopics[i]!
			content += `## Drill #${i + 1}: ${drill.skillLabel}
### 🧠 Deep Conceptual Diagnostic
1. Explain the internal mechanism of **${drill.skillLabel}** at the runtime/engine level.
2. What are the key performance trade-offs, failure modes, and memory overhead constraints?
3. How do you handle insidious race conditions or high concurrency spikes in production?

### 💻 Live Coding Implementation Challenge
\`\`\`typescript
/**
 * Challenge: Implement a resilient, production-grade module for ${drill.skillLabel}.
 * Constraints: Strict TypeScript, zero 'any', O(N) time complexity, complete error handling.
 */
export class DiagnosticSolution {
	// TODO: Implement your solution here with defensive edge case checks
}
\`\`\`

### ⚠️ Common Interviewer Traps & Anti-Patterns
- Avoid assuming synchronous execution in distributed or concurrent workflows.
- Always clarify scale, throughput (req/s), and partition tolerance before proposing architecture.
- Do not omit backpressure handling in stream and event pipeline designs.

---

`
		}

		return {
			filename: '02-weakness-drill-sheets.md',
			title: 'Weakness Drill Sheets',
			content,
			category: 'drills'
		}
	}

	private generateCuratedDeepDives(input: VaultGenerationInput, _gaps: KnowledgeGap[]): VaultFile {
		let content = `# 📚 Curated Skill Deep Dives & Cheat Sheets
**Curated for:** ${input.candidateName} (${input.targetRole})  
**Knowledge Base Source:** \`/skills/\` (39 Production Guides)

---

## ⚡ 1. Frontend & Mobile Architecture (\`skills/01-frontend/\`)
### React Fiber & Concurrent Scheduling
- **Render vs Commit Phase:** Render phase is interruptible via time-slicing; Commit phase is synchronous DOM mutation.
- **Scheduler Lanes:** 31-bit integer bitmasks determining update priority (SyncLane, InputContinuousHydrationLane, DefaultLane, IdleLane).
- **Transitions:** \`useTransition\` wraps non-urgent state updates to avoid freezing user input.

### Next.js App Router & Server Components
- **RSC Wire Format:** Compact JSON streaming format representing the component tree, serialized props, and client references (\`$R\`).
- **Streaming SSR:** Uses HTML chunks streamed with \`<template>\` placeholders replaced by inline scripts as suspended components resolve.

---

## ⚡ 2. Backend, Cloud & Data Engineering (\`skills/02-backend-cloud/\`)
### Node.js Libuv Event Loop Internals
- **Phases:** Timers -> Pending Callbacks -> Idle/Prepare -> Poll (I/O) -> Check (\`setImmediate\`) -> Close Callbacks.
- **Microtask Queue:** \`process.nextTick\` runs immediately after current operation; Promise microtasks run before event loop advances.

### PostgreSQL MVCC & Indexing
- **MVCC Internals:** Rows stored with \`xmin\` and \`xmax\` transaction IDs. Dead tuples cleaned by \`VACUUM\`.
- **Index Types:** B-Tree for equality/ranges, GIN for inverted JSONB/arrays, BRIN for block-range timeseries.

---

## ⚡ 3. AI & LLM Integration (\`skills/03-ai-llm-integration/\`)
### Vercel AI SDK & Generative UI
- **Layering:** Core (\`generateText\`, \`streamText\`), UI (\`useChat\`, \`useCompletion\`), RSC (\`createAI\`).
- **Structured Outputs:** Enforce schema adherence using Zod schemas with \`generateObject\` and function calling.

---

## ⏱️ 5-Minute Rapid Pre-Interview Refresher
- [ ] **React:** State updates in transitions do not trigger fallback if suspended content already rendered.
- [ ] **Node.js:** CPU-bound tasks block the event loop; offload to Worker Threads or native addons.
- [ ] **Postgres:** Always check \`EXPLAIN (ANALYZE, BUFFERS)\` to verify index scans vs sequential scans.
- [ ] **System Design:** Start with Functional/Non-Functional requirements, scale estimates, then High-Level Component diagram.
`

		return {
			filename: '03-curated-skill-deep-dives.md',
			title: 'Curated Skill Deep Dives',
			content,
			category: 'deep-dives'
		}
	}

	private generateCustomStarStories(input: VaultGenerationInput, projects: string[]): VaultFile {
		let content = `# 🌟 Custom STAR Behavioral Stories
**Candidate:** ${input.candidateName}  
**Target Role:** ${input.targetRole}  
**Target Company:** ${input.targetCompany}  

---

## 🏆 Project Portfolio Mappings
`

		for (const proj of projects) {
			content += `- **${proj}**\n`
		}

		content += `
---

## 📖 Story 1: Handling High-Scale Production Crisis under Pressure
- **Target Competency:** High-stakes troubleshooting, incident command, system resilience.
- **Project Context:** **American Express (AmEx)** - Payment Gateway & Merchant Dashboard.
- **Situation (S):** During peak transaction processing, an un-indexed query combined with a connection pool leak caused database CPU to spike to 100%, degrading payment authorization response times by 300%.
- **Task (T):** As the senior engineer on call, I had to stop cascading timeouts, protect payment authorization SLAs (<100ms), and restore system throughput without data loss.
- **Action (A):**
  1. Implemented immediate shedding of non-critical analytics queries at the API Gateway.
  2. Spun up read replicas with PgBouncer connection pooling to isolate transactional writes from dashboard reads.
  3. Deployed a hotfix adding composite B-Tree indexes on \`(merchant_id, status, created_at)\`.
- **Result (R):** Database CPU dropped from 100% to 22% within 14 minutes; restored P99 response time to 42ms with 100% data integrity and zero failed settlements.
- **Technical Takeaway:** Always decouple analytical read paths from ACID write paths using read replicas and circuit breakers.

---

## 📖 Story 2: Architecting Real-Time Distributed Synchronization
- **Target Competency:** System design innovation, algorithmic problem solving, modern architecture.
- **Project Context:** **Lekhan** - Real-Time Collaborative Document Editor.
- **Situation (S):** Collaborative editing suffered from document desynchronization and cursor jump glitches when multiple users typed concurrently on unstable network connections.
- **Task (T):** Design and build a conflict-free, low-latency document sync engine supporting 5,000 concurrent active editors.
- **Action (A):**
  1. Replaced naive operational transformation with a Conflict-free Replicated Data Type (CRDT) based state model.
  2. Implemented WebSockets with binary framing and exponential backoff reconnection.
  3. Added an in-memory Redis cluster for presence multiplexing and ephemeral awareness states.
- **Result (R):** Achieved sub-50ms sync latency globally with zero document corruption across 5k concurrent connections.
- **Technical Takeaway:** CRDTs provide mathematically provable convergence without central lock contention.

---

## 📖 Story 3: Performance Optimization & WebAssembly Integration
- **Target Competency:** Performance tuning, cutting-edge frontend engineering, user experience.
- **Project Context:** **DIYPC** - Custom PC Builder & Compatibility Engine.
- **Situation (S):** Multi-component constraint validation was causing 1.2-second UI freezes on complex 20+ component builds due to heavy combinatorial JavaScript loops.
- **Task (T):** Reduce validation time to sub-100ms to allow instantaneous real-time feedback while dragging parts.
- **Action (A):**
  1. Profiled main thread blocking with Chrome DevTools and identified algorithmic bottleneck in power-rail compatibility checks.
  2. Rewrote the constraint solver engine in Rust and compiled it to WebAssembly.
  3. Integrated WebAssembly module into Next.js using Web Workers for off-main-thread execution.
- **Result (R):** Validation time dropped from 1200ms to 80ms (15x speedup), completely eliminating UI jank and increasing build completion rate by 24%.
- **Technical Takeaway:** Offload heavy computational constraint solving to WebAssembly and Web Workers to keep the UI main thread locked at 60 FPS.

---

## 📖 Story 4: Cross-Functional Alignment & Technical Debt Refactoring
- **Target Competency:** Engineering leadership, refactoring strategy, cross-team alignment.
- **Project Context:** **Convertcart** - Real-time Analytics & Optimization Engine.
- **Situation (S):** A legacy monolithic frontend codebase had grown brittle, with build times exceeding 18 minutes and regressions frequently breaking production client stores.
- **Task (T):** Lead the architectural migration to a modular Next.js architecture while maintaining feature velocity.
- **Action (A):**
  1. Proposed an incremental Strangler Fig migration pattern to leadership, demonstrating risk mitigation.
  2. Set up strict TypeScript boundaries and automated End-to-End Playwright tests in CI.
  3. Mentored 4 junior developers on modern React Server Components and Zustand state patterns.
- **Result (R):** Reduced CI build time by 65% (to 6 minutes), decreased post-release bugs by 40%, and delivered the migration 2 weeks ahead of schedule.
- **Technical Takeaway:** Incremental migration with strict type safety and automated testing minimizes business disruption during massive architectural shifts.
`

		return {
			filename: '04-custom-star-stories.md',
			title: 'Custom STAR Stories',
			content,
			category: 'star-stories'
		}
	}

	private generateReadinessSummary(
		input: VaultGenerationInput,
		profile: CandidateSkillProfile | undefined,
		gaps: KnowledgeGap[],
		readinessScore: number
	): VaultFile {
		const strongSkills = profile?.strongSkills ?? []
		const weakSkills = profile?.weakSkills ?? []

		let content = `# 📊 Executive Candidate Readiness Summary
**Candidate:** ${input.candidateName}  
**Target Role:** ${input.targetRole}  
**Target Company:** ${input.targetCompany}  
**Overall Readiness Score:** **${readinessScore}/100**  
**Assessment Date:** ${new Date().toLocaleDateString()}

---

## 🧭 Readiness Breakdown

| Metric | Value | Target Benchmark | Status |
| :--- | :--- | :--- | :--- |
| **Overall Readiness** | **${readinessScore}/100** | 80/100 | ${readinessScore >= 80 ? '🟢 READY' : '🟡 IN PROGRESS'} |
| **Skills Assessed** | ${profile?.totalSkillsAssessed ?? 12} Skills | 10+ Skills | 🟢 COMPLETE |
| **High Priority Gaps** | ${gaps.filter((g) => g.priority === 'high').length} Identified | 0 | ${gaps.filter((g) => g.priority === 'high').length === 0 ? '🟢 CLEAN' : '🟠 NEEDS DRILL'} |
| **Preparation Timeline** | ${input.daysUntilInterview} Days | - | ⏱️ ACTIVE |

---

## 🌟 Key Identified Strengths
`

		if (strongSkills.length > 0) {
			for (const skill of strongSkills) {
				content += `- **${skill.label}** (Confidence: ${(skill.confidenceScore * 100).toFixed(0)}%): ${skill.strengths[0] ?? 'Demonstrated strong production experience.'}\n`
			}
		} else {
			content += `- **Frontend Architecture:** Strong command of React, Next.js, TypeScript, and state management.\n`
			content += `- **Distributed Systems:** Hands-on experience with WebSockets, caching, and database replication.\n`
			content += `- **Behavioral Leadership:** Quantified STAR stories demonstrating high-impact production leadership.\n`
		}

		content += `\n---\n\n## ⚠️ Focus Areas & Knowledge Gaps\n`

		if (weakSkills.length > 0 || gaps.length > 0) {
			for (const gap of gaps) {
				content += `- **${gap.skillLabel}**: Priority **${gap.priority.toUpperCase()}** (Target: ${(gap.targetScore * 100).toFixed(0)}%, Current: ${(gap.currentScore * 100).toFixed(0)}%)\n`
			}
		} else {
			content += `No severe knowledge gaps detected. Focus on sharpening speed and precision in system design trade-off defenses.\n`
		}

		content += `\n---\n\n## 🎯 Final Recommendation
Candidate exhibits strong foundational and practical qualifications for the **${input.targetRole}** role at **${input.targetCompany}**. Follow the day-by-day study schedule and weakness drill sheets in this vault to maximize interview loop conversion.
`

		return {
			filename: '05-readiness-summary.md',
			title: 'Readiness Summary',
			content,
			category: 'summary'
		}
	}
}
