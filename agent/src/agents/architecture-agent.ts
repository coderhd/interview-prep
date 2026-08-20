import { BaseAgent, type BaseAgentContext } from './base-agent.js'
import type { A2AMessageEnvelope } from '../protocols/a2a-protocol.js'
import {
	type QuizCardProps,
	createQuizCardComponent
} from '../protocols/a2ui-protocol.js'
import { RubricGraderSkill, type RubricGradingResult } from '../skills/rubric-grader.skill.js'

export const ARCHITECTURE_AGENT_DESCRIPTOR = {
	id: 'architecture-agent',
	name: 'Architecture & System Design Specialist Agent',
	role: 'specialist' as const,
	capabilities: [
		'system-design',
		'distributed-systems',
		'crdt-local-first',
		'solid-architecture',
		'core-web-vitals',
		'design-systems',
		'microservices',
		'performance'
	],
	description: 'Assesses and drills Senior/Staff system design, distributed data sync (CRDTs), SOLID patterns, Core Web Vitals, and behavioral STAR stories'
}

export const ARCHITECTURE_DIAGNOSTIC_QUIZZES: QuizCardProps[] = [
	{
		questionId: 'quiz-arch-crdt-1',
		question: 'Why are Conflict-free Replicated Data Types (CRDTs) mathematically superior to Centralized Operational Transformation (OT) for local-first peer-to-peer document collaboration?',
		options: [
			{ id: 'opt-a', text: 'CRDTs require an active internet connection at all times.', isCorrect: false },
			{ id: 'opt-b', text: 'CRDT operations form a join-semilattice where merge operations are commutative, associative, and idempotent (LUB), guaranteeing eventual consistency without a central coordinating lock server.', isCorrect: true },
			{ id: 'opt-c', text: 'CRDTs compress text documents by 90% using gzip.', isCorrect: false },
			{ id: 'opt-d', text: 'CRDTs execute faster because they do not track vector clocks or causal metadata.', isCorrect: false }
		],
		explanation: 'CRDT state and operation models guarantee strong eventual consistency via commutative, associative, and idempotent merges. Peers can mutate state fully offline and merge concurrently in any arbitrary network order without lock contention or transform reordering.',
		domain: 'domain-system-design',
		difficulty: 'staff'
	},
	{
		questionId: 'quiz-arch-cwv-1',
		question: 'In Google Core Web Vitals, how does Interaction to Next Paint (INP) measure web responsiveness compared to First Input Delay (FID)?',
		options: [
			{ id: 'opt-a', text: 'INP only measures the initial page load time.', isCorrect: false },
			{ id: 'opt-b', text: 'INP observes all user interactions (clicks, taps, keypresses) throughout the entire page lifecycle and reports the 98th percentile latency including input delay, processing time, and presentation delay.', isCorrect: true },
			{ id: 'opt-c', text: 'INP measures server-side TTFB latency.', isCorrect: false },
			{ id: 'opt-d', text: 'INP is only active on mobile devices.', isCorrect: false }
		],
		explanation: 'Unlike FID which only tracked the input delay of the very first click, INP is a comprehensive metric assessing the full interaction duration (Input Delay + Event Handler Processing Time + Presentation Frame Paint Delay) across all interactions throughout the full page lifecycle.',
		domain: 'domain-system-design',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-arch-solid-1',
		question: 'Which SOLID principle is directly violated when a high-level PaymentGatewayService directly instantiates concrete StripeClient and PayPalClient instances with `new` inside its methods?',
		options: [
			{ id: 'opt-a', text: 'Single Responsibility Principle only.', isCorrect: false },
			{ id: 'opt-b', text: 'Dependency Inversion Principle (DIP) and Open-Closed Principle (OCP); high-level modules should depend on abstract payment interfaces rather than concrete details.', isCorrect: true },
			{ id: 'opt-c', text: 'Liskov Substitution Principle only.', isCorrect: false },
			{ id: 'opt-d', text: 'Interface Segregation Principle only.', isCorrect: false }
		],
		explanation: 'Directly instantiating concrete implementations violates Dependency Inversion (high-level policy depends on low-level detail) and Open-Closed (cannot add a new payment provider without modifying the high-level service code). Decoupling via an `IPaymentProvider` interface resolves both.',
		domain: 'domain-system-design',
		difficulty: 'senior'
	}
]

export class ArchitectureAgent extends BaseAgent {
	private readonly rubricGrader: RubricGraderSkill

