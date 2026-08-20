import { z } from 'zod'
import {
	KnowledgeGraph,
	type KnowledgeGraphNode,
	type KnowledgeGraphEdge,
	scoreToMasteryTier
} from '../memory/knowledge-graph.js'

export const SkillCategorySchema = z.enum([
	'Frontend',
	'Backend',
	'Cloud/DevOps',
	'AI/ML',
	'Database',
	'Architecture',
	'Mobile',
	'Core CS',
	'General'
])

export type SkillCategory = z.infer<typeof SkillCategorySchema>

export const ResumeSkillSchema = z.object({
	name: z.string().min(1),
	category: SkillCategorySchema.optional().default('General'),
	yearsOfExperience: z.number().nonnegative().optional(),
	level: z.enum(['beginner', 'competent', 'proficient', 'expert']).optional()
})

export type ResumeSkill = z.infer<typeof ResumeSkillSchema>
export type ResumeSkillInput = z.input<typeof ResumeSkillSchema>

export const ResumeMetricSchema = z.object({
	metric: z.string().min(1),
	context: z.string().min(1),
	percentage: z.number().optional(),
	numericalValue: z.number().optional()
})

export type ResumeMetric = z.infer<typeof ResumeMetricSchema>

export const ResumeProjectSchema = z.object({
	name: z.string().min(1),
	role: z.string().optional(),
	description: z.string(),
	techStack: z.array(z.string()).optional().default([]),
	highlights: z.array(z.string()).optional().default([]),
	metrics: z.array(z.string()).optional().default([]),
	githubUrl: z.string().optional(),
	liveUrl: z.string().optional()
})

export type ResumeProject = z.infer<typeof ResumeProjectSchema>
export type ResumeProjectInput = z.input<typeof ResumeProjectSchema>

export const ResumeExperienceSchema = z.object({
	company: z.string().min(1),
	role: z.string().min(1),
	startDate: z.string(),
	endDate: z.string().optional(),
	isCurrent: z.boolean().optional().default(false),
	highlights: z.array(z.string()).optional().default([]),
	skillsUsed: z.array(z.string()).optional().default([])
})

export type ResumeExperience = z.infer<typeof ResumeExperienceSchema>
export type ResumeExperienceInput = z.input<typeof ResumeExperienceSchema>

export const ResumeEducationSchema = z.object({
	institution: z.string().min(1),
	degree: z.string().min(1),
	field: z.string().optional(),
	graduationYear: z.number().int().optional()
})

export type ResumeEducation = z.infer<typeof ResumeEducationSchema>

export const ParsedResumeSchema = z.object({
	candidateName: z.string().min(1),
	candidateId: z.string().optional(),
	email: z.string().optional(),
	phone: z.string().optional(),
	summary: z.string().optional(),
	skills: z.array(ResumeSkillSchema).optional().default([]),
	projects: z.array(ResumeProjectSchema).optional().default([]),
	experience: z.array(ResumeExperienceSchema).optional().default([]),
	education: z.array(ResumeEducationSchema).optional().default([]),
	extractedMetrics: z.array(ResumeMetricSchema).optional().default([]),
	rawText: z.string().optional()
})

export type ParsedResume = z.infer<typeof ParsedResumeSchema>
export type ParsedResumeInput = z.input<typeof ParsedResumeSchema>

export interface KnowledgeGraphPopulationResult {
	nodesAdded: number
	edgesAdded: number
	candidateNodeId: string
}

