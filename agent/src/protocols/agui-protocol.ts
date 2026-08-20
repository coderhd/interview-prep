import { z } from 'zod'

export const SubmitCodePayloadSchema = z.object({
	challengeId: z.string().min(1),
	code: z.string(),
	language: z.string().min(1),
	elapsedSeconds: z.number().int().min(0)
})

export type SubmitCodePayload = z.infer<typeof SubmitCodePayloadSchema>

export const SelectChoicePayloadSchema = z.object({
	questionId: z.string().min(1),
	selectedOptionId: z.string().min(1),
	timeTakenSeconds: z.number().min(0)
})

export type SelectChoicePayload = z.infer<typeof SelectChoicePayloadSchema>

export const TargetLevelSchema = z.enum([
	'junior',
	'mid',
	'senior',
	'staff',
	'principal'
])

export type TargetLevel = z.infer<typeof TargetLevelSchema>

export const SubmitProfilePayloadSchema = z.object({
	candidateName: z.string().min(1),
	targetRole: z.string().min(1),
	targetLevel: TargetLevelSchema,
	yearsExperience: z.number().min(0),
	skills: z.array(z.string()).default([]),
	resumeRawText: z.string().optional(),
	githubUrl: z.string().url().optional()
})

export type SubmitProfilePayload = z.infer<typeof SubmitProfilePayloadSchema>

export const DrillTypeSchema = z.enum([
	'quiz',
	'coding',
	'system-design',
	'debugging'
])

export type DrillType = z.infer<typeof DrillTypeSchema>

export const RequestDrillPayloadSchema = z.object({
	domain: z.string().min(1),
	skillId: z.string().min(1),
	difficulty: TargetLevelSchema,
	drillType: DrillTypeSchema
})

export type RequestDrillPayload = z.infer<typeof RequestDrillPayloadSchema>

export const FeedbackActionTypeSchema = z.enum([
	'hint',
	'explanation',
	'retry',
	'next'
])

export type FeedbackActionType = z.infer<typeof FeedbackActionTypeSchema>

export const FeedbackActionPayloadSchema = z.object({
	actionType: FeedbackActionTypeSchema,
	contextId: z.string().min(1),
	notes: z.string().optional()
})

export type FeedbackActionPayload = z.infer<typeof FeedbackActionPayloadSchema>

export type AGUIEventType =
	| 'SubmitCode'
	| 'SelectChoice'
	| 'SubmitProfile'
	| 'RequestDrill'
	| 'FeedbackAction'

export type AGUIPayloadMap = {
	SubmitCode: SubmitCodePayload
	SelectChoice: SelectChoicePayload
	SubmitProfile: SubmitProfilePayload
	RequestDrill: RequestDrillPayload
	FeedbackAction: FeedbackActionPayload
}

export const AGUIEventEnvelopeSchema = z.object({
	id: z.string().min(1),
	type: z.enum([
		'SubmitCode',
		'SelectChoice',
		'SubmitProfile',
		'RequestDrill',
		'FeedbackAction'
	]),
	sessionId: z.string().min(1),
	payload: z.unknown(),
	timestamp: z.number().int().positive()
})

export type AGUIEventEnvelope<T extends AGUIEventType = AGUIEventType> = {
	id: string
	type: T
	sessionId: string
	payload: AGUIPayloadMap[T]
	timestamp: number
}

export interface AGUIEventResult {
	status: string
	message?: string
	data?: unknown
}

export type AGUIEventHandler<T extends AGUIEventType = AGUIEventType> = (
	envelope: AGUIEventEnvelope<T>
) => Promise<AGUIEventResult | void> | AGUIEventResult | void

export type AGUIMiddleware = (
	envelope: AGUIEventEnvelope,
	next: () => Promise<AGUIEventResult>
) => Promise<AGUIEventResult>

export class AGUIEventLoop {
	private handlers: Map<AGUIEventType, Set<AGUIEventHandler<any>>> = new Map()
	private middlewares: AGUIMiddleware[] = []

	public registerHandler<T extends AGUIEventType>(
		type: T,
		handler: AGUIEventHandler<T>
	): () => void {
		let typeHandlers = this.handlers.get(type)
		if (!typeHandlers) {
			typeHandlers = new Set()
			this.handlers.set(type, typeHandlers)
		}
		typeHandlers.add(handler as AGUIEventHandler<any>)

		return () => {
			typeHandlers?.delete(handler as AGUIEventHandler<any>)
		}
	}

	public use(middleware: AGUIMiddleware): void {
		this.middlewares.push(middleware)
	}

	public validatePayload<T extends AGUIEventType>(type: T, payload: unknown): AGUIPayloadMap[T] {
		switch (type) {
			case 'SubmitCode':
				return SubmitCodePayloadSchema.parse(payload) as AGUIPayloadMap[T]
			case 'SelectChoice':
				return SelectChoicePayloadSchema.parse(payload) as AGUIPayloadMap[T]
			case 'SubmitProfile':
				return SubmitProfilePayloadSchema.parse(payload) as AGUIPayloadMap[T]
			case 'RequestDrill':
				return RequestDrillPayloadSchema.parse(payload) as AGUIPayloadMap[T]
			case 'FeedbackAction':
				return FeedbackActionPayloadSchema.parse(payload) as AGUIPayloadMap[T]
			default:
				throw new Error(`Unknown AGUI event type: ${type}`)
		}
	}

	public async dispatch(rawEnvelope: {
		id: string
		type: AGUIEventType
		sessionId: string
		payload: unknown
		timestamp: number
	}): Promise<AGUIEventResult> {
		const validatedEnvelope = AGUIEventEnvelopeSchema.parse(rawEnvelope)
		const type = validatedEnvelope.type as AGUIEventType
		const validatedPayload = this.validatePayload(type, validatedEnvelope.payload)

		const typedEnvelope: AGUIEventEnvelope = {
			id: validatedEnvelope.id,
			type,
			sessionId: validatedEnvelope.sessionId,
			payload: validatedPayload,
			timestamp: validatedEnvelope.timestamp
		}

		const executeHandlers = async (): Promise<AGUIEventResult> => {
			const typeHandlers = this.handlers.get(type)
			if (!typeHandlers || typeHandlers.size === 0) {
				return {
					status: 'unhandled',
					message: `No handler registered for event type: ${type}`
				}
			}

			let lastResult: AGUIEventResult = { status: 'success' }
			for (const handler of typeHandlers) {
				const result = await handler(typedEnvelope)
				if (result) {
					lastResult = result
				}
			}
			return lastResult
		}

		if (this.middlewares.length === 0) {
			return executeHandlers()
		}

		let index = 0
		const next = async (): Promise<AGUIEventResult> => {
			if (index < this.middlewares.length) {
				const currentMiddleware = this.middlewares[index]
				index++
				if (currentMiddleware) {
					return currentMiddleware(typedEnvelope, next)
				}
			}
			return executeHandlers()
		}

		return next()
	}
}
