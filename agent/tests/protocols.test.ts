import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import * as os from 'node:os'
import {
	A2AMessageBroker,
	A2AMessageEnvelopeSchema,
	type A2AMessageEnvelope,
	type AgentDescriptor
} from '../src/protocols/a2a-protocol.js'
import {
	A2UIStream,
	RadarChartSchema,
	CodeChallengeSchema,
	QuizCardSchema,
	ProgressTimelineSchema,
	StudyPlanCardSchema,
	createRadarChartComponent,
	createCodeChallengeComponent,
	createQuizCardComponent,
	createProgressTimelineComponent,
	createStudyPlanCardComponent,
	type A2UIEvent
} from '../src/protocols/a2ui-protocol.js'
import {
	AGUIEventLoop,
	AGUIEventEnvelopeSchema,
	type SubmitCodePayload,
	type SelectChoicePayload,
	type SubmitProfilePayload,
	type RequestDrillPayload
} from '../src/protocols/agui-protocol.js'
import {
	SessionMemoryStore
} from '../src/memory/memory-store.js'
import {
	KnowledgeGraph,
	type KnowledgeGraphNode,
	type KnowledgeGraphEdge
} from '../src/memory/knowledge-graph.js'

describe('A2A Protocol Layer', () => {
	let broker: A2AMessageBroker

	beforeEach(() => {
		broker = new A2AMessageBroker()
	})

	it('should register agents with descriptors and enable discovery', () => {
		const frontendAgent: AgentDescriptor = {
			id: 'frontend-specialist',
			name: 'Frontend Specialist Agent',
			role: 'specialist',
			capabilities: ['react', 'nextjs', 'typescript', 'zustand'],
			description: 'Assesses and drills frontend domain skills'
		}

		const backendAgent: AgentDescriptor = {
			id: 'backend-specialist',
			name: 'Backend Specialist Agent',
			role: 'specialist',
			capabilities: ['nodejs', 'postgresql', 'supabase', 'docker'],
			description: 'Assesses and drills backend domain skills'
		}

		broker.registerAgent(frontendAgent)
		broker.registerAgent(backendAgent)

		expect(broker.getAgent('frontend-specialist')).toEqual(frontendAgent)
		expect(broker.listRegisteredAgents()).toHaveLength(2)

		const reactAgents = broker.findAgentsByCapability('react')
		expect(reactAgents).toHaveLength(1)
		expect(reactAgents[0]?.id).toBe('frontend-specialist')

		const dockerAgents = broker.findAgentsByCapability('docker')
		expect(dockerAgents).toHaveLength(1)
		expect(dockerAgents[0]?.id).toBe('backend-specialist')
	})

	it('should validate message envelope schema with Zod', () => {
		const validEnvelope: A2AMessageEnvelope = {
			id: 'msg-1',
			sender: 'orchestrator',
			recipient: 'frontend-specialist',
			type: 'TASK_REQUEST',
			payload: { action: 'assess_skill', skill: 'react' },
			timestamp: Date.now(),
			correlationId: 'corr-123'
		}

		const parsed = A2AMessageEnvelopeSchema.parse(validEnvelope)
		expect(parsed.id).toBe('msg-1')
		expect(parsed.sender).toBe('orchestrator')

		expect(() => {
			A2AMessageEnvelopeSchema.parse({
				id: '',
				sender: '',
				recipient: '',
				type: 'INVALID_TYPE',
				payload: null,
				timestamp: 'not-a-number'
			})
		}).toThrow()
	})

	it('should dispatch point-to-point messages between subscribed agents', async () => {
		const orchestrator: AgentDescriptor = {
			id: 'orchestrator',
			name: 'Master Orchestrator',
			role: 'orchestrator',
			capabilities: ['coordination', 'synthesis'],
			description: 'Coordinates multi-agent workflows'
		}
		const frontendAgent: AgentDescriptor = {
			id: 'frontend-specialist',
			name: 'Frontend Specialist',
			role: 'specialist',
			capabilities: ['react'],
			description: 'Frontend drills'
		}

		broker.registerAgent(orchestrator)
		broker.registerAgent(frontendAgent)

		const receivedMessages: A2AMessageEnvelope[] = []
		broker.subscribe('frontend-specialist', async (msg) => {
			receivedMessages.push(msg)
		})

		await broker.send({
			id: 'msg-101',
			sender: 'orchestrator',
			recipient: 'frontend-specialist',
			type: 'TASK_REQUEST',
			payload: { topic: 'react-fiber' },
			timestamp: Date.now(),
			correlationId: 'corr-101'
		})

		expect(receivedMessages).toHaveLength(1)
		expect(receivedMessages[0]?.payload).toEqual({ topic: 'react-fiber' })
		expect(broker.getMessageHistory()).toHaveLength(1)
	})

	it('should support request-response pattern via correlationId matching', async () => {
		const orchestrator: AgentDescriptor = {
			id: 'orchestrator',
			name: 'Master Orchestrator',
			role: 'orchestrator',
			capabilities: ['coordination'],
			description: 'Coordinates workflow'
		}
		const diagnosticAgent: AgentDescriptor = {
			id: 'diagnostic-agent',
			name: 'Diagnostic Agent',
			role: 'specialist',
			capabilities: ['rubric-grading'],
			description: 'Evaluates candidate competence'
		}

		broker.registerAgent(orchestrator)
		broker.registerAgent(diagnosticAgent)

		broker.subscribe('diagnostic-agent', async (msg) => {
			if (msg.type === 'EVALUATION_REQUEST') {
				await broker.send({
					id: 'eval-resp-1',
					sender: 'diagnostic-agent',
					recipient: msg.sender,
					type: 'EVALUATION_RESULT',
					payload: { score: 88, tier: 'proficient', feedback: 'Solid grasp of RSC and Fiber' },
					timestamp: Date.now(),
					correlationId: msg.correlationId
				})
			}
		})

		const response = await broker.request({
			sender: 'orchestrator',
			recipient: 'diagnostic-agent',
			type: 'EVALUATION_REQUEST',
			payload: { candidateCode: 'const x = useMemo(() => expensive(), [])' },
			timestamp: Date.now()
		}, 2000)

		expect(response.type).toBe('EVALUATION_RESULT')
		expect(response.payload).toEqual({
			score: 88,
			tier: 'proficient',
			feedback: 'Solid grasp of RSC and Fiber'
		})
	})

	it('should broadcast messages to all subscribed agents', async () => {
		const agent1: AgentDescriptor = { id: 'agent-1', name: 'Agent 1', role: 'specialist', capabilities: ['c1'], description: '' }
		const agent2: AgentDescriptor = { id: 'agent-2', name: 'Agent 2', role: 'specialist', capabilities: ['c2'], description: '' }
		const orchestrator: AgentDescriptor = { id: 'orchestrator', name: 'Orchestrator', role: 'orchestrator', capabilities: ['coord'], description: '' }

		broker.registerAgent(agent1)
		broker.registerAgent(agent2)
		broker.registerAgent(orchestrator)

		const agent1Msgs: A2AMessageEnvelope[] = []
		const agent2Msgs: A2AMessageEnvelope[] = []

		broker.subscribe('agent-1', async (msg) => { agent1Msgs.push(msg) })
		broker.subscribe('agent-2', async (msg) => { agent2Msgs.push(msg) })

		await broker.broadcast({
			id: 'bcast-1',
			sender: 'orchestrator',
			type: 'INFORM',
			payload: { status: 'SESSION_INITIALIZED', candidateId: 'cand-001' },
			timestamp: Date.now(),
			correlationId: 'bcast-corr'
		})

		expect(agent1Msgs).toHaveLength(1)
		expect(agent2Msgs).toHaveLength(1)
		expect(agent1Msgs[0]?.payload).toEqual({ status: 'SESSION_INITIALIZED', candidateId: 'cand-001' })
	})
})