const KNOWN_SKILL_MAP: Record<string, { category: SkillCategory; canonical: string }> = {
	'react': { category: 'Frontend', canonical: 'React' },
	'react.js': { category: 'Frontend', canonical: 'React' },
	'reactjs': { category: 'Frontend', canonical: 'React' },
	'next.js': { category: 'Frontend', canonical: 'Next.js' },
	'nextjs': { category: 'Frontend', canonical: 'Next.js' },
	'typescript': { category: 'Frontend', canonical: 'TypeScript' },
	'ts': { category: 'Frontend', canonical: 'TypeScript' },
	'javascript': { category: 'Frontend', canonical: 'JavaScript' },
	'js': { category: 'Frontend', canonical: 'JavaScript' },
	'zustand': { category: 'Frontend', canonical: 'Zustand' },
	'redux': { category: 'Frontend', canonical: 'Redux Toolkit' },
	'redux toolkit': { category: 'Frontend', canonical: 'Redux Toolkit' },
	'tailwind': { category: 'Frontend', canonical: 'Tailwind CSS' },
	'tailwind css': { category: 'Frontend', canonical: 'Tailwind CSS' },
	'tailwindcss': { category: 'Frontend', canonical: 'Tailwind CSS' },
	'websockets': { category: 'Frontend', canonical: 'WebSockets' },
	'websocket': { category: 'Frontend', canonical: 'WebSockets' },
	'framer motion': { category: 'Frontend', canonical: 'Framer Motion' },
	'react native': { category: 'Mobile', canonical: 'React Native' },
	'node.js': { category: 'Backend', canonical: 'Node.js' },
	'nodejs': { category: 'Backend', canonical: 'Node.js' },
	'node': { category: 'Backend', canonical: 'Node.js' },
	'express': { category: 'Backend', canonical: 'Express' },
	'express.js': { category: 'Backend', canonical: 'Express' },
	'postgresql': { category: 'Database', canonical: 'PostgreSQL' },
	'postgres': { category: 'Database', canonical: 'PostgreSQL' },
	'supabase': { category: 'Backend', canonical: 'Supabase' },
	'firebase': { category: 'Backend', canonical: 'Firebase' },
	'oracle': { category: 'Database', canonical: 'Oracle DB' },
	'oracle db': { category: 'Database', canonical: 'Oracle DB' },
	'spring boot': { category: 'Backend', canonical: 'Spring Boot' },
	'spring': { category: 'Backend', canonical: 'Spring Boot' },
	'graphql': { category: 'Backend', canonical: 'GraphQL' },
	'rest': { category: 'Backend', canonical: 'REST APIs' },
	'rest apis': { category: 'Backend', canonical: 'REST APIs' },
	'docker': { category: 'Cloud/DevOps', canonical: 'Docker' },
	'gcp': { category: 'Cloud/DevOps', canonical: 'GCP' },
	'google cloud': { category: 'Cloud/DevOps', canonical: 'GCP' },
	'aws': { category: 'Cloud/DevOps', canonical: 'AWS' },
	'kubernetes': { category: 'Cloud/DevOps', canonical: 'Kubernetes' },
	'openai': { category: 'AI/ML', canonical: 'OpenAI APIs' },
	'openai apis': { category: 'AI/ML', canonical: 'OpenAI APIs' },
	'gemini': { category: 'AI/ML', canonical: 'Gemini' },
	'ollama': { category: 'AI/ML', canonical: 'Ollama' },
	'groq': { category: 'AI/ML', canonical: 'Groq' },
	'vercel ai sdk': { category: 'AI/ML', canonical: 'Vercel AI SDK' },
	'langchain': { category: 'AI/ML', canonical: 'LangChain' },
	'algorithms': { category: 'Core CS', canonical: 'Algorithms' },
	'data structures': { category: 'Core CS', canonical: 'Data Structures' },
	'system design': { category: 'Architecture', canonical: 'System Design' },
	'distributed systems': { category: 'Architecture', canonical: 'Distributed Systems' },
	'webassembly': { category: 'Frontend', canonical: 'WebAssembly' },
	'postgis': { category: 'Database', canonical: 'PostGIS' },
	'crdt': { category: 'Architecture', canonical: 'CRDT' }
}

