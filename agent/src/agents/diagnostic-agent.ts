import { BaseAgent, type BaseAgentContext } from './base-agent.js'
import type { A2AMessageEnvelope } from '../protocols/a2a-protocol.js'
import {
	type QuizCardProps,
	type RadarChartProps,
	createRadarChartComponent
} from '../protocols/a2ui-protocol.js'
import type { CandidateSkillProfile, KnowledgeGap } from '../memory/knowledge-graph.js'

export const DIAGNOSTIC_AGENT_DESCRIPTOR = {
	id: 'diagnostic-agent',
	name: 'Diagnostic Assessment Agent',
	role: 'diagnostic' as const,
	capabilities: [
		'diagnostic-assessment',
		'gap-analysis',
		'competence-evaluation',
		'rubric-scoring'
	],
	description: 'Coordinates comprehensive multi-domain diagnostic probing, evaluates overall readiness, identifies knowledge gaps, and renders radar competency charts'
}

export class DiagnosticAgent extends BaseAgent {
	constructor(context: BaseAgentContext) {
		super(DIAGNOSTIC_AGENT_DESCRIPTOR, context)
	}

	public async gatherAllDiagnosticQuizzes(): Promise<Record<string, QuizCardProps[]>> {
		const specialistIds = ['frontend-agent', 'backend-agent', 'ai-agent', 'architecture-agent']
		const quizzesByDomain: Record<string, QuizCardProps[]> = {}

		for (const agentId of specialistIds) {
			try {
				const response = await this.request(
					agentId,
					'TASK_REQUEST',
					{ action: 'get_diagnostic_questions' },
					3000
				)

				const payload = response.payload as { domain: string; quizzes: QuizCardProps[] } | undefined
				if (payload && payload.domain && Array.isArray(payload.quizzes)) {
					quizzesByDomain[payload.domain] = payload.quizzes
				}
			} catch {
				// Fallback if specialist has not finished initialization or timeout
			}
		}

		return quizzesByDomain
	}

	public runGapAnalysis(
		targetRole: string = 'Senior Full Stack Engineer',
		threshold: number = 0.75
	): KnowledgeGap[] {
		return this.knowledgeGraph.identifyKnowledgeGaps(targetRole, threshold)
	}

	public getCandidateProfile(): CandidateSkillProfile {
		return this.knowledgeGraph.getCandidateSkillProfile()
	}

	public generateRadarChartData(title: string = 'Full Stack Technical Competence Matrix'): RadarChartProps {
		const profile = this.knowledgeGraph.getCandidateSkillProfile()

		const domainMap: Record<string, { name: string; benchmark: number }> = {
			'domain-frontend': { name: 'Frontend Architecture', benchmark: 80 },
			'domain-backend': { name: 'Backend & Cloud', benchmark: 80 },
			'domain-ai-llm': { name: 'AI & LLM Integration', benchmark: 70 },
			'domain-system-design': { name: 'System Design & Quality', benchmark: 75 },
			'domain-database': { name: 'Data Engineering & DBs', benchmark: 75 },
			'domain-core-cs': { name: 'Core CS & Algorithms', benchmark: 70 }
		}

		const dimensions = profile.domainSummaries.map((ds) => {
			const info = domainMap[ds.domainId] ?? { name: ds.domainLabel, benchmark: 75 }
			const score = Math.round(ds.averageScore * 100)
			return {
				axis: info.name,
				score: score > 0 ? score : 50,
				benchmark: info.benchmark,
				domain: ds.domainId
			}
		})

		if (dimensions.length === 0) {
			dimensions.push(
				{ axis: 'Frontend Architecture', score: 75, benchmark: 80, domain: 'domain-frontend' },
				{ axis: 'Backend & Cloud', score: 70, benchmark: 80, domain: 'domain-backend' },
				{ axis: 'AI & LLM Integration', score: 65, benchmark: 70, domain: 'domain-ai-llm' },
				{ axis: 'System Design & Architecture', score: 75, benchmark: 75, domain: 'domain-system-design' }
			)
		}

		return {
			title,
			dimensions,
			description: `Overall Candidate Readiness Score: ${profile.overallReadinessScore}/100 based on ${profile.totalSkillsAssessed} evaluated skills.`
		}
	}

	public renderRadarChart(slotId: string = 'radar-slot', title?: string): void {
		const chartProps = this.generateRadarChartData(title)
		this.emitUIComponent(slotId, createRadarChartComponent(chartProps))
	}

	public async handleMessage(envelope: A2AMessageEnvelope): Promise<void> {
		const payload = envelope.payload as Record<string, unknown> | undefined
		const action = payload?.['action'] as string | undefined

		switch (envelope.type) {
			case 'TASK_REQUEST': {
				if (action === 'run_gap_analysis') {
					const targetRole = (payload?.['targetRole'] as string) || 'Senior Full Stack Engineer'
					const threshold = (payload?.['threshold'] as number) || 0.75
					const gaps = this.runGapAnalysis(targetRole, threshold)
					await this.reply(envelope, 'TASK_RESPONSE', { gaps })
				} else if (action === 'get_profile') {
					const profile = this.getCandidateProfile()
					await this.reply(envelope, 'TASK_RESPONSE', { profile })
				} else if (action === 'get_radar_chart') {
					const chartData = this.generateRadarChartData()
					await this.reply(envelope, 'TASK_RESPONSE', { chartData })
				} else if (action === 'gather_quizzes') {
					const quizzes = await this.gatherAllDiagnosticQuizzes()
					await this.reply(envelope, 'TASK_RESPONSE', { quizzes })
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
				const profile = this.getCandidateProfile()
				const gaps = this.runGapAnalysis()
				await this.reply(envelope, 'EVALUATION_RESULT', {
					profile,
					gaps,
					readinessScore: profile.overallReadinessScore
				})
				break
			}

			case 'QUERY': {
				const profile = this.getCandidateProfile()
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					totalSkillsAssessed: profile.totalSkillsAssessed,
					readinessScore: profile.overallReadinessScore
				})
				break
			}

			default:
				break
		}
	}
}
