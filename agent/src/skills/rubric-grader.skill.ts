import { z } from 'zod'
import {
	KnowledgeGraph,
	type KnowledgeGraphNode
} from '../memory/knowledge-graph.js'

export const InterviewCategorySchema = z.enum([
	'system-design',
	'behavioral',
	'coding-concepts',
	'domain-knowledge',
	'architecture'
])

export type InterviewCategory = z.infer<typeof InterviewCategorySchema>

export const RubricCriterionSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	description: z.string().min(1),
	weight: z.number().positive(),
	maxScore: z.number().positive().optional().default(20),
	scoringGuide: z.record(z.string(), z.string()).optional(),
	requiredKeywords: z.array(z.string()).optional().default([]),
	negativeKeywords: z.array(z.string()).optional().default([])
})

export type RubricCriterion = z.infer<typeof RubricCriterionSchema>
export type RubricCriterionInput = z.input<typeof RubricCriterionSchema>

export const RubricDefinitionSchema = z.object({
	id: z.string().min(1),
	title: z.string().min(1),
	category: InterviewCategorySchema,
	criteria: z.array(RubricCriterionSchema).min(1),
	passingScorePercentage: z.number().min(0).max(100).optional().default(70)
})

export type RubricDefinition = z.infer<typeof RubricDefinitionSchema>
export type RubricDefinitionInput = z.input<typeof RubricDefinitionSchema>

export const CriterionScoreSchema = z.object({
	criterionId: z.string(),
	criterionName: z.string(),
	score: z.number().min(0),
	maxScore: z.number().positive(),
	weight: z.number().positive(),
	strengths: z.array(z.string()),
	missingPoints: z.array(z.string()),
	feedback: z.string()
})

export type CriterionScore = z.infer<typeof CriterionScoreSchema>

export const GradingSubmissionSchema = z.object({
	submissionId: z.string().optional(),
	category: InterviewCategorySchema,
	question: z.string().min(1),
	candidateAnswer: z.string().min(1),
	targetRole: z.string().optional(),
	context: z.record(z.string(), z.unknown()).optional(),
	customRubric: RubricDefinitionSchema.optional()
})

export type GradingSubmission = z.infer<typeof GradingSubmissionSchema>
export type GradingSubmissionInput = z.input<typeof GradingSubmissionSchema>

export const RubricGradingResultSchema = z.object({
	submissionId: z.string(),
	rubricId: z.string(),
	category: z.string(),
	totalScore: z.number().min(0).max(100),
	passed: z.boolean(),
	criterionScores: z.array(CriterionScoreSchema),
	overallStrengths: z.array(z.string()),
	areasForImprovement: z.array(z.string()),
	summaryFeedback: z.string(),
	assessedAt: z.string()
})

export type RubricGradingResult = z.infer<typeof RubricGradingResultSchema>

export const SYSTEM_DESIGN_RUBRIC: RubricDefinition = {
	id: 'rubric-system-design',
	title: 'System Design & Distributed Systems Rubric',
	category: 'system-design',
	passingScorePercentage: 70,
	criteria: [
		{
			id: 'sd-reqs',
			name: 'Requirements & Scale Clarification',
			description: 'Functional vs non-functional requirements, throughput, latency SLAs, storage estimates.',
			weight: 0.2,
			maxScore: 20,
			requiredKeywords: ['latency', 'throughput', 'req/s', 'availability', 'scale', 'sla', 'storage', 'users'],
			negativeKeywords: []
		},
		{
			id: 'sd-arch',
			name: 'High-Level Architecture & Components',
			description: 'Clear separation of concerns, API gateway, microservices, load balancers, caching.',
			weight: 0.25,
			maxScore: 20,
			requiredKeywords: ['gateway', 'cache', 'redis', 'load balancer', 'cluster', 'proxy', 'service'],
			negativeKeywords: []
		},
		{
			id: 'sd-data',
			name: 'Data Modeling & Storage Strategy',
			description: 'Relational vs NoSQL, sharding keys, replication, indexing, event streaming.',
			weight: 0.2,
			maxScore: 20,
			requiredKeywords: ['sharding', 'replica', 'postgres', 'db', 'partition', 'schema', 'atomic', 'lua'],
			negativeKeywords: []
		},
		{
			id: 'sd-resilience',
			name: 'Scalability, Fault Tolerance & Bottlenecks',
			description: 'Handling node failure, fallback modes, rate limiting, circuit breakers, backpressure.',
			weight: 0.2,
			maxScore: 20,
			requiredKeywords: ['fallback', 'fail', 'resilience', 'queue', 'kafka', 'pubsub', 'rate limit', 'breaker'],
			negativeKeywords: []
		},
		{
			id: 'sd-tradeoffs',
			name: 'Trade-offs & Technical Justifications',
			description: 'Justifying architectural choices, CAP theorem trade-offs, consistency vs availability.',
			weight: 0.15,
			maxScore: 20,
			requiredKeywords: ['trade-off', 'tradeoff', 'consistency', 'availability', 'memory', 'overhead'],
			negativeKeywords: []
		}
	]
}

