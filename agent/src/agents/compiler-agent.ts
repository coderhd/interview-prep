import { BaseAgent, type BaseAgentContext } from './base-agent.js'
import type { A2AMessageEnvelope } from '../protocols/a2a-protocol.js'
import {
	createStudyPlanCardComponent,
	type StudyPlanCardProps
} from '../protocols/a2ui-protocol.js'
import {
	VaultGeneratorSkill,
	type StudyVault
} from '../skills/vault-generator.skill.js'

export const COMPILER_AGENT_DESCRIPTOR = {
	id: 'compiler-agent',
	name: 'Compiler & Prep Kit Synthesis Agent',
	role: 'compiler' as const,
	capabilities: [
		'vault-compilation',
		'study-plan-generation',
		'markdown-export',
		'prep-kit-synthesis'
	],
	description: 'Synthesizes evaluated knowledge graph and diagnostic metrics into a production-grade 5-file personalized markdown prep vault and study plan'
}

export class CompilerAgent extends BaseAgent {
	private readonly vaultGenerator: VaultGeneratorSkill

	constructor(context: BaseAgentContext) {
		super(COMPILER_AGENT_DESCRIPTOR, context)
		this.vaultGenerator = new VaultGeneratorSkill()
	}

	public compileVault(
		candidateName: string,
		targetRole: string = 'Senior Full Stack Engineer',
		options?: {
			targetCompany?: string
			daysUntilInterview?: number
			dailyStudyHours?: number
			projects?: string[]
		}
	): StudyVault {
		const targetCompany = options?.targetCompany ?? 'Target Tech Company'
		const daysUntilInterview = options?.daysUntilInterview ?? 14
		const dailyStudyHours = options?.dailyStudyHours ?? 3
		const projects = options?.projects ?? ['American Express (AmEx)', 'Lekhan', 'DIYPC', 'VahanSaathi', 'Convertcart']

		const gaps = this.knowledgeGraph.identifyKnowledgeGaps(targetRole)
		const profile = this.knowledgeGraph.getCandidateSkillProfile()

		const vault = this.vaultGenerator.generateVault({
			candidateName,
			targetRole,
			targetCompany,
			daysUntilInterview,
			dailyStudyHours,
			knowledgeGraph: this.knowledgeGraph,
			candidateProfile: profile,
			knowledgeGaps: gaps,
			projects
		})

		// Emit StudyPlanCard component to A2UI stream
		const studyPlanProps: StudyPlanCardProps = {
			title: `${targetRole} Prep Sprint (${Math.ceil(daysUntilInterview / 7)} Weeks)`,
			targetRole,
			durationWeeks: Math.max(1, Math.ceil(daysUntilInterview / 7)),
			weeklyModules: [
				{
					week: 1,
					title: 'High-Priority Technical Gap Remediation',
					skills: gaps.slice(0, 3).map((g) => g.skillLabel).concat(['React Fiber', 'Node.js Event Loop']),
					milestones: ['Complete Weakness Drill Sheets', 'Pass Core Diagnostic Threshold (>80%)'],
					estimatedHours: dailyStudyHours * 7
				},
				{
					week: 2,
					title: 'High-Scale System Design & Live Mock Drills',
					skills: ['Distributed Systems', 'PostgreSQL MVCC & Locks', 'WebSockets', 'STAR Framework'],
					milestones: ['Rehearse 4 Custom STAR Stories', 'Complete 60-Minute Timed Mock Loop'],
					estimatedHours: dailyStudyHours * 7
				}
			],
			priorityMatrix: gaps.slice(0, 5).map((g) => ({
				skill: g.skillLabel,
				priority: g.priority,
				reason: `Identified gap of ${(g.gap * 100).toFixed(0)}% from target benchmark`
			}))
		}

		this.emitUIComponent('study-plan-slot', createStudyPlanCardComponent(studyPlanProps))
		this.emitUINotification('success', `Personalized Study Vault generated with ${vault.files.length} guides!`)

		return vault
	}

	public async exportVaultToFiles(vault: StudyVault, targetDirectory: string): Promise<string[]> {
		const paths = await this.vaultGenerator.exportVaultToFiles(vault, targetDirectory)
		this.emitUINotification('info', `Exported ${paths.length} markdown vault files to ${targetDirectory}`)
		return paths
	}

	public async handleMessage(envelope: A2AMessageEnvelope): Promise<void> {
		const payload = envelope.payload as Record<string, unknown> | undefined
		const action = payload?.['action'] as string | undefined

		switch (envelope.type) {
			case 'TASK_REQUEST': {
				if (action === 'compile_vault') {
					const candidateName = (payload?.['candidateName'] as string) || 'Candidate'
					const targetRole = (payload?.['targetRole'] as string) || 'Senior Full Stack Engineer'
					const targetCompany = payload?.['targetCompany'] as string | undefined
					const daysUntilInterview = payload?.['daysUntilInterview'] as number | undefined
					const dailyStudyHours = payload?.['dailyStudyHours'] as number | undefined
					const projects = payload?.['projects'] as string[] | undefined

					const vault = this.compileVault(candidateName, targetRole, {
						targetCompany,
						daysUntilInterview,
						dailyStudyHours,
						projects
					})

					await this.reply(envelope, 'TASK_RESPONSE', { vault })
				} else if (action === 'export_vault') {
					const vault = payload?.['vault'] as StudyVault
					const targetDirectory = (payload?.['targetDirectory'] as string) || './output-vault'
					const paths = await this.exportVaultToFiles(vault, targetDirectory)
					await this.reply(envelope, 'TASK_RESPONSE', { paths })
				} else {
					await this.reply(envelope, 'TASK_RESPONSE', {
						status: 'acknowledged',
						agentId: this.descriptor.id,
						capabilities: this.descriptor.capabilities
					})
				}
				break
			}

			case 'QUERY': {
				await this.reply(envelope, 'INFORM', {
					agentId: this.descriptor.id,
					status: 'ready_to_compile'
				})
				break
			}

			default:
				break
		}
	}
}
