import {
	A2AMessageBroker,
	type AgentDescriptor
} from '../protocols/a2a-protocol.js'
import {
	A2UIStream,
	createProgressTimelineComponent,
	type ProgressTimelineProps,
	type RadarChartProps,
	type QuizCardProps
} from '../protocols/a2ui-protocol.js'
import {
	AGUIEventLoop,
	type AGUIEventResult,
	type SubmitProfilePayload
} from '../protocols/agui-protocol.js'

export interface QuizEvaluationResult {
	isCorrect: boolean
	score: number
	explanation: string
	skillId: string
}
import { SessionMemoryStore } from '../memory/memory-store.js'
import {
	KnowledgeGraph,
	type CandidateSkillProfile,
	type KnowledgeGap
} from '../memory/knowledge-graph.js'

// Skills
import {
	ResumeParserSkill,
	type ParsedResume,
	type ParsedResumeInput,
	type KnowledgeGraphPopulationResult
} from '../skills/resume-parser.skill.js'
import {
	GitHubAnalyzerSkill,
	type GitHubAnalysisResult,
	type GitHubProfileDataInput
} from '../skills/github-analyzer.skill.js'
import {
	CodeEvaluatorSkill,
	type CodeEvaluationResult
} from '../skills/code-evaluator.skill.js'
import {
	RubricGraderSkill,
	type RubricGradingResult
} from '../skills/rubric-grader.skill.js'
import {
	VaultGeneratorSkill,
	type StudyVault
} from '../skills/vault-generator.skill.js'

// Sub-Agents
import { FrontendAgent } from '../agents/frontend-agent.js'
import { BackendAgent } from '../agents/backend-agent.js'
import { AIAgent } from '../agents/ai-agent.js'
import { ArchitectureAgent } from '../agents/architecture-agent.js'
import { DiagnosticAgent } from '../agents/diagnostic-agent.js'
import { CompilerAgent } from '../agents/compiler-agent.js'

export const ORCHESTRATOR_DESCRIPTOR: AgentDescriptor = {
	id: 'master-orchestrator',
	name: 'Master Interview Orchestrator',
	role: 'orchestrator',
	capabilities: [
		'workflow-orchestration',
		'profile-ingestion',
		'multi-agent-coordination',
		'diagnostic-synthesis',
		'vault-pipeline'
	],
	description: 'Coordinates end-to-end multi-agent candidate interview preparation lifecycle via A2A, A2UI, and AGUI protocols'
}

export interface OrchestratorConfig {
	broker?: A2AMessageBroker
	memoryStore?: SessionMemoryStore
	knowledgeGraph?: KnowledgeGraph
	uiStream?: A2UIStream
	eventLoop?: AGUIEventLoop
	defaultSessionId?: string
}

export class MasterInterviewOrchestrator {
	public readonly descriptor: AgentDescriptor = ORCHESTRATOR_DESCRIPTOR
	public readonly broker: A2AMessageBroker
	public readonly memoryStore: SessionMemoryStore
	public readonly knowledgeGraph: KnowledgeGraph
	public readonly uiStream: A2UIStream
	public readonly eventLoop: AGUIEventLoop

	// Specialists & Sub-Agents
	public readonly frontendAgent: FrontendAgent
	public readonly backendAgent: BackendAgent
	public readonly aiAgent: AIAgent
	public readonly architectureAgent: ArchitectureAgent
	public readonly diagnosticAgent: DiagnosticAgent
	public readonly compilerAgent: CompilerAgent

	// Modular Skills
	public readonly resumeParser: ResumeParserSkill
	public readonly githubAnalyzer: GitHubAnalyzerSkill
	public readonly codeEvaluator: CodeEvaluatorSkill
	public readonly rubricGrader: RubricGraderSkill
	public readonly vaultGenerator: VaultGeneratorSkill