export const BEHAVIORAL_STAR_RUBRIC: RubricDefinition = {
	id: 'rubric-behavioral-star',
	title: 'Behavioral STAR Framework Rubric',
	category: 'behavioral',
	passingScorePercentage: 70,
	criteria: [
		{
			id: 'star-situation-task',
			name: 'Situation & Task Clarity',
			description: 'Clear business context, stakes, urgency, and candidate ownership of the task.',
			weight: 0.25,
			maxScore: 25,
			requiredKeywords: ['situation', 'task', 'responsible', 'challenge', 'outage', 'lead', 'context'],
			negativeKeywords: []
		},
		{
			id: 'star-actions',
			name: 'Technical & Leadership Actions',
			description: 'Specific technical steps taken, decisions made, obstacles navigated by the candidate.',
			weight: 0.35,
			maxScore: 35,
			requiredKeywords: ['action', 'implemented', 'isolated', 'patched', 'mitigated', 'enabled', 'resolved'],
			negativeKeywords: []
		},
		{
			id: 'star-results',
			name: 'Measurable Results & Impact',
			description: 'Concrete quantitative outcomes, percentages, time saved, latency reduction, zero data loss.',
			weight: 0.25,
			maxScore: 25,
			requiredKeywords: ['result', '%', 'latency', 'ms', 'minutes', 'hours', 'restored', 'improved'],
			negativeKeywords: []
		},
		{
			id: 'star-reflection',
			name: 'Reflection & Continuous Improvement',
			description: 'Post-mortem learnings, proactive preventative measures, systemic architectural upgrades.',
			weight: 0.15,
			maxScore: 15,
			requiredKeywords: ['post-mortem', 'learned', 'prevent', 'retrospective', 'safeguard', 'breaker'],
			negativeKeywords: []
		}
	]
}

export const TECHNICAL_DEPTH_RUBRIC: RubricDefinition = {
	id: 'rubric-technical-depth',
	title: 'Technical Depth & Conceptual Accuracy Rubric',
	category: 'domain-knowledge',
	passingScorePercentage: 70,
	criteria: [
		{
			id: 'tech-accuracy',
			name: 'Conceptual Accuracy & Mental Model',
			description: 'Correctness of underlying runtime mechanisms, execution internals, memory models.',
			weight: 0.4,
			maxScore: 40,
			requiredKeywords: ['fiber', 'render', 'commit', 'lane', 'scheduler', 'event loop', 'microtask', 'mvcc'],
			negativeKeywords: []
		},
		{
			id: 'tech-nuance',
			name: 'Nuance & Production Trade-offs',
			description: 'Understanding edge cases, concurrency, memory overhead, optimization limits.',
			weight: 0.35,
			maxScore: 35,
			requiredKeywords: ['synchronous', 'interruptible', 'priority', 'overhead', 'trade-off', 'performance'],
			negativeKeywords: []
		},
		{
			id: 'tech-communication',
			name: 'Clarity & Precision of Terminology',
			description: 'Concise, authoritative explanation without vague hand-waving.',
			weight: 0.25,
			maxScore: 25,
			requiredKeywords: ['work units', 'tree', 'state', 'mutation', 'linked list'],
			negativeKeywords: []
		}
	]
}

export class RubricGraderSkill {
	private rubrics: Map<string, RubricDefinition> = new Map()

	constructor() {
		this.rubrics.set('system-design', SYSTEM_DESIGN_RUBRIC)
		this.rubrics.set('behavioral', BEHAVIORAL_STAR_RUBRIC)
		this.rubrics.set('domain-knowledge', TECHNICAL_DEPTH_RUBRIC)
		this.rubrics.set('coding-concepts', TECHNICAL_DEPTH_RUBRIC)
		this.rubrics.set('architecture', SYSTEM_DESIGN_RUBRIC)
	}

	public getRubric(category: string): RubricDefinition {
		const rubric = this.rubrics.get(category)
		return rubric ?? SYSTEM_DESIGN_RUBRIC
	}

