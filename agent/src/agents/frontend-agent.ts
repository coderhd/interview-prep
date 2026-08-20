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

export const FRONTEND_AGENT_DESCRIPTOR = {
	id: 'frontend-agent',
	name: 'Frontend Specialist Agent',
	role: 'specialist' as const,
	capabilities: [
		'react',
		'nextjs',
		'typescript',
		'zustand',
		'redux-toolkit',
		'tailwind-css',
		'websockets',
		'framer-motion',
		'react-native'
	],
	description: 'Assesses and drills Senior/Staff frontend architecture, React fiber internals, RSC, state management, and realtime protocols'
}

export const FRONTEND_DIAGNOSTIC_QUIZZES: QuizCardProps[] = [
	{
		questionId: 'quiz-fe-fiber-1',
		question: 'In the React 19 Fiber architecture, what distinguishes the Render Phase from the Commit Phase?',
		options: [
			{ id: 'opt-a', text: 'Render Phase is synchronous and updates the DOM directly; Commit Phase calculates hooks.', isCorrect: false },
			{ id: 'opt-b', text: 'Render Phase traverses the Fiber tree asynchronously and can be paused/aborted via Scheduler lanes; Commit Phase is synchronous and executes DOM mutations and layout effects.', isCorrect: true },
			{ id: 'opt-c', text: 'Render Phase only executes on the Node.js server; Commit Phase runs in the browser web worker.', isCorrect: false },
			{ id: 'opt-d', text: 'Render Phase compiles JSX into WebAssembly bytecode; Commit Phase executes the bytecode.', isCorrect: false }
		],
		explanation: 'The Render phase builds the workInProgress Fiber tree and is interruptible via time-slicing and Priority Lanes. Once work completes, React commits mutations synchronously to the DOM in the Commit phase.',
		domain: 'domain-frontend',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-fe-rsc-1',
		question: 'How does Next.js App Router stream React Server Components (RSC) over HTTP without sending client component JS?',
		options: [
			{ id: 'opt-a', text: 'It serializes the virtual tree into the compact Flight wire format streaming JSON lines with client module references ($R).', isCorrect: true },
			{ id: 'opt-b', text: 'It converts all server components into static HTML strings that replace the entire <html> document on each navigation.', isCorrect: false },
			{ id: 'opt-c', text: 'It compiles server components to WebAssembly blobs and executes them via SharedArrayBuffer.', isCorrect: false },
			{ id: 'opt-d', text: 'It transfers Redux action streams over raw WebSocket frames.', isCorrect: false }
		],
		explanation: 'RSC streams a specialized JSON-like Flight wire format. Server components are rendered to virtual tree representations, and client components are referenced by module IDs ($R) without packaging server dependencies into the client bundle.',
		domain: 'domain-frontend',
		difficulty: 'staff'
	},
	{
		questionId: 'quiz-fe-zustand-1',
		question: 'Why does Zustand scale better than standard React Context for high-frequency updates (e.g. 60 FPS animations or stock tickers)?',
		options: [
			{ id: 'opt-a', text: 'Zustand stores state in LocalStorage instead of memory.', isCorrect: false },
			{ id: 'opt-b', text: 'Zustand bypasses React reconciliation entirely using transient subscriptions and selector equality checks (useSyncExternalStore), preventing unselected component re-renders.', isCorrect: true },
			{ id: 'opt-c', text: 'Zustand runs in a background Web Worker process.', isCorrect: false },
			{ id: 'opt-d', text: 'Zustand converts state changes into GraphQL mutations.', isCorrect: false }
		],
		explanation: 'React Context triggers re-renders on all consuming components whenever context value changes. Zustand utilizes transient subscriptions via useSyncExternalStore, only re-rendering components whose specific selected slice changed according to equality comparison.',
		domain: 'domain-frontend',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-fe-websocket-1',
		question: 'What is the recommended strategy to detect dead WebSocket connections behind AWS ALB or Cloudflare proxies?',
		options: [
			{ id: 'opt-a', text: 'Rely purely on browser window "offline" event listeners.', isCorrect: false },
			{ id: 'opt-b', text: 'Implement an active application-level Heartbeat (Ping/Pong) loop with timeout thresholds and exponential backoff reconnection with jitter.', isCorrect: true },
			{ id: 'opt-c', text: 'Set TCP keep-alive to 24 hours on the reverse proxy.', isCorrect: false },
			{ id: 'opt-d', text: 'Re-open a new WebSocket connection on every user keystroke.', isCorrect: false }
		],
		explanation: 'Silent proxy disconnects, NAT timeouts, and half-open TCP states cannot be detected by TCP keep-alive alone. An application-level Ping/Pong heartbeat with missed-beat thresholds and jittered exponential backoff is required.',
		domain: 'domain-frontend',
		difficulty: 'senior'
	}
]