export class ResumeParserSkill {
	public parseText(rawText: string): ParsedResume {
		const lines = rawText.split('\n').map((l) => l.trim())
		const candidateName = this.extractCandidateName(lines, rawText)
		const email = this.extractEmail(rawText)
		const phone = this.extractPhone(rawText)
		const summary = this.extractSummary(rawText)
		const skills = this.extractSkills(rawText)
		const experience = this.extractExperience(rawText)
		const projects = this.extractProjects(rawText)
		const education = this.extractEducation(rawText)
		const extractedMetrics = this.extractMetrics(rawText)

		const candidateId = candidateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

		return ParsedResumeSchema.parse({
			candidateName,
			candidateId,
			email,
			phone,
			summary,
			skills,
			projects,
			experience,
			education,
			extractedMetrics,
			rawText
		})
	}

	public parseStructured(input: unknown): ParsedResume {
		if (typeof input !== 'object' || input === null) {
			throw new Error('Input must be a valid object')
		}

		const obj = input as Record<string, unknown>
		const candidateName = (obj['candidateName'] as string | undefined) ?? 'Candidate'
		const candidateId = (obj['candidateId'] as string | undefined) ?? candidateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

		const payload: Partial<ParsedResume> = {
			candidateName,
			candidateId,
			email: obj['email'] as string | undefined,
			phone: obj['phone'] as string | undefined,
			summary: obj['summary'] as string | undefined,
			skills: Array.isArray(obj['skills'])
				? obj['skills'].map((s: unknown) => {
					if (typeof s === 'string') {
						const mapped = KNOWN_SKILL_MAP[s.toLowerCase()]
						return {
							name: mapped?.canonical ?? s,
							category: mapped?.category ?? 'General',
							level: 'proficient' as const
						}
					}
					return s as ResumeSkill
				})
				: [],
			projects: Array.isArray(obj['projects']) ? (obj['projects'] as ResumeProject[]) : [],
			experience: Array.isArray(obj['experience']) ? (obj['experience'] as ResumeExperience[]) : [],
			education: Array.isArray(obj['education']) ? (obj['education'] as ResumeEducation[]) : [],
			extractedMetrics: Array.isArray(obj['extractedMetrics']) ? (obj['extractedMetrics'] as ResumeMetric[]) : [],
			rawText: obj['rawText'] as string | undefined
		}

		return ParsedResumeSchema.parse(payload)
	}