	public grade(submissionInput: GradingSubmissionInput): RubricGradingResult {
		const submission = GradingSubmissionSchema.parse(submissionInput)
		const rubric = submission.customRubric ? RubricDefinitionSchema.parse(submission.customRubric) : this.getRubric(submission.category)
		const submissionId = submission.submissionId ?? `eval-${Date.now()}`

		const lowerAnswer = submission.candidateAnswer.toLowerCase()
		const words = lowerAnswer.split(/\s+/).filter(Boolean)

		const criterionScores: CriterionScore[] = []
		let weightedTotal = 0
		let totalWeight = 0

		const overallStrengths: string[] = []
		const areasForImprovement: string[] = []

		for (const criterion of rubric.criteria) {
			let matchedKeywords = 0
			const strengths: string[] = []
			const missingPoints: string[] = []

			if (criterion.requiredKeywords.length > 0) {
				for (const kw of criterion.requiredKeywords) {
					if (lowerAnswer.includes(kw.toLowerCase())) {
						matchedKeywords++
					}
				}
			}

			const targetKeywordCount = Math.max(1, Math.min(3, Math.ceil(criterion.requiredKeywords.length * 0.5)))
			const keywordCoverage = criterion.requiredKeywords.length > 0
				? Math.min(1.0, matchedKeywords / targetKeywordCount)
				: 0.85

			// Length, depth, and structure heuristics
			const depthBonus = Math.min(1.0, words.length / 40)
			const hasStructure = /[-*•]|\d+\.|\b(?:situation|task|action|result|requirements|architecture|trade-offs)\b/i.test(submission.candidateAnswer)
			const structureBonus = hasStructure ? 0.1 : 0.0

			const normalizedScoreRatio = Math.min(1.0, (keywordCoverage * 0.6) + (depthBonus * 0.3) + structureBonus)
			const score = Number((normalizedScoreRatio * criterion.maxScore).toFixed(1))

			const percentage = (score / criterion.maxScore) * 100

			if (percentage >= 75) {
				strengths.push(`Demonstrated strong grasp of ${criterion.name.toLowerCase()} with clear technical points.`)
			} else {
				missingPoints.push(`Could elaborate further on ${criterion.name.toLowerCase()} with more quantitative metrics and architectural depth.`)
			}

			criterionScores.push({
				criterionId: criterion.id,
				criterionName: criterion.name,
				score,
				maxScore: criterion.maxScore,
				weight: criterion.weight,
				strengths,
				missingPoints,
				feedback: percentage >= 75
					? `Strong coverage for ${criterion.name}.`
					: `Room for improvement in ${criterion.name}. Consider addressing edge cases and specific system constraints.`
			})

			weightedTotal += (score / criterion.maxScore) * criterion.weight * 100
			totalWeight += criterion.weight
		}

		const totalScore = Math.min(100, Math.round(weightedTotal / (totalWeight > 0 ? totalWeight : 1)))
		const passed = totalScore >= rubric.passingScorePercentage

		for (const cs of criterionScores) {
			if (cs.score / cs.maxScore >= 0.75) {
				overallStrengths.push(`${cs.criterionName}: Demonstrated strong competence.`)
			} else {
				areasForImprovement.push(`${cs.criterionName}: Deepen specificity and quantitative justifications.`)
			}
		}

		const summaryFeedback = passed
			? `Assessment PASSED with a score of ${totalScore}/100. Strong structured response addressing core architectural and technical requirements.`
			: `Assessment FAILED with a score of ${totalScore}/100. Meets some basic criteria, but missing crucial depth in key evaluation areas.`

		return RubricGradingResultSchema.parse({
			submissionId,
			rubricId: rubric.id,
			category: submission.category,
			totalScore,
			passed,
			criterionScores,
			overallStrengths,
			areasForImprovement,
			summaryFeedback,
			assessedAt: new Date().toISOString()
		})
	}

	public gradeSystemDesign(question: string, candidateAnswer: string, targetRole?: string): RubricGradingResult {
		return this.grade({
			category: 'system-design',
			question,
			candidateAnswer,
			targetRole
		})
	}

	public gradeBehavioral(question: string, candidateAnswer: string, targetRole?: string): RubricGradingResult {
		return this.grade({
			category: 'behavioral',
			question,
			candidateAnswer,
			targetRole
		})
	}

	public gradeConceptual(question: string, candidateAnswer: string, targetRole?: string): RubricGradingResult {
		return this.grade({
			category: 'domain-knowledge',
			question,
			candidateAnswer,
			targetRole
		})
	}

	public recordResultInGraph(
		graph: KnowledgeGraph,
		skillId: string,
		result: RubricGradingResult
	): KnowledgeGraphNode {
		const evidence = `Rubric Grading [${result.category}]: Scored ${result.totalScore}/100 (${result.passed ? 'PASSED' : 'FAILED'})`
		return graph.recordAssessmentResult(skillId, result.totalScore, 100, evidence)
	}
}