describe('A2UI Protocol Layer', () => {
	it('should validate RadarChart component schema', () => {
		const radar = createRadarChartComponent({
			title: 'Full Stack Competence Matrix',
			dimensions: [
				{ axis: 'Frontend Architecture', score: 85, benchmark: 75, domain: 'frontend' },
				{ axis: 'Backend & DB Internals', score: 90, benchmark: 80, domain: 'backend' },
				{ axis: 'AI & LLM Integration', score: 70, benchmark: 65, domain: 'ai-llm' },
				{ axis: 'System Design & Quality', score: 80, benchmark: 75, domain: 'architecture' }
			]
		})

		const validated = RadarChartSchema.parse(radar.props)
		expect(validated.dimensions).toHaveLength(4)
		expect(radar.component).toBe('RadarChart')
	})

	it('should validate CodeChallenge component schema', () => {
		const challenge = createCodeChallengeComponent({
			challengeId: 'drill-react-hook',
			title: 'Implement useDebouncedValue Hook',
			language: 'typescript',
			instructions: 'Create a custom React hook that delays updating the returned value until delay ms have elapsed.',
			starterCode: 'export function useDebouncedValue<T>(value: T, delay: number): T {\n\t// TODO\n}',
			testCases: [
				{ input: '("hello", 300)', expectedOutput: '"hello"', isHidden: false },
				{ input: '("world", 100)', expectedOutput: '"world"', isHidden: true }
			],
			hints: ['Use useEffect with setTimeout', 'Remember to cleanup the timer in return callback'],
			timeLimitSeconds: 600
		})

		const validated = CodeChallengeSchema.parse(challenge.props)
		expect(validated.challengeId).toBe('drill-react-hook')
		expect(validated.testCases).toHaveLength(2)
	})

	it('should validate QuizCard component schema', () => {
		const quiz = createQuizCardComponent({
			questionId: 'quiz-rsc-1',
			question: 'How does React Server Components (RSC) stream serialized UI to the client?',
			options: [
				{ id: 'opt-a', text: 'HTML markup with inline hydration JSON scripts', isCorrect: false },
				{ id: 'opt-b', text: 'Flight protocol JSON-like streaming format with module references and component payloads', isCorrect: true },
				{ id: 'opt-c', text: 'Binary WebAssembly bytecode stream', isCorrect: false },
				{ id: 'opt-d', text: 'GraphQL AST AST fragments over WebSocket', isCorrect: false }
			],
			explanation: 'RSC uses the React Flight wire format streaming JSON-like lines encoding element trees and client reference IDs.',
			domain: 'frontend',
			difficulty: 'senior'
		})

		const validated = QuizCardSchema.parse(quiz.props)
		expect(validated.options).toHaveLength(4)
		expect(validated.difficulty).toBe('senior')
	})

	it('should validate ProgressTimeline component schema', () => {
		const timeline = createProgressTimelineComponent({
			title: 'Interview Preparation Journey',
			currentStepIndex: 1,
			steps: [
				{ id: 's1', title: 'Profile & Resume Analysis', status: 'completed', description: 'Parsed skills & experience' },
				{ id: 's2', title: 'Core Diagnostic Assessment', status: 'in_progress', description: 'Assessing frontend & backend depths' },
				{ id: 's3', title: 'Targeted Deep-Dive Drills', status: 'pending', description: 'Addressing identified knowledge gaps' },
				{ id: 's4', title: 'Curated Vault Generation', status: 'pending', description: 'Compiling personalized study plan' }
			]
		})

		const validated = ProgressTimelineSchema.parse(timeline.props)
		expect(validated.steps).toHaveLength(4)
		expect(validated.currentStepIndex).toBe(1)
	})

	it('should validate StudyPlanCard component schema', () => {
		const plan = createStudyPlanCardComponent({
			title: 'Staff Full-Stack Prep Roadmap (4 Weeks)',
			targetRole: 'Staff Software Engineer',
			durationWeeks: 4,
			weeklyModules: [
				{
					week: 1,
					title: 'React Fiber, RSC & Realtime Frontend',
					skills: ['react', 'nextjs', 'websockets', 'zustand'],
					milestones: ['Build custom mini-reconciler', 'Debug RSC Flight stream serialization'],
					estimatedHours: 12
				},
				{
					week: 2,
					title: 'Distributed Backend & Database Internals',
					skills: ['postgresql', 'nodejs-express', 'docker'],
					milestones: ['Tune B-Tree and GIN indexes for 10M rows', 'Implement distributed idempotency key cache'],
					estimatedHours: 14
				}
			],
			priorityMatrix: [
				{ skill: 'React Fiber', priority: 'high', reason: 'High impact for target role' },
				{ skill: 'PostgreSQL Locks', priority: 'high', reason: 'Critical for backend system design' }
			]
		})

		const validated = StudyPlanCardSchema.parse(plan.props)
		expect(validated.weeklyModules).toHaveLength(2)
		expect(validated.durationWeeks).toBe(4)
	})

	it('should stream UI events and deltas through A2UIStream emitter', async () => {
		const stream = new A2UIStream()
		const receivedEvents: A2UIEvent[] = []

		stream.onEvent((event) => {
			receivedEvents.push(event)
		})

		const radar = createRadarChartComponent({
			title: 'Skill Matrix',
			dimensions: [{ axis: 'React', score: 90, benchmark: 80, domain: 'frontend' }]
		})

		stream.emitComponent('radar-slot', radar)
		stream.emitDelta('agent-explanation', 'Analyzing your solution for fiber scheduling...\n')
		stream.emitDelta('agent-explanation', 'Time complexity is O(N) and memory footprint is optimal.')
		stream.emitStateUpdate('session-status', { step: 'completed', score: 95 })
		stream.emitNotification('info', 'Next drill is ready!')

		expect(receivedEvents).toHaveLength(5)
		expect(receivedEvents[0]?.type).toBe('UI_RENDER_COMPONENT')
		expect(receivedEvents[1]?.type).toBe('UI_STREAM_DELTA')
		expect(receivedEvents[3]?.type).toBe('UI_UPDATE_STATE')
		expect(receivedEvents[4]?.type).toBe('UI_SHOW_NOTIFICATION')

		const firstEvent = receivedEvents[0]
		expect(firstEvent).toBeDefined()
		if (firstEvent) {
			const sseLines = stream.toSSEFormat(firstEvent)
			expect(sseLines).toContain('event: UI_RENDER_COMPONENT')
			expect(sseLines).toContain('data: {')
		}
	})
})

