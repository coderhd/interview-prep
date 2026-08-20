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

export const AI_AGENT_DESCRIPTOR = {
	id: 'ai-agent',
	name: 'AI & LLM Specialist Agent',
	role: 'specialist' as const,
	capabilities: [
		'openai-apis',
		'gemini',
		'groq-ollama',
		'vercel-ai-sdk',
		'streaming-sse',
		'structured-outputs',
		'function-calling',
		'zod-schemas',
		'prompt-optimization'
	],
	description: 'Assesses and drills Senior/Staff AI/LLM engineering, streaming SSE backpressure, Vercel AI SDK, structured schema validation, and tool calling loops'
}

export const AI_DIAGNOSTIC_QUIZZES: QuizCardProps[] = [
	{
		questionId: 'quiz-ai-streaming-1',
		question: 'When streaming token chunks from an LLM API (OpenAI / Gemini) over Server-Sent Events (SSE) to a high-latency client, how do you prevent server-side memory buffer exhaustion (buffer bloat)?',
		options: [
			{ id: 'opt-a', text: 'Store all tokens in a global Node.js array and flush at once when the stream ends.', isCorrect: false },
			{ id: 'opt-b', text: 'Use WHATWG `ReadableStream` / `TransformStream` with standard backpressure propagation, pausing upstream LLM read loops when downstream client TCP socket write buffers are full.', isCorrect: true },
			{ id: 'opt-c', text: 'Compress all tokens into ZIP files on the fly.', isCorrect: false },
			{ id: 'opt-d', text: 'Increase the Node.js max heap size to 64GB.', isCorrect: false }
		],
		explanation: 'Standard Node.js streams and WHATWG `TransformStream` implement high-water-mark backpressure. When downstream TCP buffers fill, `.write()` returns false or the pull controller yields, pausing the upstream LLM generator until the client drains.',
		domain: 'domain-ai-llm',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-ai-structured-1',
		question: 'What is the key difference between prompting for JSON vs using OpenAI / Gemini JSON Schema Structured Outputs with Zod?',
		options: [
			{ id: 'opt-a', text: 'There is no difference; both rely purely on prompt instruction phrasing.', isCorrect: false },
			{ id: 'opt-b', text: 'Structured Outputs constrain the LLM decoding logits at sampling time with a Context-Free Grammar (CFG), guaranteeing 100% schema adherence without invalid keys or missing fields.', isCorrect: true },
			{ id: 'opt-c', text: 'Structured Outputs only work for numerical inputs.', isCorrect: false },
			{ id: 'opt-d', text: 'JSON Schema mode makes the LLM run 10x slower.', isCorrect: false }
		],
		explanation: 'Grammar-constrained decoding intercepts the model token sampling loop, masking logits for tokens that violate the target JSON schema grammar, which mathematically guarantees valid JSON adhering to the Zod schema.',
		domain: 'domain-ai-llm',
		difficulty: 'staff'
	},
	{
		questionId: 'quiz-ai-sdk-1',
		question: 'In Vercel AI SDK Core 3.x+, what is the difference between `generateText()` and `streamText()` with `maxSteps`?',
		options: [
			{ id: 'opt-a', text: '`streamText` can execute multi-step tool calling agentic loops automatically up to `maxSteps`, streaming intermediate tool calls and final text deltas to the client.', isCorrect: true },
			{ id: 'opt-b', text: '`generateText` only supports image generation.', isCorrect: false },
			{ id: 'opt-c', text: '`maxSteps` is a timeout parameter in seconds.', isCorrect: false },
			{ id: 'opt-d', text: '`streamText` cannot execute tools or function calls.', isCorrect: false }
		],
		explanation: 'In Vercel AI SDK Core, passing `maxSteps: >1` to `streamText` allows the engine to autonomously execute declared tool calls, feed tool outputs back into the model context, and continue generating responses in an autonomous agent loop.',
		domain: 'domain-ai-llm',
		difficulty: 'senior'
	},
	{
		questionId: 'quiz-ai-gemini-1',
		question: 'When configuring Gemini 2.5 Flash / Pro for complex reasoning workflows, how does "thinking budget" configuration impact output?',
		options: [
			{ id: 'opt-a', text: 'It limits the financial credit cost allowed for the API key.', isCorrect: false },
			{ id: 'opt-b', text: 'It controls the maximum number of internal chain-of-thought tokens allocated for deliberate reasoning before returning the final response or tool call.', isCorrect: true },
			{ id: 'opt-c', text: 'It dictates the maximum number of images in the multimodal payload.', isCorrect: false },
			{ id: 'opt-d', text: 'It restricts temperature sampling to 0.0.', isCorrect: false }
		],
		explanation: 'The thinking budget parameter in Gemini 2.5 controls how many internal reasoning tokens the model uses for scratchpad planning and self-correction before outputting the final user-facing text or tool invocation.',
		domain: 'domain-ai-llm',
		difficulty: 'senior'
	}
]

export const AI_CODE_CHALLENGES: CodeChallengeProps[] = [
	{
		challengeId: 'drill-ai-sse-parser',
		title: 'Implement Resilient SSE Stream Line Parser',
		language: 'typescript',
		instructions: 'Implement a function `parseSSELines(rawChunk: string): string[]` that extracts and returns valid data payloads from Server-Sent Event raw strings (e.g. `data: {"content":"hello"}\\n\\n`), ignoring ping events and [DONE] markers.',
		starterCode: `function parseSSELines(rawChunk) {
	// Implement SSE chunk parser
	return []
}`,
		testCases: [
			{ input: '("data: hello\\n\\ndata: world\\n\\n")', expectedOutput: '["hello","world"]', isHidden: false },
			{ input: '(": ping\\n\\ndata: active\\n\\n")', expectedOutput: '["active"]', isHidden: false },
			{ input: '("data: [DONE]\\n\\n")', expectedOutput: '[]', isHidden: true }
		],
		hints: [
			'Split incoming text by newline boundaries',
			'Look for lines starting with "data: "',
			'Skip comments (lines starting with ":") and the "[DONE]" token'
		],
		timeLimitSeconds: 300
	}
]