	constructor(context: BaseAgentContext) {
		super(ARCHITECTURE_AGENT_DESCRIPTOR, context)
		this.rubricGrader = new RubricGraderSkill()
	}

	public getDiagnosticQuizzes(): QuizCardProps[] {
		return [...ARCHITECTURE_DIAGNOSTIC_QUIZZES]
	}

	public evaluateQuizAnswer(questionId: string, selectedOptionId: string): {
		isCorrect: boolean
		score: number
		explanation: string
		question?: QuizCardProps
	} {
		const question = ARCHITECTURE_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (!question) {
			return {
				isCorrect: false,
				score: 0,
				explanation: `Question ${questionId} not found in Architecture Specialist bank.`
			}
		}

		const selectedOption = question.options.find((o) => o.id === selectedOptionId)
		const isCorrect = !!selectedOption?.isCorrect
		const score = isCorrect ? 100 : 25

		const skillId = 'skill-system-design'
		const evidence = `Architecture Quiz [${question.difficulty.toUpperCase()}]: ${isCorrect ? 'Correctly identified' : 'Missed'} concept in '${question.question.slice(0, 50)}...'`

		this.knowledgeGraph.recordAssessmentResult(skillId, score, 100, evidence)

		return {
			isCorrect,
			score,
			explanation: question.explanation,
			question
		}
	}

	public evaluateSystemDesign(
		question: string,
		candidateAnswer: string,
		targetRole: string = 'Staff Software Engineer'
	): RubricGradingResult {
		const result = this.rubricGrader.gradeSystemDesign(question, candidateAnswer, targetRole)
		const skillId = 'skill-system-design'
		this.rubricGrader.recordResultInGraph(this.knowledgeGraph, skillId, result)
		return result
	}

	public evaluateBehavioralSTAR(
		question: string,
		candidateAnswer: string,
		targetRole: string = 'Senior / Staff Software Engineer'
	): RubricGradingResult {
		const result = this.rubricGrader.gradeBehavioral(question, candidateAnswer, targetRole)
		const skillId = 'skill-system-design'
		this.rubricGrader.recordResultInGraph(this.knowledgeGraph, skillId, result)
		return result
	}

	public async handleMessage(envelope: A2AMessageEnvelope): Promise<void> {
		const payload = envelope.payload as Record<string, unknown> | undefined
		const action = payload?.['action'] as string | undefined

		switch (envelope.type) {
			case 'TASK_REQUEST': {
				if (action === 'get_diagnostic_questions') {
					await this.reply(envelope, 'TASK_RESPONSE', {
						domain: 'domain-system-design',
						quizzes: this.getDiagnosticQuizzes()
					})
				} else if (action === 'evaluate_quiz') {
					const questionId = payload?.['questionId'] as string
					const selectedOptionId = payload?.['selectedOptionId'] as string
					const evalResult = this.evaluateQuizAnswer(questionId, selectedOptionId)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_system_design') {
					const question = (payload?.['question'] as string) || 'Design a high-throughput distributed system'
					const answer = (payload?.['answer'] as string) || ''
					const evalResult = this.evaluateSystemDesign(question, answer)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_behavioral') {
					const question = (payload?.['question'] as string) || 'Describe a high-stakes production crisis'
					const answer = (payload?.['answer'] as string) || ''
					const evalResult = this.evaluateBehavioralSTAR(question, answer)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else {
					await this.reply(envelope, 'TASK_RESPONSE', {
						status: 'acknowledged',
						agentId: this.descriptor.id,
						capabilities: this.descriptor.capabilities
					})
				}
				break
			}

			case 'EVALUATION_REQUEST': {
				const question = (payload?.['question'] as string) || 'System Design evaluation'
				const answer = (payload?.['answer'] as string) || ''
				const result = this.evaluateSystemDesign(question, answer)
				await this.reply(envelope, 'EVALUATION_RESULT', result)
				break
			}

			case 'QUERY': {
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					domain: 'System Design & Engineering Architecture',
					quizzesCount: ARCHITECTURE_DIAGNOSTIC_QUIZZES.length
				})
				break
			}

			default:
				break
		}
	}

	public renderQuizCard(questionId: string, slotId: string = 'quiz-slot'): void {
		const quiz = ARCHITECTURE_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (quiz) {
			this.emitUIComponent(slotId, createQuizCardComponent(quiz))
		}
	}
}