	// State
	private currentSessionId: string
	private parsedResume: ParsedResume | null = null
	private githubAnalysis: GitHubAnalysisResult | null = null
	private currentStepIndex: number = 0
	private isInitialized: boolean = false

	constructor(config?: OrchestratorConfig) {
		this.broker = config?.broker ?? new A2AMessageBroker()
		this.memoryStore = config?.memoryStore ?? new SessionMemoryStore()
		this.knowledgeGraph = config?.knowledgeGraph ?? new KnowledgeGraph()
		this.uiStream = config?.uiStream ?? new A2UIStream()
		this.eventLoop = config?.eventLoop ?? new AGUIEventLoop()
		this.currentSessionId = config?.defaultSessionId ?? `sess-${Date.now()}`

		const agentContext = {
			broker: this.broker,
			memoryStore: this.memoryStore,
			knowledgeGraph: this.knowledgeGraph,
			uiStream: this.uiStream
		}

		// Instantiate Specialists
		this.frontendAgent = new FrontendAgent(agentContext)
		this.backendAgent = new BackendAgent(agentContext)
		this.aiAgent = new AIAgent(agentContext)
		this.architectureAgent = new ArchitectureAgent(agentContext)
		this.diagnosticAgent = new DiagnosticAgent(agentContext)
		this.compilerAgent = new CompilerAgent(agentContext)

		// Instantiate Skills
		this.resumeParser = new ResumeParserSkill()
		this.githubAnalyzer = new GitHubAnalyzerSkill()
		this.codeEvaluator = new CodeEvaluatorSkill()
		this.rubricGrader = new RubricGraderSkill()
		this.vaultGenerator = new VaultGeneratorSkill()
	}

	public initialize(): void {
		if (this.isInitialized) {
			return
		}

		// Register Orchestrator
		this.broker.registerAgent(this.descriptor)

		// Initialize all Sub-Agents
		this.frontendAgent.initialize()
		this.backendAgent.initialize()
		this.aiAgent.initialize()
		this.architectureAgent.initialize()
		this.diagnosticAgent.initialize()
		this.compilerAgent.initialize()

		// Wire up AGUI Event Loop Handlers
		this.registerAGUIEventHandlers()

		// Emit initial Timeline
		this.emitCurrentTimeline()

		this.isInitialized = true
	}

	public shutdown(): void {
		if (!this.isInitialized) {
			return
		}

		this.frontendAgent.shutdown()
		this.backendAgent.shutdown()
		this.aiAgent.shutdown()
		this.architectureAgent.shutdown()
		this.diagnosticAgent.shutdown()
		this.compilerAgent.shutdown()

		this.broker.unregisterAgent(this.descriptor.id)
		this.isInitialized = false
	}

	public getSessionId(): string {
		return this.currentSessionId
	}

	public setSessionId(sessionId: string): void {
		this.currentSessionId = sessionId
	}

	public getParsedResume(): ParsedResume | null {
		return this.parsedResume
	}

	public getGitHubAnalysis(): GitHubAnalysisResult | null {
		return this.githubAnalysis
	}

	public getTimelineProps(): ProgressTimelineProps {
		return {
			title: 'Multi-Agent Interview Preparation Lifecycle',
			currentStepIndex: this.currentStepIndex,
			steps: [
				{
					id: 'step-profile',
					title: '1. Candidate Profile Ingestion',
					status: this.currentStepIndex > 0 ? 'completed' : this.currentStepIndex === 0 ? 'in_progress' : 'pending',
					description: 'Parse resume skills, metrics, and analyze GitHub footprint.'
				},
				{
					id: 'step-diagnostic',
					title: '2. Multi-Domain Diagnostic Assessment',
					status: this.currentStepIndex > 1 ? 'completed' : this.currentStepIndex === 1 ? 'in_progress' : 'pending',
					description: 'Specialist-led probing across Frontend, Backend, AI, and Architecture.'
				},
				{
					id: 'step-drills',
					title: '3. Targeted Probing & Gap Evaluation',
					status: this.currentStepIndex > 2 ? 'completed' : this.currentStepIndex === 2 ? 'in_progress' : 'pending',
					description: 'Deep-dive live coding drills and STAR framework system design grading.'
				},
				{
					id: 'step-vault',
					title: '4. Personalized Prep Vault Synthesis',
					status: this.currentStepIndex >= 3 ? 'completed' : 'pending',
					description: 'Generate 5-file curated markdown prep kit and day-by-day study roadmap.'
				}
			]
		}
	}