describe('AGUI Protocol Layer', () => {
	let eventLoop: AGUIEventLoop

	beforeEach(() => {
		eventLoop = new AGUIEventLoop()
	})

	it('should validate AGUI user action event envelopes', () => {
		const validSubmitCode = {
			id: 'evt-1',
			type: 'SubmitCode' as const,
			sessionId: 'sess-123',
			payload: {
				challengeId: 'drill-react-hook',
				code: 'export function useDebouncedValue(val, delay) { /* ... */ }',
				language: 'typescript',
				elapsedSeconds: 145
			},
			timestamp: Date.now()
		}

		const parsed = AGUIEventEnvelopeSchema.parse(validSubmitCode)
		expect(parsed.type).toBe('SubmitCode')
		const payload = parsed.payload as SubmitCodePayload
		expect(payload.challengeId).toBe('drill-react-hook')
	})

	it('should register handlers and dispatch SubmitCode events', async () => {
		let handledPayload: SubmitCodePayload | null = null

		eventLoop.registerHandler('SubmitCode', async (envelope) => {
			handledPayload = envelope.payload
			return {
				status: 'accepted',
				message: 'Code received for evaluation',
				data: { runId: 'run-999' }
			}
		})

		const result = await eventLoop.dispatch({
			id: 'evt-2',
			type: 'SubmitCode',
			sessionId: 'sess-1',
			payload: {
				challengeId: 'drill-crdt-sync',
				code: 'class LWWRegister { /* ... */ }',
				language: 'typescript',
				elapsedSeconds: 210
			},
			timestamp: Date.now()
		})

		expect(handledPayload).not.toBeNull()
		expect((handledPayload as SubmitCodePayload | null)?.challengeId).toBe('drill-crdt-sync')
		expect(result.status).toBe('accepted')
		expect(result.data).toEqual({ runId: 'run-999' })
	})

	it('should dispatch SelectChoice and SubmitProfile events', async () => {
		let choicePayload: SelectChoicePayload | null = null
		let profilePayload: SubmitProfilePayload | null = null

		eventLoop.registerHandler('SelectChoice', async (envelope) => {
			choicePayload = envelope.payload
			return { status: 'evaluated', data: { correct: true, score: 100 } }
		})

		eventLoop.registerHandler('SubmitProfile', async (envelope) => {
			profilePayload = envelope.payload
			return { status: 'ingested', data: { candidateId: 'cand-42' } }
		})

		const choiceResult = await eventLoop.dispatch({
			id: 'evt-3',
			type: 'SelectChoice',
			sessionId: 'sess-1',
			payload: {
				questionId: 'quiz-rsc-1',
				selectedOptionId: 'opt-b',
				timeTakenSeconds: 15
			},
			timestamp: Date.now()
		})

		const profileResult = await eventLoop.dispatch({
			id: 'evt-4',
			type: 'SubmitProfile',
			sessionId: 'sess-1',
			payload: {
				candidateName: 'Harsh Dave',
				targetRole: 'Senior Full Stack Engineer',
				targetLevel: 'senior',
				yearsExperience: 6,
				skills: ['React', 'Node.js', 'TypeScript', 'PostgreSQL', 'AI/LLM'],
				resumeRawText: 'Experienced Senior Engineer with React & Node expertise...',
				githubUrl: 'https://github.com/example'
			},
			timestamp: Date.now()
		})

		expect(choiceResult.status).toBe('evaluated')
		expect((choicePayload as SelectChoicePayload | null)?.selectedOptionId).toBe('opt-b')
		expect(profileResult.status).toBe('ingested')
		expect((profilePayload as SubmitProfilePayload | null)?.candidateName).toBe('Harsh Dave')
	})

	it('should support RequestDrill and FeedbackAction events', async () => {
		let drillPayload: RequestDrillPayload | null = null

		eventLoop.registerHandler('RequestDrill', async (envelope) => {
			drillPayload = envelope.payload
			return { status: 'drill_generated', data: { drillId: 'drill-postgres-locks' } }
		})

		const res = await eventLoop.dispatch({
			id: 'evt-5',
			type: 'RequestDrill',
			sessionId: 'sess-1',
			payload: {
				domain: 'backend',
				skillId: 'postgresql',
				difficulty: 'senior',
				drillType: 'debugging'
			},
			timestamp: Date.now()
		})

		expect(res.status).toBe('drill_generated')
		expect((drillPayload as RequestDrillPayload | null)?.drillType).toBe('debugging')
	})
})

