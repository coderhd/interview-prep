import { z } from 'zod'

export const RadarDimensionSchema = z.object({
	axis: z.string().min(1),
	score: z.number().min(0).max(100),
	benchmark: z.number().min(0).max(100),
	domain: z.string().optional()
})

export const RadarChartSchema = z.object({
	title: z.string().min(1),
	dimensions: z.array(RadarDimensionSchema).min(1),
	description: z.string().optional()
})

export type RadarChartProps = z.infer<typeof RadarChartSchema>

export const TestCaseSchema = z.object({
	input: z.string(),
	expectedOutput: z.string(),
	isHidden: z.boolean().default(false)
})

export const CodeChallengeSchema = z.object({
	challengeId: z.string().min(1),
	title: z.string().min(1),
	language: z.string().min(1),
	instructions: z.string().min(1),
	starterCode: z.string(),
	testCases: z.array(TestCaseSchema),
	hints: z.array(z.string()).default([]),
	timeLimitSeconds: z.number().int().positive().default(600)
})

export type CodeChallengeProps = z.infer<typeof CodeChallengeSchema>

export const QuizOptionSchema = z.object({
	id: z.string().min(1),
	text: z.string().min(1),
	isCorrect: z.boolean().optional()
})

export const DifficultyLevelSchema = z.enum([
	'junior',
	'mid',
	'senior',
	'staff',
	'principal'
])

export type DifficultyLevel = z.infer<typeof DifficultyLevelSchema>

export const QuizCardSchema = z.object({
	questionId: z.string().min(1),
	question: z.string().min(1),
	options: z.array(QuizOptionSchema).min(2),
	explanation: z.string().min(1),
	domain: z.string().min(1),
	difficulty: DifficultyLevelSchema
})

export type QuizCardProps = z.infer<typeof QuizCardSchema>

export const TimelineStepStatusSchema = z.enum([
	'pending',
	'in_progress',
	'completed',
	'failed'
])

export const TimelineStepSchema = z.object({
	id: z.string().min(1),
	title: z.string().min(1),
	status: TimelineStepStatusSchema,
	description: z.string().optional(),
	timestamp: z.string().optional()
})

export const ProgressTimelineSchema = z.object({
	title: z.string().min(1),
	currentStepIndex: z.number().int().min(0),
	steps: z.array(TimelineStepSchema).min(1)
})

export type ProgressTimelineProps = z.infer<typeof ProgressTimelineSchema>

export const WeeklyModuleSchema = z.object({
	week: z.number().int().positive(),
	title: z.string().min(1),
	skills: z.array(z.string()).min(1),
	milestones: z.array(z.string()).min(1),
	estimatedHours: z.number().positive()
})

export const PriorityItemSchema = z.object({
	skill: z.string().min(1),
	priority: z.enum(['high', 'medium', 'low']),
	reason: z.string().min(1)
})

export const StudyPlanCardSchema = z.object({
	title: z.string().min(1),
	targetRole: z.string().min(1),
	durationWeeks: z.number().int().positive(),
	weeklyModules: z.array(WeeklyModuleSchema).min(1),
	priorityMatrix: z.array(PriorityItemSchema)
})

export type StudyPlanCardProps = z.infer<typeof StudyPlanCardSchema>

export type A2UIComponentName =
	| 'RadarChart'
	| 'CodeChallenge'
	| 'QuizCard'
	| 'ProgressTimeline'
	| 'StudyPlanCard'

export interface A2UIDeclarativeComponent<TName extends A2UIComponentName = A2UIComponentName, TProps = unknown> {
	component: TName
	props: TProps
}

export function createRadarChartComponent(props: RadarChartProps): A2UIDeclarativeComponent<'RadarChart', RadarChartProps> {
	const validated = RadarChartSchema.parse(props)
	return {
		component: 'RadarChart',
		props: validated
	}
}

export function createCodeChallengeComponent(props: CodeChallengeProps): A2UIDeclarativeComponent<'CodeChallenge', CodeChallengeProps> {
	const validated = CodeChallengeSchema.parse(props)
	return {
		component: 'CodeChallenge',
		props: validated
	}
}

