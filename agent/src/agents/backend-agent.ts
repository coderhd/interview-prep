import { BaseAgent, type BaseAgentContext } from './base-agent.js'
import type { A2AMessageEnvelope } from '../protocols/a2a-protocol.js'
import {
	type QuizCardProps,
	type CodeChallengeProps,
	createQuizCardComponent,
	createCodeChallengeComponent
} from '../protocols/a2ui-protocol.js'
import { CodeEvaluatorSkill, type CodeEvaluationResult } from '../skills/code-evaluator.skill.js'
import { RubricGraderSkill, type RubricGradingResult } from '../skills/rubric-grader.skill.js'

export const BACKEND_AGENT_DESCRIPTOR = {
	id: 'backend-agent',
	name: 'Backend Specialist Agent',
	role: 'specialist' as const,
	capabilities: [
		'nodejs-express',
		'supabase',
		'firebase',
		'postgresql',
		'oracle-db',
		'spring-boot',
		'rest-graphql',
		'docker',
		'gcp'
	],
	description: 'Assesses and drills Senior/Staff backend architecture, Node.js libuv internals, PostgreSQL MVCC, Docker, and distributed BaaS'
}

export const BACKEND_DIAGNOSTIC_QUIZZES: QuizCardProps[] = [
	{
		questionId: 'quiz-be-eventloop-1',
		question: 'In the Node.js Libuv event loop, in what order do `process.nextTick()`, Promise microtasks, and `setImmediate()` execute after an I/O poll phase completes?',
		options: [
			{ id: 'opt-a', text: '`setImmediate()` executes first, followed by `process.nextTick()`, then Promise microtasks.', isCorrect: false },
			{ id: 'opt-b', text: '`process.nextTick()` microtasks drain immediately, followed by Promise microtasks, before transitioning to the Check phase where `setImmediate()` callbacks execute.', isCorrect: true },
			{ id: 'opt-c', text: 'All three execute concurrently across background worker threads.', isCorrect: false },
			{ id: 'opt-d', text: '`setTimeout(..., 0)` always takes priority over `process.nextTick()`.', isCorrect: false }
		],
		explanation: 'Node.js processes the microtask queue (`process.nextTick` highest priority, followed by standard Promise resolution microtasks) immediately after the current operation finishes, before proceeding to the Check phase where `setImmediate` is invoked.',
		domain: 'domain-backend',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-be-postgres-1',
		question: 'How does PostgreSQL Multi-Version Concurrency Control (MVCC) ensure non-blocking read queries during heavy concurrent writes?',
		options: [
			{ id: 'opt-a', text: 'It creates a full copy of the entire table database file for each incoming query.', isCorrect: false },
			{ id: 'opt-b', text: 'Rows are tagged with `xmin` (creation transaction ID) and `xmax` (deletion/update transaction ID), allowing transactions to read consistent snapshots without acquiring table-level read locks.', isCorrect: true },
			{ id: 'opt-c', text: 'It uses Redis in-memory shadow tables for all write queries.', isCorrect: false },
			{ id: 'opt-d', text: 'It locks all read queries until current write transactions commit.', isCorrect: false }
		],
		explanation: 'PostgreSQL MVCC writes new row tuples with `xmin` and marks old tuples with `xmax`. Each transaction sees only tuples created before its snapshot and not yet deleted by committed transactions, eliminating read-write lock contention.',
		domain: 'domain-backend',
		difficulty: 'staff'
	},
	{
		questionId: 'quiz-be-docker-1',
		question: 'What is the primary security and performance benefit of a multi-stage Docker build for a Node.js production service?',
		options: [
			{ id: 'opt-a', text: 'It allows the container to run without any Linux kernel dependencies.', isCorrect: false },
			{ id: 'opt-b', text: 'It isolates devDependencies, compilers, and build tools in a transient build stage, resulting in a minimal, lightweight, non-root production image with a reduced attack surface.', isCorrect: true },
			{ id: 'opt-c', text: 'It automatically encrypts all HTTP traffic passing into the container.', isCorrect: false },
			{ id: 'opt-d', text: 'It converts JavaScript code into native machine assembly code.', isCorrect: false }
		],
		explanation: 'Multi-stage Docker builds build assets in intermediate builder containers and copy only runtime production artifacts into a hardened, minimal base (like Alpine or Distroless), drastically shrinking image size and eliminating dev dependency vulnerabilities.',
		domain: 'domain-backend',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-be-graphql-1',
		question: 'How do you prevent the classic N+1 query problem when resolving nested relationships in GraphQL or REST microservices?',
		options: [
			{ id: 'opt-a', text: 'Disable nested relational schemas entirely.', isCorrect: false },
			{ id: 'opt-b', text: 'Use a batching and caching utility like DataLoader to coalesce individual ID lookups within an event loop tick into a single batched SQL query (e.g. `WHERE id IN (...)`).', isCorrect: true },
			{ id: 'opt-c', text: 'Cache all database queries permanently in LocalStorage.', isCorrect: false },
			{ id: 'opt-d', text: 'Switch from PostgreSQL to an unindexed NoSQL database.', isCorrect: false }
		],
		explanation: 'DataLoader uses Node.js event-loop tick coalescing to collect individual record requests across resolvers into a single batched `SELECT ... WHERE id IN (...)` query and memoizes results for the duration of the request.',
		domain: 'domain-backend',
		difficulty: 'senior'
	}
]

