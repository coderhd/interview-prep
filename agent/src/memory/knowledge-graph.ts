import { z } from 'zod'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'

export const MasteryTierSchema = z.enum([
	'unassessed',
	'novice',
	'competent',
	'proficient',
	'expert',
	'master'
])

export type MasteryTier = z.infer<typeof MasteryTierSchema>

export const KnowledgeGraphNodeTypeSchema = z.enum([
	'domain',
	'skill',
	'topic',
	'concept',
	'candidate'
])

export type KnowledgeGraphNodeType = z.infer<typeof KnowledgeGraphNodeTypeSchema>

export const KnowledgeGraphNodeSchema = z.object({
	id: z.string().min(1),
	type: KnowledgeGraphNodeTypeSchema,
	label: z.string().min(1),
	masteryTier: MasteryTierSchema.default('unassessed'),
	confidenceScore: z.number().min(0).max(1).default(0.0),
	evidenceCount: z.number().int().min(0).default(0),
	lastEvaluatedAt: z.string().nullable().default(null),
	strengths: z.array(z.string()).default([]),
	weaknesses: z.array(z.string()).default([]),
	metadata: z.record(z.string(), z.unknown()).default({})
})

export type KnowledgeGraphNode = z.infer<typeof KnowledgeGraphNodeSchema>

export const KnowledgeGraphRelationshipSchema = z.enum([
	'CONTAINS',
	'DEPENDS_ON',
	'PREREQUISITE_OF',
	'DEMONSTRATES',
	'REQUIRES_MASTERY',
	'RELATED_TO'
])

export type KnowledgeGraphRelationship = z.infer<typeof KnowledgeGraphRelationshipSchema>

export const KnowledgeGraphEdgeSchema = z.object({
	id: z.string().min(1),
	source: z.string().min(1),
	target: z.string().min(1),
	relationship: KnowledgeGraphRelationshipSchema,
	weight: z.number().min(0).max(1).default(1.0),
	metadata: z.record(z.string(), z.unknown()).default({})
})

export type KnowledgeGraphEdge = z.infer<typeof KnowledgeGraphEdgeSchema>

export interface DomainSummary {
	domainId: string
	domainLabel: string
	averageScore: number
	skillCount: number
}

export interface CandidateSkillProfile {
	totalSkillsAssessed: number
	averageConfidence: number
	strongSkills: KnowledgeGraphNode[]
	weakSkills: KnowledgeGraphNode[]
	domainSummaries: DomainSummary[]
	overallReadinessScore: number
}

export interface KnowledgeGap {
	skillId: string
	skillLabel: string
	currentScore: number
	targetScore: number
	gap: number
	priority: 'high' | 'medium' | 'low'
	domain?: string
}

export function scoreToMasteryTier(score: number): MasteryTier {
	if (score <= 0.0) {
		return 'unassessed'
	}
	if (score < 0.35) {
		return 'novice'
	}
	if (score < 0.65) {
		return 'competent'
	}
	if (score <= 0.85) {
		return 'proficient'
	}
	if (score < 0.95) {
		return 'expert'
	}
	return 'master'
}

export class KnowledgeGraph {
	private nodes: Map<string, KnowledgeGraphNode> = new Map()
	private edges: Map<string, KnowledgeGraphEdge> = new Map()

	public addNode(rawNode: KnowledgeGraphNode): void {
		const node = KnowledgeGraphNodeSchema.parse(rawNode)
		this.nodes.set(node.id, node)
	}

	public updateNode(id: string, updates: Partial<KnowledgeGraphNode>): KnowledgeGraphNode {
		const existing = this.nodes.get(id)
		if (!existing) {
			throw new Error(`Node with id '${id}' does not exist`)
		}

		const merged: KnowledgeGraphNode = {
			...existing,
			...updates,
			id: existing.id
		}

		const validated = KnowledgeGraphNodeSchema.parse(merged)
		this.nodes.set(id, validated)
		return validated
	}

	public getNode(id: string): KnowledgeGraphNode | undefined {
		return this.nodes.get(id)
	}

	public getAllNodes(): KnowledgeGraphNode[] {
		return Array.from(this.nodes.values())
	}

	public removeNode(id: string): boolean {
		for (const [edgeId, edge] of this.edges.entries()) {
			if (edge.source === id || edge.target === id) {
				this.edges.delete(edgeId)
			}
		}
		return this.nodes.delete(id)
	}

	public addEdge(rawEdge: KnowledgeGraphEdge): void {
		const edge = KnowledgeGraphEdgeSchema.parse(rawEdge)
		this.edges.set(edge.id, edge)
	}

	public getEdge(id: string): KnowledgeGraphEdge | undefined {
		return this.edges.get(id)
	}

	public getAllEdges(): KnowledgeGraphEdge[] {
		return Array.from(this.edges.values())
	}

	public removeEdge(id: string): boolean {
		return this.edges.delete(id)
	}

	public getOutgoingEdges(nodeId: string): KnowledgeGraphEdge[] {
		return Array.from(this.edges.values()).filter((e) => e.source === nodeId)
	}

	public getIncomingEdges(nodeId: string): KnowledgeGraphEdge[] {
		return Array.from(this.edges.values()).filter((e) => e.target === nodeId)
	}

	public getNeighbors(nodeId: string, relationship?: KnowledgeGraphRelationship): KnowledgeGraphNode[] {
		const neighborIds = new Set<string>()

		for (const edge of this.edges.values()) {
			if (relationship && edge.relationship !== relationship) {
				continue
			}

			if (edge.source === nodeId) {
				neighborIds.add(edge.target)
			} else if (edge.target === nodeId) {
				neighborIds.add(edge.source)
			}
		}

		const neighbors: KnowledgeGraphNode[] = []
		for (const id of neighborIds) {
			const node = this.nodes.get(id)
			if (node) {
				neighbors.push(node)
			}
		}
		return neighbors
	}