describe('Memory Layer: Short-Term Session Store', () => {
	let memoryStore: SessionMemoryStore

	beforeEach(() => {
		memoryStore = new SessionMemoryStore()
	})

	it('should record turns and retrieve conversation history', () => {
		const sessionId = 'session-test-01'

		memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: 'I want to prepare for a Senior Full Stack role focused on React and Node.js.'
		})

		memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: 'orchestrator',
			content: 'Welcome! I will initiate a comprehensive diagnostic assessment across React, Node, and PostgreSQL.'
		})

		const turns = memoryStore.getTurns(sessionId)
		expect(turns).toHaveLength(2)
		expect(turns[0]?.role).toBe('user')
		expect(turns[1]?.role).toBe('agent')

		const recent = memoryStore.getRecentContext(sessionId, 1)
		expect(recent).toHaveLength(1)
		expect(recent[0]?.speaker).toBe('orchestrator')
	})

	it('should maintain scratchpad key-value data per session', () => {
		const sessionId = 'session-scratchpad-02'

		memoryStore.setScratchpad(sessionId, 'targetRole', 'Staff Frontend Engineer')
		memoryStore.setScratchpad(sessionId, 'weakSkills', ['websockets', 'framer-motion'])

		expect(memoryStore.getScratchpad<string>(sessionId, 'targetRole')).toBe('Staff Frontend Engineer')
		expect(memoryStore.getScratchpad<string[]>(sessionId, 'weakSkills')).toEqual(['websockets', 'framer-motion'])
		expect(memoryStore.getScratchpad(sessionId, 'nonExistent')).toBeUndefined()
	})

	it('should format summary and serialize/deserialize sessions', () => {
		const sessionId = 'session-export-03'

		memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: 'Can you quiz me on React Fiber?'
		})

		memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: 'frontend-specialist',
			content: 'Sure! What is the difference between current and workInProgress trees in React Fiber?'
		})

		const summary = memoryStore.getSummary(sessionId)
		expect(summary).toContain('candidate: Can you quiz me on React Fiber?')
		expect(summary).toContain('frontend-specialist:')

		const exported = memoryStore.exportSession(sessionId)
		expect(typeof exported).toBe('string')

		const newStore = new SessionMemoryStore()
		newStore.importSession(exported)
		expect(newStore.getTurns(sessionId)).toHaveLength(2)
	})
})