export const BACKEND_CODE_CHALLENGES: CodeChallengeProps[] = [
	{
		challengeId: 'drill-be-ratelimit',
		title: 'Implement Token Bucket Rate Limiter',
		language: 'typescript',
		instructions: 'Implement a Token Bucket rate limiter function `checkRateLimit(key: string, capacity: number, refillRatePerSec: number): boolean` that tracks token buckets and permits requests if tokens are available.',
		starterCode: `const buckets = new Map()

function checkRateLimit(key, capacity, refillRatePerSec) {
	// Implement token bucket refill and consumption
	return true
}`,
		testCases: [
			{ input: '("user-1", 5, 1)', expectedOutput: 'true', isHidden: false },
			{ input: '("user-2", 10, 2)', expectedOutput: 'true', isHidden: false },
			{ input: '("user-3", 1, 0.5)', expectedOutput: 'true', isHidden: true }
		],
		hints: [
			'Track last refill timestamp and current token count per key',
			'Refill tokens based on elapsed seconds: Math.min(capacity, current + elapsed * rate)'
		],
		timeLimitSeconds: 300
	}
]

export class BackendAgent extends BaseAgent {
	private readonly codeEvaluator: CodeEvaluatorSkill
	private readonly rubricGrader: RubricGraderSkill

	constructor(context: BaseAgentContext) {
		super(BACKEND_AGENT_DESCRIPTOR, context)
		this.codeEvaluator = new CodeEvaluatorSkill()
		this.rubricGrader = new RubricGraderSkill()
	}

	public getDiagnosticQuizzes(): QuizCardProps[] {
		return [...BACKEND_DIAGNOSTIC_QUIZZES]
	}

	public getCodeChallenges(): CodeChallengeProps[] {
		return [...BACKEND_CODE_CHALLENGES]
	}

	public evaluateQuizAnswer(questionId: string, selectedOptionId: string): {
		isCorrect: boolean
		score: number
		explanation: string
		question?: QuizCardProps
	} {
		const question = BACKEND_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (!question) {
			return {
				isCorrect: false,
				score: 0,
				explanation: `Question ${questionId} not found in Backend Specialist bank.`
			}
		}

		const selectedOption = question.options.find((o) => o.id === selectedOptionId)
		const isCorrect = !!selectedOption?.isCorrect
		const score = isCorrect ? 100 : 25

		const skillId = this.mapQuestionToSkillId(questionId)
		const evidence = `Backend Quiz [${question.difficulty.toUpperCase()}]: ${isCorrect ? 'Correctly identified' : 'Missed'} concept in '${question.question.slice(0, 50)}...'`

		this.knowledgeGraph.recordAssessmentResult(skillId, score, 100, evidence)

		return {
			isCorrect,
			score,
			explanation: question.explanation,
			question
		}
	}