export class AIAgent extends BaseAgent {
	private readonly codeEvaluator: CodeEvaluatorSkill
	private readonly rubricGrader: RubricGraderSkill

	constructor(context: BaseAgentContext) {
		super(AI_AGENT_DESCRIPTOR, context)
		this.codeEvaluator = new CodeEvaluatorSkill()
		this.rubricGrader = new RubricGraderSkill()
	}

	public getDiagnosticQuizzes(): QuizCardProps[] {
		return [...AI_DIAGNOSTIC_QUIZZES]
	}

	public getCodeChallenges(): CodeChallengeProps[] {
		return [...AI_CODE_CHALLENGES]
	}

	public evaluateQuizAnswer(questionId: string, selectedOptionId: string): {
		isCorrect: boolean
		score: number
		explanation: string
		question?: QuizCardProps
	} {
		const question = AI_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (!question) {
			return {
				isCorrect: false,
				score: 0,
				explanation: `Question ${questionId} not found in AI Specialist bank.`
			}
		}

		const selectedOption = question.options.find((o) => o.id === selectedOptionId)
		const isCorrect = !!selectedOption?.isCorrect
		const score = isCorrect ? 100 : 25

		const skillId = this.mapQuestionToSkillId(questionId)
		const evidence = `AI Quiz [${question.difficulty.toUpperCase()}]: ${isCorrect ? 'Correctly identified' : 'Missed'} concept in '${question.question.slice(0, 50)}...'`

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
		const challenge = AI_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		const testCases = [
			{ id: 'tc-1', input: ['data: hello\n\ndata: world\n\n'], expected: ['hello', 'world'], isHidden: false },
			{ id: 'tc-2', input: [': ping\n\ndata: active\n\n'], expected: ['active'], isHidden: false },
			{ id: 'tc-3', input: ['data: [DONE]\n\n'], expected: [], isHidden: true, isEdgeCase: true }
		]

		const result = this.codeEvaluator.evaluate({
			submissionId: `ai-code-${Date.now()}`,
			problemTitle: challenge?.title ?? 'AI Live Coding Challenge',
			language,
			code,
			testCases,
			expectedTimeComplexity: 'O(N)',
			expectedSpaceComplexity: 'O(N)'
		})

		const skillId = 'skill-openai-apis'
		const evidence = `AI Coding [${challengeId}]: Scored ${result.totalScore}/100 (${result.status.toUpperCase()})`
		this.knowledgeGraph.recordAssessmentResult(skillId, result.totalScore, 100, evidence)

		return result
	}

	public evaluateConceptualAnswer(
		question: string,
		answer: string,
		targetRole: string = 'Senior AI Engineer'
	): RubricGradingResult {
		const result = this.rubricGrader.gradeConceptual(question, answer, targetRole)
		const skillId = 'skill-openai-apis'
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
						domain: 'domain-ai-llm',
						quizzes: this.getDiagnosticQuizzes(),
						challenges: this.getCodeChallenges()
					})
				} else if (action === 'evaluate_quiz') {
					const questionId = payload?.['questionId'] as string
					const selectedOptionId = payload?.['selectedOptionId'] as string
					const evalResult = this.evaluateQuizAnswer(questionId, selectedOptionId)
					await this.reply(envelope, 'TASK_RESPONSE', evalResult)
				} else if (action === 'evaluate_code') {
					const challengeId = (payload?.['challengeId'] as string) || 'drill-ai-sse-parser'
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
				const question = (payload?.['question'] as string) || 'Explain streaming SSE backpressure'
				const answer = (payload?.['answer'] as string) || ''
				const result = this.evaluateConceptualAnswer(question, answer)
				await this.reply(envelope, 'EVALUATION_RESULT', result)
				break
			}

			case 'QUERY': {
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					domain: 'AI & LLM Integration',
					quizzesCount: AI_DIAGNOSTIC_QUIZZES.length,
					challengesCount: AI_CODE_CHALLENGES.length
				})
				break
			}

			default:
				break
		}
	}

	public renderQuizCard(questionId: string, slotId: string = 'quiz-slot'): void {
		const quiz = AI_DIAGNOSTIC_QUIZZES.find((q) => q.questionId === questionId)
		if (quiz) {
			this.emitUIComponent(slotId, createQuizCardComponent(quiz))
		}
	}

	public renderCodeChallenge(challengeId: string, slotId: string = 'challenge-slot'): void {
		const challenge = AI_CODE_CHALLENGES.find((c) => c.challengeId === challengeId)
		if (challenge) {
			this.emitUIComponent(slotId, createCodeChallengeComponent(challenge))
		}
	}

	private mapQuestionToSkillId(questionId: string): string {
		if (questionId.includes('streaming')) return 'skill-openai-apis'
		if (questionId.includes('structured')) return 'skill-openai-apis'
		if (questionId.includes('sdk')) return 'skill-vercel-ai-sdk'
		if (questionId.includes('gemini')) return 'skill-gemini'
		return 'skill-openai-apis'
	}
}