	public emitCurrentTimeline(slotId: string = 'timeline-slot'): void {
		const timeline = this.getTimelineProps()
		this.uiStream.emitComponent(slotId, createProgressTimelineComponent(timeline))
	}

	public async ingestCandidateProfile(
		resumeInput: string | ParsedResumeInput | SubmitProfilePayload | unknown,
		githubData?: GitHubProfileDataInput,
		sessionId: string = this.currentSessionId
	): Promise<{
		profile: ParsedResume
		graphStats: KnowledgeGraphPopulationResult
		githubAnalysis?: GitHubAnalysisResult
	}> {
		this.currentStepIndex = 0
		this.emitCurrentTimeline()

		const candidateNameCandidate = typeof resumeInput === 'object' && resumeInput !== null
			? ((resumeInput as Record<string, unknown>)['candidateName'] as string | undefined) ?? 'Candidate'
			: 'Candidate'

		this.memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: typeof resumeInput === 'string' ? resumeInput : `Submitted profile for ${candidateNameCandidate}`
		})

		// 1. Parse Resume
		const profile = typeof resumeInput === 'string'
			? this.resumeParser.parseText(resumeInput)
			: this.resumeParser.parseStructured(resumeInput)

		this.parsedResume = profile

		// 2. Populate KnowledgeGraph
		const graphStats = this.resumeParser.populateKnowledgeGraph(this.knowledgeGraph, profile)

		// 3. Calibrate with GitHub data if provided
		let githubAnalysisResult: GitHubAnalysisResult | undefined
		if (githubData) {
			githubAnalysisResult = this.githubAnalyzer.analyze(githubData)
			this.githubAnalysis = githubAnalysisResult
			this.githubAnalyzer.calibrateKnowledgeGraph(this.knowledgeGraph, githubAnalysisResult)
		}

		// 4. Update Memory Scratchpad
		this.memoryStore.setScratchpad(sessionId, 'candidateName', profile.candidateName)
		this.memoryStore.setScratchpad(sessionId, 'candidateId', profile.candidateId)
		this.memoryStore.setScratchpad(sessionId, 'parsedResume', profile)
		if (githubAnalysisResult) {
			this.memoryStore.setScratchpad(sessionId, 'githubAnalysis', githubAnalysisResult)
		}

		this.memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: this.descriptor.name,
			content: `Successfully ingested profile for ${profile.candidateName}. Populated ${graphStats.nodesAdded} knowledge graph nodes and ${graphStats.edgesAdded} relationships across 6 domains.`
		})

		// 5. Emit UI Updates
		this.diagnosticAgent.renderRadarChart('radar-slot', `${profile.candidateName} - Competency Baseline`)
		this.uiStream.emitNotification('success', `Candidate profile for ${profile.candidateName} ingested successfully!`)

		this.currentStepIndex = 1
		this.emitCurrentTimeline()

		return {
			profile,
			graphStats,
			githubAnalysis: githubAnalysisResult
		}
	}

	public async getDiagnosticQuizzes(): Promise<Record<string, QuizCardProps[]>> {
		const frontendQuizzes = this.frontendAgent.getDiagnosticQuizzes()
		const backendQuizzes = this.backendAgent.getDiagnosticQuizzes()
		const aiQuizzes = this.aiAgent.getDiagnosticQuizzes()
		const architectureQuizzes = this.architectureAgent.getDiagnosticQuizzes()

		return {
			'domain-frontend': frontendQuizzes,
			'domain-backend': backendQuizzes,
			'domain-ai-llm': aiQuizzes,
			'domain-system-design': architectureQuizzes
		}
	}

	public async submitQuizAnswer(
		questionId: string,
		selectedOptionId: string,
		sessionId: string = this.currentSessionId
	): Promise<AGUIEventResult> {
		let domainAgent: FrontendAgent | BackendAgent | AIAgent | ArchitectureAgent = this.frontendAgent
		if (questionId.startsWith('quiz-fe-')) {
			domainAgent = this.frontendAgent
		} else if (questionId.startsWith('quiz-be-')) {
			domainAgent = this.backendAgent
		} else if (questionId.startsWith('quiz-ai-')) {
			domainAgent = this.aiAgent
		} else if (questionId.startsWith('quiz-arch-')) {
			domainAgent = this.architectureAgent
		}

		const evalResult = domainAgent.evaluateQuizAnswer(questionId, selectedOptionId)

		this.memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: `Answered quiz question ${questionId}: selected option ${selectedOptionId}`
		})

		this.memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: domainAgent.descriptor.name,
			content: `Evaluation: ${evalResult.isCorrect ? 'CORRECT' : 'INCORRECT'} (Score: ${evalResult.score}/100). ${evalResult.explanation}`
		})

		// Update UI Stream Radar
		this.diagnosticAgent.renderRadarChart('radar-slot')
		this.uiStream.emitDelta('agent-feedback', `[${evalResult.isCorrect ? '✅ PASS' : '❌ REVIEW'}] ${evalResult.explanation}\n`)

		return {
			status: 'evaluated',
			message: evalResult.isCorrect ? 'Correct answer' : 'Incorrect answer',
			data: evalResult
		}
	}

	public async submitCodeChallenge(
		challengeId: string,
		code: string,
		language: 'typescript' | 'javascript' = 'typescript',
		sessionId: string = this.currentSessionId
	): Promise<CodeEvaluationResult> {
		let evalResult: CodeEvaluationResult

		if (challengeId.startsWith('drill-be-')) {
			evalResult = this.backendAgent.evaluateCodeSubmission(challengeId, code, language)
		} else if (challengeId.startsWith('drill-ai-')) {
			evalResult = this.aiAgent.evaluateCodeSubmission(challengeId, code, language)
		} else {
			evalResult = this.frontendAgent.evaluateCodeSubmission(challengeId, code, language)
		}

		this.memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: `Submitted code for challenge ${challengeId} (${language}):\n\`\`\`${language}\n${code}\n\`\`\``
		})

		this.memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: 'Evaluator',
			content: evalResult.executionSummary
		})

		this.diagnosticAgent.renderRadarChart('radar-slot')
		this.uiStream.emitDelta('code-feedback', `${evalResult.executionSummary}\n`)

		return evalResult
	}

	public async submitSystemDesignAnswer(
		question: string,
		candidateAnswer: string,
		sessionId: string = this.currentSessionId
	): Promise<RubricGradingResult> {
		const evalResult = this.architectureAgent.evaluateSystemDesign(question, candidateAnswer)

		this.memoryStore.addTurn({
			sessionId,
			role: 'user',
			speaker: 'candidate',
			content: `Submitted system design answer for: "${question}"\n\n${candidateAnswer}`
		})

		this.memoryStore.addTurn({
			sessionId,
			role: 'agent',
			speaker: this.architectureAgent.descriptor.name,
			content: evalResult.summaryFeedback
		})

		this.diagnosticAgent.renderRadarChart('radar-slot')
		return evalResult
	}

	public evaluateKnowledgeGaps(
		targetRole: string = 'Senior Full Stack Engineer',
		threshold: number = 0.75
	): KnowledgeGap[] {
		this.currentStepIndex = 2
		this.emitCurrentTimeline()
		return this.diagnosticAgent.runGapAnalysis(targetRole, threshold)
	}

	public getCandidateProfile(): CandidateSkillProfile {
		return this.diagnosticAgent.getCandidateProfile()
	}

	public async generatePersonalizedPrepVault(options?: {
		targetDirectory?: string
		daysUntilInterview?: number
		dailyStudyHours?: number
		targetCompany?: string
		projects?: string[]
		sessionId?: string
	}): Promise<{
		vault: StudyVault
		exportedPaths: string[]
	}> {
		this.currentStepIndex = 3
		this.emitCurrentTimeline()

		const candidateName = this.parsedResume?.candidateName ?? 'Senior Candidate'
		const targetRole = this.memoryStore.getScratchpad<string>(options?.sessionId ?? this.currentSessionId, 'targetRole') ?? 'Senior Full Stack Engineer'
		const targetCompany = options?.targetCompany ?? 'Target Tech Company'
		const daysUntilInterview = options?.daysUntilInterview ?? 14
		const dailyStudyHours = options?.dailyStudyHours ?? 3
		const projects = options?.projects ?? ['American Express (AmEx)', 'Lekhan', 'DIYPC', 'VahanSaathi', 'Convertcart']

		const vault = this.compilerAgent.compileVault(candidateName, targetRole, {
			targetCompany,
			daysUntilInterview,
			dailyStudyHours,
			projects
		})

		let exportedPaths: string[] = []
		if (options?.targetDirectory) {
			exportedPaths = await this.compilerAgent.exportVaultToFiles(vault, options.targetDirectory)
		}

		this.memoryStore.addTurn({
			sessionId: options?.sessionId ?? this.currentSessionId,
			role: 'agent',
			speaker: this.compilerAgent.descriptor.name,
			content: `Compiled 5-file personalized study vault (${vault.vaultId}) with readiness score ${vault.overallReadinessScore}/100.`
		})

		this.currentStepIndex = 3
		this.emitCurrentTimeline()

		return {
			vault,
			exportedPaths
		}
	}

	public getRadarChartData(): RadarChartProps {
		return this.diagnosticAgent.generateRadarChartData()
	}

	public getSessionSummary(sessionId: string = this.currentSessionId): string {
		return this.memoryStore.getSummary(sessionId)
	}

	private registerAGUIEventHandlers(): void {
		this.eventLoop.registerHandler('SubmitProfile', async (envelope) => {
			const res = await this.ingestCandidateProfile(envelope.payload, undefined, envelope.sessionId)
			return {
				status: 'profile_ingested',
				message: `Ingested profile for ${res.profile.candidateName}`,
				data: { candidateId: res.profile.candidateId }
			}
		})

		this.eventLoop.registerHandler('SelectChoice', async (envelope) => {
			return this.submitQuizAnswer(envelope.payload.questionId, envelope.payload.selectedOptionId, envelope.sessionId)
		})

		this.eventLoop.registerHandler('SubmitCode', async (envelope) => {
			const res = await this.submitCodeChallenge(
				envelope.payload.challengeId,
				envelope.payload.code,
				(envelope.payload.language === 'javascript' ? 'javascript' : 'typescript'),
				envelope.sessionId
			)
			return {
				status: 'code_evaluated',
				message: `Code evaluated with score ${res.totalScore}/100`,
				data: res
			}
		})

		this.eventLoop.registerHandler('RequestDrill', async (envelope) => {
			return {
				status: 'drill_provided',
				message: `Drill requested for ${envelope.payload.domain} / ${envelope.payload.skillId}`,
				data: { domain: envelope.payload.domain, skillId: envelope.payload.skillId }
			}
		})

		this.eventLoop.registerHandler('FeedbackAction', async (envelope) => {
			return {
				status: 'feedback_received',
				message: `Action ${envelope.payload.actionType} applied`,
				data: envelope.payload
			}
		})
	}
}