	public recordAssessmentResult(
		skillId: string,
		score: number,
		maxScore: number = 100,
		evidence: string
	): KnowledgeGraphNode {
		let node = this.nodes.get(skillId)
		if (!node) {
			node = {
				id: skillId,
				type: 'skill',
				label: skillId,
				masteryTier: 'unassessed',
				confidenceScore: 0.0,
				evidenceCount: 0,
				lastEvaluatedAt: null,
				strengths: [],
				weaknesses: [],
				metadata: {}
			}
			this.addNode(node)
		}

		const normalizedScore = Math.max(0, Math.min(1, score / maxScore))
		const currentCount = node.evidenceCount
		const newCount = currentCount + 1

		const updatedScore = currentCount === 0
			? normalizedScore
			: (node.confidenceScore * currentCount + normalizedScore) / newCount

		const tier = scoreToMasteryTier(updatedScore)

		const updatedStrengths = [...node.strengths]
		const updatedWeaknesses = [...node.weaknesses]

		if (normalizedScore >= 0.70) {
			if (!updatedStrengths.includes(evidence)) {
				updatedStrengths.push(evidence)
			}
		} else {
			if (!updatedWeaknesses.includes(evidence)) {
				updatedWeaknesses.push(evidence)
			}
		}

		return this.updateNode(skillId, {
			confidenceScore: Number(updatedScore.toFixed(3)),
			masteryTier: tier,
			evidenceCount: newCount,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: updatedStrengths,
			weaknesses: updatedWeaknesses
		})
	}

	public getCandidateSkillProfile(_candidateId?: string): CandidateSkillProfile {
		const skillNodes = Array.from(this.nodes.values()).filter((n) => n.type === 'skill')
		const assessedSkills = skillNodes.filter((s) => s.evidenceCount > 0 || s.confidenceScore > 0)

		const totalScore = assessedSkills.reduce((sum, s) => sum + s.confidenceScore, 0)
		const averageConfidence = assessedSkills.length > 0 ? totalScore / assessedSkills.length : 0

		const strongSkills = assessedSkills.filter((s) => s.confidenceScore >= 0.75)
		const weakSkills = assessedSkills.filter((s) => s.confidenceScore < 0.65)

		// Calculate Domain Summaries
		const domainNodes = Array.from(this.nodes.values()).filter((n) => n.type === 'domain')
		const domainSummaries: DomainSummary[] = domainNodes.map((domain) => {
			const memberEdges = this.getOutgoingEdges(domain.id).filter((e) => e.relationship === 'CONTAINS')
			const memberSkillIds = memberEdges.map((e) => e.target)
			const memberSkills = memberSkillIds
				.map((id) => this.nodes.get(id))
				.filter((s): s is KnowledgeGraphNode => s !== undefined && s.type === 'skill')

			const domainAvg = memberSkills.length > 0
				? memberSkills.reduce((sum, s) => sum + s.confidenceScore, 0) / memberSkills.length
				: 0

			return {
				domainId: domain.id,
				domainLabel: domain.label,
				averageScore: Number(domainAvg.toFixed(2)),
				skillCount: memberSkills.length
			}
		})

		return {
			totalSkillsAssessed: assessedSkills.length,
			averageConfidence: Number(averageConfidence.toFixed(2)),
			strongSkills,
			weakSkills,
			domainSummaries,
			overallReadinessScore: Math.round(averageConfidence * 100)
		}
	}

	public identifyKnowledgeGaps(
		_targetRole: string = 'Senior Full Stack Engineer',
		targetConfidenceThreshold: number = 0.75
	): KnowledgeGap[] {
		const skillNodes = Array.from(this.nodes.values()).filter((n) => n.type === 'skill')
		const gaps: KnowledgeGap[] = []

		for (const skill of skillNodes) {
			if (skill.confidenceScore < targetConfidenceThreshold) {
				const gap = Number((targetConfidenceThreshold - skill.confidenceScore).toFixed(2))
				let priority: 'high' | 'medium' | 'low' = 'low'
				if (gap > 0.4) {
					priority = 'high'
				} else if (gap > 0.2) {
					priority = 'medium'
				}

				gaps.push({
					skillId: skill.id,
					skillLabel: skill.label,
					currentScore: skill.confidenceScore,
					targetScore: targetConfidenceThreshold,
					gap,
					priority,
					domain: (skill.metadata['domain'] as string | undefined) ?? 'general'
				})
			}
		}

		return gaps.sort((a, b) => b.gap - a.gap)
	}

	public toJSON(): string {
		return JSON.stringify(
			{
				nodes: Array.from(this.nodes.values()),
				edges: Array.from(this.edges.values())
			},
			null,
			2
		)
	}

	public fromJSON(json: string): void {
		const parsed = JSON.parse(json) as {
			nodes: KnowledgeGraphNode[]
			edges: KnowledgeGraphEdge[]
		}

		this.nodes.clear()
		this.edges.clear()

		if (Array.isArray(parsed.nodes)) {
			for (const node of parsed.nodes) {
				this.addNode(node)
			}
		}

		if (Array.isArray(parsed.edges)) {
			for (const edge of parsed.edges) {
				this.addEdge(edge)
			}
		}
	}

	public async saveToFile(filePath: string): Promise<void> {
		const dir = path.dirname(filePath)
		await fs.mkdir(dir, { recursive: true })
		const json = this.toJSON()
		await fs.writeFile(filePath, json, 'utf-8')
	}

	public async loadFromFile(filePath: string): Promise<void> {
		const content = await fs.readFile(filePath, 'utf-8')
		this.fromJSON(content)
	}
}