	public populateKnowledgeGraph(graph: KnowledgeGraph, parsed: ParsedResume): KnowledgeGraphPopulationResult {
		let nodesAdded = 0
		let edgesAdded = 0

		const candidateId = parsed.candidateId || `candidate-${parsed.candidateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

		// 1. Add/update candidate node
		const candidateNode: KnowledgeGraphNode = {
			id: candidateId,
			type: 'candidate',
			label: parsed.candidateName,
			masteryTier: 'proficient',
			confidenceScore: 0.8,
			evidenceCount: parsed.experience.length + parsed.projects.length,
			lastEvaluatedAt: new Date().toISOString(),
			strengths: parsed.extractedMetrics.map((m) => `${m.context}: ${m.metric}`),
			weaknesses: [],
			metadata: {
				email: parsed.email,
				phone: parsed.phone,
				summary: parsed.summary
			}
		}

		if (!graph.getNode(candidateId)) {
			graph.addNode(candidateNode)
			nodesAdded++
		} else {
			graph.updateNode(candidateId, candidateNode)
		}

		// 2. Add domain nodes
		const domains: { id: string; label: string }[] = [
			{ id: 'domain-frontend', label: 'Frontend Architecture' },
			{ id: 'domain-backend', label: 'Backend & Cloud' },
			{ id: 'domain-ai-llm', label: 'AI & LLM Integration' },
			{ id: 'domain-system-design', label: 'System Design' },
			{ id: 'domain-database', label: 'Data Engineering & Databases' },
			{ id: 'domain-core-cs', label: 'Core CS & Algorithms' }
		]

		for (const domain of domains) {
			if (!graph.getNode(domain.id)) {
				graph.addNode({
					id: domain.id,
					type: 'domain',
					label: domain.label,
					masteryTier: 'unassessed',
					confidenceScore: 0.0,
					evidenceCount: 0,
					lastEvaluatedAt: null,
					strengths: [],
					weaknesses: [],
					metadata: {}
				})
				nodesAdded++
			}
		}

		// 3. Add skill nodes and connect them
		for (const skill of parsed.skills) {
			const skillId = `skill-${skill.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
			const domainId = this.mapCategoryToDomainId(skill.category)

			const initialConfidence = skill.level === 'expert'
				? 0.8
				: skill.level === 'proficient'
					? 0.7
					: 0.55

			const tier = scoreToMasteryTier(initialConfidence)

			const projectMentions = parsed.projects
				.filter((p) => p.techStack.some((t) => t.toLowerCase() === skill.name.toLowerCase()))
				.map((p) => `Used in project: ${p.name}`)

			const experienceMentions = parsed.experience
				.filter((e) => e.skillsUsed.some((s) => s.toLowerCase() === skill.name.toLowerCase()))
				.map((e) => `Used at ${e.company}`)

			const strengths = [...projectMentions, ...experienceMentions]
			if (strengths.length === 0) {
				strengths.push(`Claimed in resume under ${skill.category}`)
			}

			const existingNode = graph.getNode(skillId)
			if (!existingNode) {
				graph.addNode({
					id: skillId,
					type: 'skill',
					label: skill.name,
					masteryTier: tier,
					confidenceScore: initialConfidence,
					evidenceCount: strengths.length,
					lastEvaluatedAt: new Date().toISOString(),
					strengths,
					weaknesses: [],
					metadata: {
						category: skill.category,
						domain: domainId,
						yearsOfExperience: skill.yearsOfExperience
					}
				})
				nodesAdded++
			} else {
				graph.updateNode(skillId, {
					confidenceScore: Math.max(existingNode.confidenceScore, initialConfidence),
					evidenceCount: existingNode.evidenceCount + strengths.length,
					strengths: Array.from(new Set([...existingNode.strengths, ...strengths]))
				})
			}

			// Add Domain CONTAINS Skill edge
			const domainEdgeId = `edge-${domainId}-contains-${skillId}`
			if (!graph.getEdge(domainEdgeId)) {
				const edge: KnowledgeGraphEdge = {
					id: domainEdgeId,
					source: domainId,
					target: skillId,
					relationship: 'CONTAINS',
					weight: 1.0,
					metadata: {}
				}
				graph.addEdge(edge)
				edgesAdded++
			}

			// Add Candidate DEMONSTRATES Skill edge
			const candidateEdgeId = `edge-${candidateId}-demonstrates-${skillId}`
			if (!graph.getEdge(candidateEdgeId)) {
				const edge: KnowledgeGraphEdge = {
					id: candidateEdgeId,
					source: candidateId,
					target: skillId,
					relationship: 'DEMONSTRATES',
					weight: initialConfidence,
					metadata: {}
				}
				graph.addEdge(edge)
				edgesAdded++
			}
		}

		return { nodesAdded, edgesAdded, candidateNodeId: candidateId }
	}

	private mapCategoryToDomainId(category?: SkillCategory): string {
		switch (category) {
			case 'Frontend':
			case 'Mobile':
				return 'domain-frontend'
			case 'Backend':
			case 'Cloud/DevOps':
				return 'domain-backend'
			case 'AI/ML':
				return 'domain-ai-llm'
			case 'Database':
				return 'domain-database'
			case 'Architecture':
				return 'domain-system-design'
			case 'Core CS':
			default:
				return 'domain-core-cs'
		}
	}

	private extractCandidateName(lines: string[], rawText: string): string {
		for (const line of lines) {
			const clean = line.replace(/^[#\s*\->]+/, '').trim()
			if (clean.length > 0) {
				const parts = clean.split(/[-|•,]/)
				const firstPart = parts[0]?.trim()
				if (firstPart && firstPart.length > 2 && firstPart.length < 40 && !firstPart.toLowerCase().includes('resume') && !firstPart.toLowerCase().includes('curriculum')) {
					return firstPart
				}
			}
		}

		const match = rawText.match(/Name:\s*([A-Za-z\s]+)/i)
		if (match?.[1]) {
			return match[1].trim()
		}

		return 'Candidate'
	}

	private extractEmail(rawText: string): string | undefined {
		const match = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)
		return match ? match[0] : undefined
	}

	private extractPhone(rawText: string): string | undefined {
		const match = rawText.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/)
		return match ? match[0] : undefined
	}