describe('Memory Layer: Persistent Knowledge Graph', () => {
	let kg: KnowledgeGraph
	let tempDir: string

	beforeEach(async () => {
		kg = new KnowledgeGraph()
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kg-test-'))
	})

	afterEach(async () => {
		try {
			await fs.rm(tempDir, { recursive: true, force: true })
		} catch {
			// ignore cleanup errors
		}
	})

	it('should add nodes and edges with typed relationships and attributes', () => {
		const domainNode: KnowledgeGraphNode = {
			id: 'domain-frontend',
			type: 'domain',
			label: 'Frontend Engineering',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: { category: 'core-web' }
		}

		const skillNode: KnowledgeGraphNode = {
			id: 'skill-react',
			type: 'skill',
			label: 'React & React Internals',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: { version: '19' }
		}

		kg.addNode(domainNode)
		kg.addNode(skillNode)

		const edge: KnowledgeGraphEdge = {
			id: 'edge-fe-react',
			source: 'domain-frontend',
			target: 'skill-react',
			relationship: 'CONTAINS',
			weight: 1.0,
			metadata: {}
		}

		kg.addEdge(edge)

		expect(kg.getNode('domain-frontend')?.label).toBe('Frontend Engineering')
		expect(kg.getNode('skill-react')?.label).toBe('React & React Internals')
		expect(kg.getOutgoingEdges('domain-frontend')).toHaveLength(1)
		expect(kg.getNeighbors('domain-frontend')).toHaveLength(1)
	})

	it('should update candidate skill competence and transition mastery tiers', () => {
		const candidateId = 'cand-101'
		const skillId = 'skill-react'

		kg.addNode({
			id: candidateId,
			type: 'candidate',
			label: 'Harsh Dave',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: { targetRole: 'Senior Full Stack' }
		})

		kg.addNode({
			id: skillId,
			type: 'skill',
			label: 'React',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: {}
		})

		// Record 1: Quiz passed with high score
		kg.recordAssessmentResult(skillId, 85, 100, 'Scored 85% on React Fiber architecture quiz')
		let updatedNode = kg.getNode(skillId)
		expect(updatedNode?.confidenceScore).toBeGreaterThan(0.7)
		expect(updatedNode?.masteryTier).toBe('proficient')
		expect(updatedNode?.evidenceCount).toBe(1)
		expect(updatedNode?.strengths).toContain('Scored 85% on React Fiber architecture quiz')

		// Record 2: Master-level challenge passed
		kg.recordAssessmentResult(skillId, 95, 100, 'Implemented custom reconciler and mini-fiber loop flawlessly')
		updatedNode = kg.getNode(skillId)
		expect(updatedNode?.confidenceScore).toBeGreaterThan(0.85)
		expect(updatedNode?.masteryTier).toBe('expert')
		expect(updatedNode?.evidenceCount).toBe(2)
	})

	it('should calculate candidate skill profiles and identify knowledge gaps', () => {
		// Setup Domains and Skills
		kg.addNode({
			id: 'domain-frontend',
			type: 'domain',
			label: 'Frontend',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: {}
		})

		kg.addNode({
			id: 'domain-backend',
			type: 'domain',
			label: 'Backend',
			masteryTier: 'unassessed',
			confidenceScore: 0.0,
			evidenceCount: 0,
			lastEvaluatedAt: null,
			strengths: [],
			weaknesses: [],
			metadata: {}
		})

		kg.addNode({
			id: 'skill-react',
			type: 'skill',
			label: 'React',
			masteryTier: 'expert',
			confidenceScore: 0.92,
			evidenceCount: 3,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: ['Fiber architecture', 'Custom hooks'],
			weaknesses: [],
			metadata: { domain: 'frontend' }
		})

		kg.addNode({
			id: 'skill-websockets',
			type: 'skill',
			label: 'WebSockets',
			masteryTier: 'novice',
			confidenceScore: 0.35,
			evidenceCount: 2,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: [],
			weaknesses: ['Heartbeat ping-pong timeouts', 'Reconnection backoff jitter'],
			metadata: { domain: 'frontend' }
		})

		kg.addNode({
			id: 'skill-postgresql',
			type: 'skill',
			label: 'PostgreSQL',
			masteryTier: 'proficient',
			confidenceScore: 0.82,
			evidenceCount: 2,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: ['EXPLAIN ANALYZE', 'GIN indexing'],
			weaknesses: [],
			metadata: { domain: 'backend' }
		})

		kg.addEdge({ id: 'e1', source: 'domain-frontend', target: 'skill-react', relationship: 'CONTAINS', weight: 1.0, metadata: {} })
		kg.addEdge({ id: 'e2', source: 'domain-frontend', target: 'skill-websockets', relationship: 'CONTAINS', weight: 1.0, metadata: {} })
		kg.addEdge({ id: 'e3', source: 'domain-backend', target: 'skill-postgresql', relationship: 'CONTAINS', weight: 1.0, metadata: {} })

		const profile = kg.getCandidateSkillProfile()
		expect(profile.totalSkillsAssessed).toBe(3)
		expect(profile.strongSkills.some((s) => s.id === 'skill-react')).toBe(true)
		expect(profile.weakSkills.some((s) => s.id === 'skill-websockets')).toBe(true)

		const gaps = kg.identifyKnowledgeGaps('Senior Full Stack Engineer', 0.7)
		expect(gaps.some((g) => g.skillId === 'skill-websockets')).toBe(true)
		expect(gaps.some((g) => g.skillId === 'skill-react')).toBe(false)
	})

	it('should serialize to JSON and persist to / load from disk', async () => {
		const filePath = path.join(tempDir, 'candidate-kg.json')

		kg.addNode({
			id: 'skill-gemini',
			type: 'skill',
			label: 'Gemini 2.5 Multimodal',
			masteryTier: 'proficient',
			confidenceScore: 0.85,
			evidenceCount: 2,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: ['Function calling', 'Thinking mode tuning'],
			weaknesses: [],
			metadata: { domain: 'ai-llm' }
		})

		kg.addNode({
			id: 'skill-streaming-sse',
			type: 'skill',
			label: 'Streaming SSE & Backpressure',
			masteryTier: 'proficient',
			confidenceScore: 0.88,
			evidenceCount: 2,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: ['TransformStream backpressure', 'SSE parsing'],
			weaknesses: [],
			metadata: { domain: 'ai-llm' }
		})

		kg.addEdge({
			id: 'edge-gemini-sse',
			source: 'skill-gemini',
			target: 'skill-streaming-sse',
			relationship: 'RELATED_TO',
			weight: 0.9,
			metadata: {}
		})

		await kg.saveToFile(filePath)

		const loadedKg = new KnowledgeGraph()
		await loadedKg.loadFromFile(filePath)

		expect(loadedKg.getAllNodes()).toHaveLength(2)
		expect(loadedKg.getAllEdges()).toHaveLength(1)

		const geminiNode = loadedKg.getNode('skill-gemini')
		expect(geminiNode?.label).toBe('Gemini 2.5 Multimodal')
		expect(geminiNode?.confidenceScore).toBe(0.85)
		expect(geminiNode?.masteryTier).toBe('proficient')

		const edge = loadedKg.getEdge('edge-gemini-sse')
		expect(edge?.relationship).toBe('RELATED_TO')
		expect(edge?.weight).toBe(0.9)
	})
})
