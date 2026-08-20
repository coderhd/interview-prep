import { z } from 'zod'

export const AgentRoleSchema = z.enum([
	'orchestrator',
	'specialist',
	'diagnostic',
	'compiler',
	'evaluator'
])

export type AgentRole = z.infer<typeof AgentRoleSchema>

export const AgentDescriptorSchema = z.object({
	id: z.string().min(1, 'Agent id must not be empty'),
	name: z.string().min(1, 'Agent name must not be empty'),
	role: AgentRoleSchema,
	capabilities: z.array(z.string()),
	description: z.string(),
	metadata: z.record(z.string(), z.unknown()).optional()
})

export type AgentDescriptor = z.infer<typeof AgentDescriptorSchema>

export const A2AMessageTypeSchema = z.enum([
	'TASK_REQUEST',
	'TASK_RESPONSE',
	'QUERY',
	'INFORM',
	'DELEGATE',
	'ERROR',
	'HANDSHAKE',
	'EVALUATION_REQUEST',
	'EVALUATION_RESULT'
])

export type A2AMessageType = z.infer<typeof A2AMessageTypeSchema>

export const A2AMessageEnvelopeSchema = z.object({
	id: z.string().min(1, 'Message id must not be empty'),
	sender: z.string().min(1, 'Sender id must not be empty'),
	recipient: z.string().min(1, 'Recipient id must not be empty'),
	type: A2AMessageTypeSchema,
	payload: z.unknown(),
	timestamp: z.number().int().positive('Timestamp must be a positive integer'),
	correlationId: z.string().optional(),
	metadata: z.record(z.string(), z.unknown()).optional()
})

export type A2AMessageEnvelope<T = unknown> = z.infer<typeof A2AMessageEnvelopeSchema> & {
	payload: T
}

export type MessageHandler = (envelope: A2AMessageEnvelope) => Promise<void> | void

export class A2AMessageBroker {
	private agents: Map<string, AgentDescriptor> = new Map()
	private subscriptions: Map<string, Set<MessageHandler>> = new Map()
	private messageHistory: A2AMessageEnvelope[] = []
	private pendingRequests: Map<string, {
		sender: string
		resolve: (msg: A2AMessageEnvelope) => void
		reject: (err: Error) => void
		timer: ReturnType<typeof setTimeout>
	}> = new Map()

	public registerAgent(descriptor: AgentDescriptor): void {
		const validated = AgentDescriptorSchema.parse(descriptor)
		this.agents.set(validated.id, validated)
		if (!this.subscriptions.has(validated.id)) {
			this.subscriptions.set(validated.id, new Set())
		}
	}

	public unregisterAgent(agentId: string): boolean {
		this.subscriptions.delete(agentId)
		return this.agents.delete(agentId)
	}

	public getAgent(agentId: string): AgentDescriptor | undefined {
		return this.agents.get(agentId)
	}

	public listRegisteredAgents(): AgentDescriptor[] {
		return Array.from(this.agents.values())
	}

	public findAgentsByCapability(capability: string): AgentDescriptor[] {
		const normalized = capability.toLowerCase()
		return Array.from(this.agents.values()).filter((agent) =>
			agent.capabilities.some((cap) => cap.toLowerCase() === normalized)
		)
	}

	public findAgentsByRole(role: AgentRole): AgentDescriptor[] {
		return Array.from(this.agents.values()).filter((agent) => agent.role === role)
	}

	public subscribe(agentId: string, handler: MessageHandler): () => void {
		let handlers = this.subscriptions.get(agentId)
		if (!handlers) {
			handlers = new Set()
			this.subscriptions.set(agentId, handlers)
		}
		handlers.add(handler)

		return () => {
			handlers?.delete(handler)
		}
	}

	public unsubscribe(agentId: string): void {
		this.subscriptions.delete(agentId)
	}

	public async send(rawEnvelope: A2AMessageEnvelope): Promise<void> {
		const validated = A2AMessageEnvelopeSchema.parse(rawEnvelope) as A2AMessageEnvelope
		this.messageHistory.push(validated)

		if (validated.correlationId && this.pendingRequests.has(validated.correlationId)) {
			const pending = this.pendingRequests.get(validated.correlationId)
			if (pending && pending.sender !== validated.sender) {
				clearTimeout(pending.timer)
				this.pendingRequests.delete(validated.correlationId)
				pending.resolve(validated)
			}
		}

		const handlers = this.subscriptions.get(validated.recipient)
		if (handlers && handlers.size > 0) {
			const promises: Array<Promise<void> | void> = []
			for (const handler of handlers) {
				promises.push(handler(validated))
			}
			await Promise.all(promises)
		}
	}

	public async broadcast(rawEnvelope: Omit<A2AMessageEnvelope, 'recipient'>): Promise<void> {
		const broadcastEnvelope: A2AMessageEnvelope = {
			...rawEnvelope,
			recipient: '*'
		}

		const validated = A2AMessageEnvelopeSchema.parse(broadcastEnvelope) as A2AMessageEnvelope
		this.messageHistory.push(validated)

		const promises: Array<Promise<void> | void> = []
		for (const [agentId, handlers] of this.subscriptions.entries()) {
			if (agentId === validated.sender) {
				continue
			}
			for (const handler of handlers) {
				promises.push(handler(validated))
			}
		}
		await Promise.all(promises)
	}

	public async request(
		envelopeWithoutCorrelation: Omit<A2AMessageEnvelope, 'correlationId' | 'id'>,
		timeoutMs: number = 5000
	): Promise<A2AMessageEnvelope> {
		const correlationId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
		const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

		const envelope: A2AMessageEnvelope = {
			...envelopeWithoutCorrelation,
			id,
			correlationId
		}

		return new Promise<A2AMessageEnvelope>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pendingRequests.delete(correlationId)
				reject(new Error(`A2A request timeout after ${timeoutMs}ms (correlationId: ${correlationId})`))
			}, timeoutMs)

			this.pendingRequests.set(correlationId, {
				sender: envelope.sender,
				resolve,
				reject,
				timer
			})

			this.send(envelope).catch((err: unknown) => {
				clearTimeout(timer)
				this.pendingRequests.delete(correlationId)
				reject(err instanceof Error ? err : new Error(String(err)))
			})
		})
	}

	public getMessageHistory(): readonly A2AMessageEnvelope[] {
		return [...this.messageHistory]
	}

	public clearHistory(): void {
		this.messageHistory = []
	}
}
