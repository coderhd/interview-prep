import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import * as os from 'node:os'
import { MasterInterviewOrchestrator, type QuizEvaluationResult } from '../src/orchestrator/master-orchestrator.js'
import type { GitHubProfileDataInput } from '../src/skills/github-analyzer.skill.js'
import type { A2UIEvent } from '../src/protocols/a2ui-protocol.js'

const SAMPLE_RESUME_TEXT = `
# Harsh Dave - Senior Full Stack & Frontend Engineer
Email: harsh@example.com | Phone: +1-555-0199 | Location: San Francisco, CA

## Summary
Senior Full Stack Engineer with 7+ years of experience architecting high-scale distributed systems, React 19 web applications, CRDT realtime synchronization, and AI agent workflows.

## Technical Skills
- Frontend: React, Next.js, TypeScript, Zustand, Redux Toolkit, Tailwind CSS, WebSockets, Framer Motion
- Backend: Node.js, Express, PostgreSQL, Supabase, Firebase, Docker, GCP, GraphQL, REST APIs
- AI & LLM: OpenAI APIs, Gemini, Ollama, Vercel AI SDK, LangChain
- Core CS: Algorithms, Data Structures, System Design, Distributed Systems

## Work Experience
### Senior Software Engineer | American Express (AmEx)
Jan 2022 - Present
- Architected enterprise merchant dashboard handling 100k+ daily active users and 10M+ daily transactions.
- Reduced API response latency by 45% using Postgres read replicas and Redis caching layer.
- Migrated legacy monolithic frontend to Next.js App Router with React Server Components, improving First Contentful Paint by 60%.

### Full Stack Developer | Convertcart
Jun 2019 - Dec 2021
- Built real-time analytics pipeline using WebSockets and Node.js microservices processing 50k events/sec.
- Implemented automated A/B testing suite increasing client conversion rate by 18%.

## Key Projects
### Lekhan - Real-Time Collaborative Document Editor
- Developed collaborative editor with CRDT-based synchronization, WebSockets, and optimistic concurrency.
- Scaled to 5k concurrent document edits with zero document corruption.
- Tech stack: React, TypeScript, Node.js, WebSockets, PostgreSQL, Docker.

### DIYPC - Custom PC Builder & Compatibility Engine
- Created interactive component compatibility matrix and 3D PC builder preview.
- Reduced configuration validation time from 1.2s to 80ms using WebAssembly.
- Tech stack: Next.js, TypeScript, Tailwind CSS, WebAssembly, Supabase.

## Education
Bachelor of Technology in Computer Science, 2019
`

const SAMPLE_GITHUB_DATA: GitHubProfileDataInput = {
	username: 'harshdave',
	name: 'Harsh Dave',
	bio: 'Senior Full Stack & Frontend Architect | Distributed Systems & AI',
	publicReposCount: 28,
	followers: 120,
	totalStars: 340,
	totalCommits: 1450,
	repos: [
		{
			name: 'lekhan-crdt',
			description: 'Real-time collaborative document editor with CRDT and WebSockets',
			stars: 180,
			forks: 25,
			primaryLanguage: 'TypeScript',
			languages: { TypeScript: 85000, JavaScript: 15000, CSS: 5000 },
			topics: ['crdt', 'websockets', 'react', 'nodejs'],
			lastPushedAt: '2025-06-15'
		},
		{
			name: 'diypc-wasm',
			description: 'PC builder compatibility engine in Rust WebAssembly and Next.js',
			stars: 120,
			forks: 18,
			primaryLanguage: 'TypeScript',
			languages: { TypeScript: 60000, Rust: 40000 },
			topics: ['nextjs', 'webassembly', 'tailwind', 'wasm'],
			lastPushedAt: '2025-08-10'
		}
	]
}