export const FRONTEND_CODE_CHALLENGES: CodeChallengeProps[] = [
	{
		challengeId: 'drill-fe-debounce',
		title: 'Implement Custom useDebouncedValue Hook',
		language: 'typescript',
		instructions: 'Implement a TypeScript function `useDebouncedValue<T>(value: T, delayMs: number): T` that delays propagating state changes until delayMs has elapsed, ensuring proper timer cleanup on unmount or input change.',
		starterCode: `function useDebouncedValue(value, delayMs) {
	// Implement debounce logic returning latest debounced value
	return value
}`,
		testCases: [
			{ input: '("initial", 100)', expectedOutput: '"initial"', isHidden: false },
			{ input: '("fast-typing", 200)', expectedOutput: '"fast-typing"', isHidden: false },
			{ input: '(12345, 50)', expectedOutput: '12345', isHidden: true }
		],
		hints: [
			'Track active timer ID in a ref or local closure',
			'Clear existing timeout whenever value or delayMs changes'
		],
		timeLimitSeconds: 300
	}
]

export class FrontendAgent extends BaseAgent {
	private readonly codeEvaluator: CodeEvaluatorSkill
	private readonly rubricGrader: RubricGraderSkill

	constructor(context: BaseAgentContext) {
		super(FRONTEND_AGENT_DESCRIPTOR, context)
		this.codeEvaluator = new CodeEvaluatorSkill()
		this.rubricGrader = new RubricGraderSkill()
	}

	public getDiagnosticQuizzes(): QuizCardProps[] {
		return [...FRONTEND_DIAGNOSTIC_QUIZZES]
	}

	public getCodeChallenges(): CodeChallengeProps[] {
		return [...FRONTEND_CODE_CHALLENGES]
	}

	public evaluateQuizAnswer(questionId: string, selectedOptionId: string): {
		isCorrect: boolean
		score: number
		explanation: string
		question?: QuizCardProps
	} {
		const question = FRONTEND_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (!question) {
			return {
				isCorrect: false,
				score: 0,
				explanation: `Question ${questionId} not found in Frontend Specialist bank.`
			}
		}

		const selectedOption = question.options.find((o) => o.id === selectedOptionId)
		const isCorrect = !!selectedOption?.isCorrect
		const score = isCorrect ? 100 : 25

		const skillId = this.mapQuestionToSkillId(questionId)
		const evidence = `Frontend Quiz [${question.difficulty.toUpperCase()}]: ${isCorrect ? 'Correctly identified' : 'Missed'} concept in '${question.question.slice(0, 50)}...'`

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
		const challenge = FRONTEND_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		const testCases = [
			{ id: 'tc-1', input: ['initial', 100], expected: 'initial', isHidden: false },
			{ id: 'tc-2', input: ['fast-typing', 200], expected: 'fast-typing', isHidden: false },
			{ id: 'tc-3', input: [12345, 50], expected: 12345, isHidden: true, isEdgeCase: true }
		]

		const result = this.codeEvaluator.evaluate({
			submissionId: `fe-code-${Date.now()}`,
			problemTitle: challenge?.title ?? 'Frontend Live Coding Challenge',
			language,
			code,
			testCases,
			expectedTimeComplexity: 'O(1)',
			expectedSpaceComplexity: 'O(1)'
		})

		const skillId = 'skill-react'
		const evidence = `Frontend Coding [${challengeId}]: Scored ${result.totalScore}/100 (${result.status.toUpperCase()})`
		this.knowledgeGraph.recordAssessmentResult(skillId, result.totalScore, 100, evidence)

		return result
	}

	public evaluateConceptualAnswer(
		question: string,
		answer: string,
		targetRole: string = 'Senior Frontend Engineer'
	): RubricGradingResult {
		const result = this.rubricGrader.gradeConceptual(question, answer, targetRole)
		const skillId = 'skill-react'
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
						domain: 'domain-frontend',
						quizzes: this.getDiagnosticQuizzes(),
						challenges: this.getCodeChallenges()
					})
				} else if (action === 'evaluate_quiz') {
					const questionId = payload?.['questionId'] as string
					const selectedOptionId = payload?.['selectedOptionId'] as string
					const evalResult = this.evaluateQuizAnswer(questionId, selectedOptionId)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_code') {
					const challengeId = (payload?.['challengeId'] as string) || 'drill-fe-debounce'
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
				const question = (payload?.['question'] as string) || 'Explain React Fiber internals'
				const answer = (payload?.['answer'] as string) || ''
				const result = this.evaluateConceptualAnswer(question, answer)
				await this.reply(envelope, 'EVALUATION_RESULT', result)
				break
			}

			case 'QUERY': {
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					domain: 'Frontend & Mobile Architecture',
					quizzesCount: FRONTEND_DIAGNOSTIC_QUIZZES.length,
					challengesCount: FRONTEND_CODE_CHALLENGES.length
				})
				break
			}

			default:
				break
		}
	}

	public renderQuizCard(questionId: string, slotId: string = 'quiz-slot'): void {
		const quiz = FRONTEND_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (quiz) {
			this.emitUIComponent(slotId, createQuizCardComponent(quiz))
		}
	}

	public renderCodeChallenge(challengeId: string, slotId: string = 'challenge-slot'): void {
		const challenge = FRONTEND_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		if (challenge) {
			this.emitUIComponent(slotId, createCodeChallengeComponent(challenge))
		}
	}

	private mapQuestionToSkillId(questionId: string): string {
		if (questionId.includes('fiber')) return 'skill-react'
		if (questionId.includes('rsc')) return 'skill-nextjs'
		if (questionId.includes('zustand')) return 'skill-zustand'
		if (questionId.includes('websocket')) return 'skill-websockets'
		return 'skill-react'
	}
}