	private extractSummary(rawText: string): string | undefined {
		const match = rawText.match(/##\s*Summary\s*\n([\s\S]*?)(?=\n##|$)/i)
		return match?.[1]?.trim()
	}

	private extractSkills(rawText: string): ResumeSkill[] {
		const skillsMap = new Map<string, ResumeSkill>()

		// Search for skill section
		const skillSectionMatch = rawText.match(/##\s*(?:Technical\s+)?Skills[\s\S]*?(?=\n##|$)/i)
		const sectionText = skillSectionMatch ? skillSectionMatch[0] : rawText

		// Search for known skills
		const lowerText = sectionText.toLowerCase()
		for (const [key, mapping] of Object.entries(KNOWN_SKILL_MAP)) {
			const regex = new RegExp(`\\b${key.replace('.', '\\.')}\\b`, 'i')
			if (regex.test(lowerText)) {
				skillsMap.set(mapping.canonical, {
					name: mapping.canonical,
					category: mapping.category,
					level: 'proficient'
				})
			}
		}

		// Also check bullet points under categorized sections like "Frontend: React, Next.js"
		const categoryLines = sectionText.match(/[-*]\s*([A-Za-z\s&/]+):\s*([^\n]+)/g)
		if (categoryLines) {
			for (const line of categoryLines) {
				const parts = line.split(':')
				const catRaw = parts[0]?.replace(/^[-*\s]+/, '').trim() ?? ''
				const itemsRaw = parts[1] ?? ''

				let category: SkillCategory = 'General'
				const catLower = catRaw.toLowerCase()
				if (catLower.includes('front')) category = 'Frontend'
				else if (catLower.includes('back')) category = 'Backend'
				else if (catLower.includes('ai') || catLower.includes('llm') || catLower.includes('ml')) category = 'AI/ML'
				else if (catLower.includes('cloud') || catLower.includes('devops')) category = 'Cloud/DevOps'
				else if (catLower.includes('data') || catLower.includes('cs')) category = 'Core CS'
				else if (catLower.includes('mobile')) category = 'Mobile'

				const items = itemsRaw.split(',').map((s) => s.trim()).filter(Boolean)
				for (const item of items) {
					const matched = KNOWN_SKILL_MAP[item.toLowerCase()]
					const canonical = matched?.canonical ?? item
					const finalCat = matched?.category ?? category

					if (!skillsMap.has(canonical)) {
						skillsMap.set(canonical, {
							name: canonical,
							category: finalCat,
							level: 'proficient'
						})
					}
				}
			}
		}

		return Array.from(skillsMap.values())
	}

	private extractExperience(rawText: string): ResumeExperience[] {
		const experiences: ResumeExperience[] = []
		const expSectionMatch = rawText.match(/##\s*(?:Work\s+)?Experience[\s\S]*?(?=\n##\s*(?:Key\s+)?Projects|\n##\s*Education|$)/i)
		if (!expSectionMatch) {
			return experiences
		}

		const sectionContent = expSectionMatch[0]
		const companyBlocks = sectionContent.split(/\n###\s+/)

		for (let i = 1; i < companyBlocks.length; i++) {
			const block = companyBlocks[i]
			if (!block) continue

			const lines = block.split('\n')
			const header = lines[0] ?? ''
			const headerParts = header.split(/[|–-]/)
			const role = headerParts[0]?.trim() ?? 'Software Engineer'
			const company = headerParts[1]?.trim() ?? header.trim()

			const highlights = lines
				.filter((l) => l.startsWith('-') || l.startsWith('*'))
				.map((l) => l.replace(/^[-*]\s*/, '').trim())

			const skillsUsed: string[] = []
			for (const [key, mapping] of Object.entries(KNOWN_SKILL_MAP)) {
				if (new RegExp(`\\b${key.replace('.', '\\.')}\\b`, 'i').test(block)) {
					skillsUsed.push(mapping.canonical)
				}
			}

			experiences.push({
				company,
				role,
				startDate: '2020-01',
				isCurrent: block.toLowerCase().includes('present'),
				highlights,
				skillsUsed: Array.from(new Set(skillsUsed))
			})
		}

		return experiences
	}

	private extractProjects(rawText: string): ResumeProject[] {
		const projects: ResumeProject[] = []
		const projectSectionMatch = rawText.match(/##\s*(?:Key\s+)?Projects[\s\S]*?(?=\n##\s*Education|\n##\s*Certifications|$)/i)
		if (!projectSectionMatch) {
			return projects
		}

		const sectionContent = projectSectionMatch[0]
		const projectBlocks = sectionContent.split(/\n###\s+/)

		for (let i = 1; i < projectBlocks.length; i++) {
			const block = projectBlocks[i]
			if (!block) continue

			const lines = block.split('\n')
			const header = lines[0] ?? ''
			const headerParts = header.split(/[-–|]/)
			const name = headerParts[0]?.trim() ?? `Project ${i}`
			const description = headerParts[1]?.trim() ?? lines[1]?.replace(/^[-*]\s*/, '').trim() ?? ''

			const highlights = lines
				.filter((l) => l.startsWith('-') || l.startsWith('*'))
				.map((l) => l.replace(/^[-*]\s*/, '').trim())

			const metrics = highlights.filter((h) => /\b(?:\d+%(?:|\s+improvement|\s+reduction)|\d+k|\d+ms|\d+x)\b/i.test(h))

			const techStack: string[] = []
			for (const [key, mapping] of Object.entries(KNOWN_SKILL_MAP)) {
				if (new RegExp(`\\b${key.replace('.', '\\.')}\\b`, 'i').test(block)) {
					techStack.push(mapping.canonical)
				}
			}

			projects.push({
				name,
				description,
				techStack: Array.from(new Set(techStack)),
				highlights,
				metrics
			})
		}

		return projects
	}

	private extractEducation(rawText: string): ResumeEducation[] {
		const educations: ResumeEducation[] = []
		const eduMatch = rawText.match(/##\s*Education[\s\S]*?(?=\n##|$)/i)
		if (!eduMatch) {
			return educations
		}

		const lines = eduMatch[0].split('\n').slice(1)
		for (const line of lines) {
			const clean = line.replace(/^[#\-*\s]+/, '').trim()
			if (clean.length > 5) {
				const yearMatch = clean.match(/\b(19\d\d|20\d\d)\b/)
				educations.push({
					institution: clean.split(',')[1]?.trim() ?? 'University',
					degree: clean.split(',')[0]?.trim() ?? clean,
					graduationYear: yearMatch?.[1] ? parseInt(yearMatch[1], 10) : undefined
				})
			}
		}

		return educations
	}

	private extractMetrics(rawText: string): ResumeMetric[] {
		const metrics: ResumeMetric[] = []
		const regex = /[-*]\s*([^\n]*?(?:(\d+(?:\.\d+)?%|\d+x|\d+[kKmMbB]|\d+\s*(?:ms|req\/s|users|events\/sec))[^\n]*))/g

		let match: RegExpExecArray | null
		while ((match = regex.exec(rawText)) !== null) {
			const fullLine = match[1] ?? ''
			const metricValue = match[2] ?? ''

			let percentage: number | undefined
			let numericalValue: number | undefined

			if (metricValue.endsWith('%')) {
				percentage = parseFloat(metricValue)
			} else if (metricValue.endsWith('x') || metricValue.endsWith('X')) {
				numericalValue = parseFloat(metricValue)
			}

			metrics.push({
				metric: fullLine.trim(),
				context: fullLine.split(/[–\-:]/)[0]?.trim() ?? 'Experience',
				percentage,
				numericalValue
			})
		}

		return metrics
	}
}