	public evaluateCodeSubmission(
		challengeId: string,
		code: string,
		language: 'typescript' | 'javascript' = 'typescript'
	): CodeEvaluationResult {
		const challenge = BACKEND_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		const testCases = [
			{ id: 'tc-1', input: ['user-1', 5, 1], expected: true, isHidden: false },
			{ id: 'tc-2', input: ['user-2', 10, 2], expected: true, isHidden: false },
			{ id: 'tc-3', input: ['user-3', 1, 0.5], expected: true, isHidden: true, isEdgeCase: true }
		]

		const result = this.codeEvaluator.evaluate({
			submissionId: `be-code-${Date.now()}`,
			problemTitle: challenge?.title ?? 'Backend Live Coding Challenge',
			language,
			code,
			testCases,
			expectedTimeComplexity: 'O(1)',
			expectedSpaceComplexity: 'O(1)'
		})

		const skillId = 'skill-nodejs'
		const evidence = `Backend Coding [${challengeId}]: Scored ${result.totalScore}/100 (${result.status.toUpperCase()})`
		this.knowledgeGraph.recordAssessmentResult(skillId, result.totalScore, 100, evidence)

		return result
	}

	public evaluateConceptualAnswer(
		question: string,
		answer: string,
		targetRole: string = 'Senior Backend Engineer'
	): RubricGradingResult {
		const result = this.rubricGrader.gradeConceptual(question, answer, targetRole)
		const skillId = 'skill-nodejs'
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
						domain: 'domain-backend',
						quizzes: this.getDiagnosticQuizzes(),
						challenges: this.getCodeChallenges()
					})
				} else if (action === 'evaluate_quiz') {
					const questionId = payload?.['questionId'] as string
					const selectedOptionId = payload?.['selectedOptionId'] as string
					const evalResult = this.evaluateQuizAnswer(questionId, selectedOptionId)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_code') {
					const challengeId = (payload?.['challengeId'] as string) || 'drill-be-ratelimit'
					const code = (payload?.['code'] as string) || ''
					const language = (payload?.['language'] as 'typescript' | 'javascript') || 'typescript'
					const evalResult = this.evaluateCodeSubmission(challengeId, code, language)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_conceptual') {
					const question = (payload?.['question'] as string) || ''
					const answer = (payload?.['answer'] as string) || ''
					const evalResult = this.evaluateConceptualAnswer(question, answer)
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
				const question = (payload?.['question'] as string) || 'Explain Node.js event loop'
				const answer = (payload?.['answer'] as string) || ''
				const result = this.evaluateConceptualAnswer(question, answer)
				await this.reply(envelope, 'EVALUATION_RESULT', result)
				break
			}

			case 'QUERY': {
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					domain: 'Backend, Cloud & Database Internals',
					quizzesCount: BACKEND_DIAGNOSTIC_QUIZZES.length,
					challengesCount: BACKEND_CODE_CHALLENGES.length
				})
				break
			}

			default:
				break
		}
	}

	public renderQuizCard(questionId: string, slotId: string = 'quiz-slot'): void {
		const quiz = BACKEND_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (quiz) {
			this.emitUIComponent(slotId, createQuizCardComponent(quiz))
		}
	}

	public renderCodeChallenge(challengeId: string, slotId: string = 'challenge-slot'): void {
		const challenge = BACKEND_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		if (challenge) {
			this.emitUIComponent(slotId, createCodeChallengeComponent(challenge))
		}
	}

	private mapQuestionToSkillId(questionId: string): string {
		if (questionId.includes('eventloop')) return 'skill-nodejs'
		if (questionId.includes('postgres')) return 'skill-postgresql'
		if (questionId.includes('docker')) return 'skill-docker'
		if (questionId.includes('graphql')) return 'skill-graphql'
		return 'skill-nodejs'
	}
}
