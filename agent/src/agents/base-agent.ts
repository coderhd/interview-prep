import {
	A2AMessageBroker,
	A2AMessageEnvelopeSchema,
	type A2AMessageEnvelope,
	type A2AMessageType,
	type AgentDescriptor
} from '../protocols/a2a-protocol.js'
import {
	A2UIStream,
	type A2UIDeclarativeComponent,
	type A2UIComponentName
} from '../protocols/a2ui-protocol.js'
import {
	SessionMemoryStore,
	type TurnRole,
	type SessionTurn
} from '../memory/memory-store.js'
import {
	KnowledgeGraph
} from '../memory/knowledge-graph.js'

export interface BaseAgentContext {
	broker: A2AMessageBroker
	memoryStore: SessionMemoryStore
	knowledgeGraph: KnowledgeGraph
	uiStream: A2UIStream
}

export abstract class BaseAgent {
	public readonly descriptor: AgentDescriptor
	protected readonly broker: A2AMessageBroker
	protected readonly memoryStore: SessionMemoryStore
	protected readonly knowledgeGraph: KnowledgeGraph
	protected readonly uiStream: A2UIStream

	private unsubscribeHandler?: () => void
	private initialized: boolean = false

	constructor(descriptor: AgentDescriptor, context: BaseAgentContext) {
		this.descriptor = descriptor
		this.broker = context.broker
		this.memoryStore = context.memoryStore
		this.knowledgeGraph = context.knowledgeGraph
		this.uiStream = context.uiStream
	}

	public initialize(): void {
		if (this.initialized) {
			return
		}

		this.broker.registerAgent(this.descriptor)
		this.unsubscribeHandler = this.broker.subscribe(
			this.descriptor.id,
			this.handleMessage.bind(this)
		)
		this.initialized = true
	}

	public shutdown(): void {
		if (!this.initialized) {
			return
		}

		if (this.unsubscribeHandler) {
			this.unsubscribeHandler()
			this.unsubscribeHandler = undefined
		}

		this.broker.unregisterAgent(this.descriptor.id)
		this.initialized = false
	}

	public isInitialized(): boolean {
		return this.initialized
	}

	public abstract handleMessage(envelope: A2AMessageEnvelope): Promise<void> | void

	protected async send(
		recipient: string,
		type: A2AMessageType,
		payload: unknown,
		correlationId?: string,
		metadata?: Record<string, unknown>
	): Promise<void> {
		const envelope: A2AMessageEnvelope = {
			id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
			sender: this.descriptor.id,
			recipient,
			type,
			payload,
			timestamp: Date.now(),
			correlationId,
			metadata
		}

		const validated = A2AMessageEnvelopeSchema.parse(envelope) as A2AMessageEnvelope
		await this.broker.send(validated)
	}

	protected async reply(
		originalEnvelope: A2AMessageEnvelope,
		type: A2AMessageType,
		payload: unknown,
		metadata?: Record<string, unknown>
	): Promise<void> {
		await this.send(
			originalEnvelope.sender,
			type,
			payload,
			originalEnvelope.correlationId,
			metadata
		)
	}

	protected async request(
		recipient: string,
		type: A2AMessageType,
		payload: unknown,
		timeoutMs: number = 5000,
		metadata?: Record<string, unknown>
	): Promise<A2AMessageEnvelope> {
		return this.broker.request(
			{
				sender: this.descriptor.id,
				recipient,
				type,
				payload,
				timestamp: Date.now(),
				metadata
			},
			timeoutMs
		)
	}

	protected async broadcast(
		type: A2AMessageType,
		payload: unknown,
		correlationId?: string,
		metadata?: Record<string, unknown>
	): Promise<void> {
		await this.broker.broadcast({
			id: `bcast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
			sender: this.descriptor.id,
			type,
			payload,
			timestamp: Date.now(),
			correlationId,
			metadata
		})
	}

	protected logTurn(
		sessionId: string,
		role: TurnRole,
		content: string,
		metadata?: Record<string, unknown>
	): SessionTurn {
		return this.memoryStore.addTurn({
			sessionId,
			role,
			speaker: this.descriptor.name,
			content,
			metadata: {
				agentId: this.descriptor.id,
				agentRole: this.descriptor.role,
				...metadata
			}
		})
	}

	protected emitUIComponent<TName extends A2UIComponentName, TProps>(
		slotId: string,
		component: A2UIDeclarativeComponent<TName, TProps>
	): void {
		this.uiStream.emitComponent(slotId, component as A2UIDeclarativeComponent)
	}

	protected emitUIDelta(slotId: string, delta: string): void {
		this.uiStream.emitDelta(slotId, delta)
	}

	protected emitUINotification(
		level: 'info' | 'success' | 'warning' | 'error',
		message: string,
		durationMs?: number
	): void {
		this.uiStream.emitNotification(level, message, durationMs)
	}
}