export function createQuizCardComponent(props: QuizCardProps): A2UIDeclarativeComponent<'QuizCard', QuizCardProps> {
	const validated = QuizCardSchema.parse(props)
	return {
		component: 'QuizCard',
		props: validated
	}
}

export function createProgressTimelineComponent(props: ProgressTimelineProps): A2UIDeclarativeComponent<'ProgressTimeline', ProgressTimelineProps> {
	const validated = ProgressTimelineSchema.parse(props)
	return {
		component: 'ProgressTimeline',
		props: validated
	}
}

export function createStudyPlanCardComponent(props: StudyPlanCardProps): A2UIDeclarativeComponent<'StudyPlanCard', StudyPlanCardProps> {
	const validated = StudyPlanCardSchema.parse(props)
	return {
		component: 'StudyPlanCard',
		props: validated
	}
}

export type A2UIEventType =
	| 'UI_RENDER_COMPONENT'
	| 'UI_STREAM_DELTA'
	| 'UI_UPDATE_STATE'
	| 'UI_SHOW_NOTIFICATION'
	| 'UI_CLEAR_VIEW'

export interface A2UIRenderComponentEvent {
	type: 'UI_RENDER_COMPONENT'
	slotId: string
	component: A2UIDeclarativeComponent
	timestamp: number
}

export interface A2UIStreamDeltaEvent {
	type: 'UI_STREAM_DELTA'
	slotId: string
	delta: string
	timestamp: number
}

export interface A2UIUpdateStateEvent {
	type: 'UI_UPDATE_STATE'
	key: string
	state: unknown
	timestamp: number
}

export interface A2UIShowNotificationEvent {
	type: 'UI_SHOW_NOTIFICATION'
	level: 'info' | 'success' | 'warning' | 'error'
	message: string
	durationMs?: number
	timestamp: number
}

export interface A2UIClearViewEvent {
	type: 'UI_CLEAR_VIEW'
	slotId?: string
	timestamp: number
}

export type A2UIEvent =
	| A2UIRenderComponentEvent
	| A2UIStreamDeltaEvent
	| A2UIUpdateStateEvent
	| A2UIShowNotificationEvent
	| A2UIClearViewEvent

export type A2UIEventListener = (event: A2UIEvent) => void

export class A2UIStream {
	private listeners: Set<A2UIEventListener> = new Set()
	private eventHistory: A2UIEvent[] = []

	public onEvent(listener: A2UIEventListener): () => void {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	public emit(event: A2UIEvent): void {
		this.eventHistory.push(event)
		for (const listener of this.listeners) {
			try {
				listener(event)
			} catch (err) {
				console.error('Error in A2UIStream listener:', err)
			}
		}
	}

	public emitComponent(slotId: string, component: A2UIDeclarativeComponent): void {
		this.emit({
			type: 'UI_RENDER_COMPONENT',
			slotId,
			component,
			timestamp: Date.now()
		})
	}

	public emitDelta(slotId: string, delta: string): void {
		this.emit({
			type: 'UI_STREAM_DELTA',
			slotId,
			delta,
			timestamp: Date.now()
		})
	}

	public emitStateUpdate(key: string, state: unknown): void {
		this.emit({
			type: 'UI_UPDATE_STATE',
			key,
			state,
			timestamp: Date.now()
		})
	}

	public emitNotification(
		level: 'info' | 'success' | 'warning' | 'error',
		message: string,
		durationMs?: number
	): void {
		this.emit({
			type: 'UI_SHOW_NOTIFICATION',
			level,
			message,
			durationMs,
			timestamp: Date.now()
		})
	}

	public emitClearView(slotId?: string): void {
		this.emit({
			type: 'UI_CLEAR_VIEW',
			slotId,
			timestamp: Date.now()
		})
	}

	public getHistory(): readonly A2UIEvent[] {
		return [...this.eventHistory]
	}

	public clearHistory(): void {
		this.eventHistory = []
	}

	public toSSEFormat(event: A2UIEvent): string {
		return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
	}

	public toJSONLFormat(event: A2UIEvent): string {
		return JSON.stringify(event) + '\n'
	}
}