describe('MasterInterviewOrchestrator & Multi-Agent Engine', () => {
	let orchestrator: MasterInterviewOrchestrator
	let tempDir: string
	let emittedUIEvents: A2UIEvent[]

	beforeEach(async () => {
		orchestrator = new MasterInterviewOrchestrator({
			defaultSessionId: 'test-session-001'
		})
		emittedUIEvents = []
		orchestrator.uiStream.onEvent((evt) => {
			emittedUIEvents.push(evt)
		})
		orchestrator.initialize()
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'orchestrator-test-'))
	})

	afterEach(async () => {
		orchestrator.shutdown()
		try {
			await fs.rm(tempDir, { recursive: true, force: true })
		} catch {
			// ignore cleanup error
		}
	})

	it('should register all 6 domain specialists and orchestrator in the message broker', () => {
		const registeredAgents = orchestrator.broker.listRegisteredAgents()
		const agentIds = registeredAgents.map((a) => a.id)

		expect(agentIds).toContain('master-orchestrator')
		expect(agentIds).toContain('frontend-agent')
		expect(agentIds).toContain('backend-agent')
		expect(agentIds).toContain('ai-agent')
		expect(agentIds).toContain('architecture-agent')
		expect(agentIds).toContain('diagnostic-agent')
		expect(agentIds).toContain('compiler-agent')
		expect(registeredAgents.length).toBeGreaterThanOrEqual(7)

		// Test finding by capability
		const reactAgents = orchestrator.broker.findAgentsByCapability('react')
		expect(reactAgents.some((a) => a.id === 'frontend-agent')).toBe(true)

		const dockerAgents = orchestrator.broker.findAgentsByCapability('docker')
		expect(dockerAgents.some((a) => a.id === 'backend-agent')).toBe(true)

		const aiAgents = orchestrator.broker.findAgentsByCapability('openai-apis')
		expect(aiAgents.some((a) => a.id === 'ai-agent')).toBe(true)
	})

	it('should ingest candidate resume and calibrate with GitHub metrics', async () => {
		const result = await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT, SAMPLE_GITHUB_DATA)

		expect(result.profile.candidateName).toBe('Harsh Dave')
		expect(result.profile.skills.length).toBeGreaterThan(6)
		expect(result.graphStats.nodesAdded).toBeGreaterThan(5)
		expect(result.graphStats.edgesAdded).toBeGreaterThan(5)

		expect(result.githubAnalysis).toBeDefined()
		expect(result.githubAnalysis?.username).toBe('harshdave')
		expect(['senior', 'staff']).toContain(result.githubAnalysis?.calibratedSeniority)
		expect(result.githubAnalysis?.repoImpactScore).toBeGreaterThanOrEqual(40)

		// Check Session Memory
		const summary = orchestrator.getSessionSummary()
		expect(summary).toContain('Harsh Dave')

		// Check KnowledgeGraph Nodes
		const candidateNode = orchestrator.knowledgeGraph.getNode('harsh-dave')
		expect(candidateNode).toBeDefined()
		expect(candidateNode?.label).toBe('Harsh Dave')

		const reactNode = orchestrator.knowledgeGraph.getNode('skill-react')
		expect(reactNode).toBeDefined()
		expect(reactNode?.confidenceScore).toBeGreaterThan(0.6)

		// Check A2UI Stream Events
		const hasTimeline = emittedUIEvents.some((e) => e.type === 'UI_RENDER_COMPONENT' && (e.component.component === 'ProgressTimeline'))
		const hasRadar = emittedUIEvents.some((e) => e.type === 'UI_RENDER_COMPONENT' && (e.component.component === 'RadarChart'))
		expect(hasTimeline).toBe(true)
		expect(hasRadar).toBe(true)
	})

	it('should execute multi-domain diagnostic assessment via specialist agents', async () => {
		await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)

		const quizzes = await orchestrator.getDiagnosticQuizzes()
		expect(quizzes['domain-frontend']).toBeDefined()
		expect(quizzes['domain-backend']).toBeDefined()
		expect(quizzes['domain-ai-llm']).toBeDefined()
		expect(quizzes['domain-system-design']).toBeDefined()

		// 1. Submit Frontend Quiz (React Fiber)
		const feRes = await orchestrator.submitQuizAnswer('quiz-fe-fiber-1', 'opt-b')
		expect(feRes.status).toBe('evaluated')
		const feData = feRes.data as QuizEvaluationResult
		expect(feData.isCorrect).toBe(true)
		expect(feData.score).toBe(100)

		// 2. Submit Backend Quiz (Node.js Event Loop)
		const beRes = await orchestrator.submitQuizAnswer('quiz-be-eventloop-1', 'opt-b')
		expect(beRes.status).toBe('evaluated')
		const beData = beRes.data as QuizEvaluationResult
		expect(beData.isCorrect).toBe(true)

		// 3. Submit AI Quiz (Streaming SSE)
		const aiRes = await orchestrator.submitQuizAnswer('quiz-ai-streaming-1', 'opt-b')
		expect(aiRes.status).toBe('evaluated')
		const aiData = aiRes.data as QuizEvaluationResult
		expect(aiData.isCorrect).toBe(true)

		// 4. Submit Architecture Quiz (CRDT)
		const archRes = await orchestrator.submitQuizAnswer('quiz-arch-crdt-1', 'opt-b')
		expect(archRes.status).toBe('evaluated')
		const archData = archRes.data as QuizEvaluationResult
		expect(archData.isCorrect).toBe(true)

		// Verify Knowledge Graph updates
		const reactNode = orchestrator.knowledgeGraph.getNode('skill-react')
		expect(reactNode?.confidenceScore).toBeGreaterThanOrEqual(0.7)
		expect(reactNode?.strengths.some((s) => s.includes('Frontend Quiz'))).toBe(true)
	})

	it('should evaluate live coding challenges and update knowledge graph', async () => {
		await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)

		const debounceCode = `
			function useDebouncedValue(value, delayMs) {
				return value;
			}
		`

		const codeResult = await orchestrator.submitCodeChallenge('drill-fe-debounce', debounceCode, 'typescript')
		expect(codeResult.status).toBe('passed')
		expect(codeResult.totalScore).toBeGreaterThan(60)
		expect(codeResult.syntaxValid).toBe(true)

		const reactNode = orchestrator.knowledgeGraph.getNode('skill-react')
		expect(reactNode?.evidenceCount).toBeGreaterThan(0)
	})

	it('should evaluate system design STAR answers using rubric grader', async () => {
		await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)

		const candidateAnswer = `
Situation: During a 10M daily transaction spike at American Express, database CPU spiked to 100% due to connection pool saturation.
Task: Restore payment authorization SLA (<100ms latency) without dropping any financial transactions.
Action: 
- Deployed PgBouncer connection pooling and added composite indexes on (merchant_id, status).
- Isolated read-heavy analytical dashboard queries to PostgreSQL read replicas.
- Implemented circuit breaker and token bucket rate limiting at the API Gateway with Redis fallback.
Result: CPU dropped to 22% within 14 minutes. Restored P99 latency to 42ms with zero failed transactions and 100% data consistency.
`

		const result = await orchestrator.submitSystemDesignAnswer(
			'Describe handling a high-scale production database outage',
			candidateAnswer
		)

		expect(result.passed).toBe(true)
		expect(result.totalScore).toBeGreaterThanOrEqual(70)
		expect(result.criterionScores.length).toBeGreaterThan(3)

		const sysNode = orchestrator.knowledgeGraph.getNode('skill-system-design')
		expect(sysNode).toBeDefined()
		expect(sysNode?.strengths.some((s) => s.includes('Rubric Grading'))).toBe(true)
	})

	it('should identify targeted knowledge gaps across assessed domains', async () => {
		await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)

		// Miss one quiz deliberately to generate a gap
		await orchestrator.submitQuizAnswer('quiz-fe-zustand-1', 'opt-a')

		const gaps = orchestrator.evaluateKnowledgeGaps('Senior Full Stack Engineer', 0.8)
		expect(gaps.length).toBeGreaterThan(0)

		const topGap = gaps[0]
		expect(topGap).toBeDefined()
		expect(topGap?.gap).toBeGreaterThan(0)
		expect(['high', 'medium', 'low']).toContain(topGap?.priority)
	})

	it('should synthesize and export a 5-file personalized study vault to disk', async () => {
		await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT, SAMPLE_GITHUB_DATA)
		await orchestrator.submitQuizAnswer('quiz-fe-fiber-1', 'opt-b')
		await orchestrator.submitQuizAnswer('quiz-be-postgres-1', 'opt-b')

		const vaultResult = await orchestrator.generatePersonalizedPrepVault({
			targetDirectory: tempDir,
			daysUntilInterview: 14,
			dailyStudyHours: 3,
			targetCompany: 'Top Tier Tech Inc'
		})

		expect(vaultResult.vault.files).toHaveLength(5)
		expect(vaultResult.vault.candidateName).toBe('Harsh Dave')
		expect(vaultResult.vault.targetCompany).toBe('Top Tier Tech Inc')
		expect(vaultResult.exportedPaths).toHaveLength(5)

		// Verify files written to disk
		const filenames = [
			'01-day-by-day-study-plan.md',
			'02-weakness-drill-sheets.md',
			'03-curated-skill-deep-dives.md',
			'04-custom-star-stories.md',
			'05-readiness-summary.md'
		]

		for (const fname of filenames) {
			const filePath = path.join(tempDir, fname)
			const exists = await fs.stat(filePath).then(() => true).catch(() => false)
			expect(exists).toBe(true)

			const content = await fs.readFile(filePath, 'utf-8')
			expect(content.length).toBeGreaterThan(100)
			expect(content).toContain('Harsh Dave')
		}

		// Verify StudyPlanCard component emitted
		const hasStudyPlanCard = emittedUIEvents.some(
			(e) => e.type === 'UI_RENDER_COMPONENT' && e.component.component === 'StudyPlanCard'
		)
		expect(hasStudyPlanCard).toBe(true)
	})

	it('should handle AGUI user action event dispatching end-to-end', async () => {
		// 1. SubmitProfile event
		const profileRes = await orchestrator.eventLoop.dispatch({
			id: 'evt-agui-1',
			type: 'SubmitProfile',
			sessionId: 'test-session-001',
			payload: {
				candidateName: 'Harsh Dave',
				targetRole: 'Staff Full Stack Engineer',
				targetLevel: 'staff',
				yearsExperience: 7,
				skills: ['React', 'Node.js', 'TypeScript', 'PostgreSQL'],
				resumeRawText: SAMPLE_RESUME_TEXT
			},
			timestamp: Date.now()
		})
		expect(profileRes.status).toBe('profile_ingested')

		// 2. SelectChoice event
		const choiceRes = await orchestrator.eventLoop.dispatch({
			id: 'evt-agui-2',
			type: 'SelectChoice',
			sessionId: 'test-session-001',
			payload: {
				questionId: 'quiz-fe-fiber-1',
				selectedOptionId: 'opt-b',
				timeTakenSeconds: 12
			},
			timestamp: Date.now()
		})
		expect(choiceRes.status).toBe('evaluated')

		// 3. SubmitCode event
		const codeRes = await orchestrator.eventLoop.dispatch({
			id: 'evt-agui-3',
			type: 'SubmitCode',
			sessionId: 'test-session-001',
			payload: {
				challengeId: 'drill-fe-debounce',
				code: 'function useDebouncedValue(val) { return val; }',
				language: 'typescript',
				elapsedSeconds: 45
			},
			timestamp: Date.now()
		})
		expect(codeRes.status).toBe('code_evaluated')

		// 4. RequestDrill event
		const drillRes = await orchestrator.eventLoop.dispatch({
			id: 'evt-agui-4',
			type: 'RequestDrill',
			sessionId: 'test-session-001',
			payload: {
				domain: 'domain-frontend',
				skillId: 'skill-react',
				difficulty: 'staff',
				drillType: 'coding'
			},
			timestamp: Date.now()
		})
		expect(drillRes.status).toBe('drill_provided')

		// 5. FeedbackAction event
		const fbRes = await orchestrator.eventLoop.dispatch({
			id: 'evt-agui-5',
			type: 'FeedbackAction',
			sessionId: 'test-session-001',
			payload: {
				actionType: 'hint',
				contextId: 'drill-fe-debounce'
			},
			timestamp: Date.now()
		})
		expect(fbRes.status).toBe('feedback_received')
	})
})
