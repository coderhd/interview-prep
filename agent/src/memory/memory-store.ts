import { z } from 'zod'

export const TurnRoleSchema = z.enum([
	'user',
	'agent',
	'system',
	'tool'
])

export type TurnRole = z.infer<typeof TurnRoleSchema>

export const SessionTurnSchema = z.object({
	id: z.string().min(1),
	sessionId: z.string().min(1),
	role: TurnRoleSchema,
	speaker: z.string().min(1),
	content: z.string(),
	metadata: z.record(z.string(), z.unknown()).default({}),
	timestamp: z.number().int().positive()
})

export type SessionTurn = z.infer<typeof SessionTurnSchema>

export interface SessionData {
	sessionId: string
	turns: SessionTurn[]
	scratchpad: Record<string, unknown>
	createdAt: number
	updatedAt: number
}

export class SessionMemoryStore {
	private sessions: Map<string, SessionData> = new Map()

	private getOrCreateSession(sessionId: string): SessionData {
		let session = this.sessions.get(sessionId)
		if (!session) {
			session = {
				sessionId,
				turns: [],
				scratchpad: {},
				createdAt: Date.now(),
				updatedAt: Date.now()
			}
			this.sessions.set(sessionId, session)
		}
		return session
	}

	public addTurn(turnInput: {
		sessionId: string
		role: TurnRole
		speaker: string
		content: string
		metadata?: Record<string, unknown>
		id?: string
		timestamp?: number
	}): SessionTurn {
		const session = this.getOrCreateSession(turnInput.sessionId)

		const turn: SessionTurn = SessionTurnSchema.parse({
			id: turnInput.id ?? `turn-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
			sessionId: turnInput.sessionId,
			role: turnInput.role,
			speaker: turnInput.speaker,
			content: turnInput.content,
			metadata: turnInput.metadata ?? {},
			timestamp: turnInput.timestamp ?? Date.now()
		})

		session.turns.push(turn)
		session.updatedAt = Date.now()
		return turn
	}

	public getTurns(sessionId: string, limit?: number): SessionTurn[] {
		const session = this.sessions.get(sessionId)
		if (!session) {
			return []
		}
		if (limit !== undefined && limit > 0) {
			return session.turns.slice(-limit)
		}
		return [...session.turns]
	}

	public getRecentContext(sessionId: string, maxTurns: number = 10): SessionTurn[] {
		return this.getTurns(sessionId, maxTurns)
	}

	public getSummary(sessionId: string): string {
		const turns = this.getTurns(sessionId)
		if (turns.length === 0) {
			return 'No conversation history.'
		}

		return turns
			.map((turn) => `[${new Date(turn.timestamp).toISOString()}] ${turn.speaker}: ${turn.content}`)
			.join('\n')
	}

	public clearSession(sessionId: string): void {
		this.sessions.delete(sessionId)
	}

	public setScratchpad(sessionId: string, key: string, value: unknown): void {
		const session = this.getOrCreateSession(sessionId)
		session.scratchpad[key] = value
		session.updatedAt = Date.now()
	}

	public getScratchpad<T>(sessionId: string, key: string): T | undefined {
		const session = this.sessions.get(sessionId)
		if (!session) {
			return undefined
		}
		return session.scratchpad[key] as T | undefined
	}

	public getAllScratchpad(sessionId: string): Record<string, unknown> {
		const session = this.sessions.get(sessionId)
		if (!session) {
			return {}
		}
		return { ...session.scratchpad }
	}

	public exportSession(sessionId: string): string {
		const session = this.sessions.get(sessionId)
		if (!session) {
			throw new Error(`Session ${sessionId} not found for export`)
		}
		return JSON.stringify(session, null, 2)
	}

	public importSession(serializedJson: string): SessionData {
		const parsed = JSON.parse(serializedJson) as SessionData
		if (!parsed.sessionId || !Array.isArray(parsed.turns)) {
			throw new Error('Invalid serialized session JSON')
		}
		this.sessions.set(parsed.sessionId, parsed)
		return parsed
	}
}
