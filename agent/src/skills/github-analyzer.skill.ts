import { z } from 'zod'
import {
	KnowledgeGraph,
	scoreToMasteryTier
} from '../memory/knowledge-graph.js'

export const GitHubRepoSchema = z.object({
	name: z.string().min(1),
	description: z.string().optional(),
	isPrivate: z.boolean().optional().default(false),
	isFork: z.boolean().optional().default(false),
	stars: z.number().int().nonnegative().optional().default(0),
	forks: z.number().int().nonnegative().optional().default(0),
	openIssues: z.number().int().nonnegative().optional().default(0),
	primaryLanguage: z.string().optional(),
	languages: z.record(z.string(), z.number().nonnegative()).optional().default({}),
	commitCount: z.number().int().nonnegative().optional(),
	lastPushedAt: z.string().optional(),
	topics: z.array(z.string()).optional().default([])
})

export type GitHubRepo = z.infer<typeof GitHubRepoSchema>
export type GitHubRepoInput = z.input<typeof GitHubRepoSchema>

export const GitHubProfileDataSchema = z.object({
	username: z.string().min(1),
	name: z.string().optional(),
	bio: z.string().optional(),
	publicReposCount: z.number().int().nonnegative().optional().default(0),
	followers: z.number().int().nonnegative().optional().default(0),
	following: z.number().int().nonnegative().optional(),
	totalStars: z.number().int().nonnegative().optional().default(0),
	totalCommits: z.number().int().nonnegative().optional(),
	repos: z.array(GitHubRepoSchema).optional().default([]),
	accountCreatedAt: z.string().optional()
})

export type GitHubProfileData = z.infer<typeof GitHubProfileDataSchema>
export type GitHubProfileDataInput = z.input<typeof GitHubProfileDataSchema>

export const LanguageBreakdownSchema = z.object({
	language: z.string().min(1),
	byteCount: z.number().nonnegative(),
	percentage: z.number().min(0).max(100)
})

export type LanguageBreakdown = z.infer<typeof LanguageBreakdownSchema>

export const SeniorityLevelSchema = z.enum([
	'junior',
	'mid',
	'senior',
	'staff'
])

export type SeniorityLevel = z.infer<typeof SeniorityLevelSchema>

export const GitHubAnalysisResultSchema = z.object({
	username: z.string().min(1),
	languageBreakdown: z.array(LanguageBreakdownSchema),
	primaryLanguages: z.array(z.string()),
	totalStars: z.number().nonnegative(),
	totalForks: z.number().nonnegative(),
	totalReposAnalyzed: z.number().nonnegative(),
	estimatedTotalCommits: z.number().nonnegative(),
	detectedFrameworks: z.array(z.string()),
	repoImpactScore: z.number().min(0).max(100),
	activityScore: z.number().min(0).max(100),
	calibratedSeniority: SeniorityLevelSchema,
	codingProficiencyConfidence: z.number().min(0).max(1),
	strengths: z.array(z.string()),
	observations: z.array(z.string()),
	recommendedFocusAreas: z.array(z.string())
})

export type GitHubAnalysisResult = z.infer<typeof GitHubAnalysisResultSchema>

export interface GitHubCalibrationResult {
	updatedNodes: number
	evidenceAdded: number
}

const FRAMEWORK_TOPIC_MAP: Record<string, string> = {
	'react': 'React',
	'reactjs': 'React',
	'nextjs': 'Next.js',
	'next.js': 'Next.js',
	'vue': 'Vue.js',
	'angular': 'Angular',
	'svelte': 'Svelte',
	'nodejs': 'Node.js',
	'node': 'Node.js',
	'express': 'Express',
	'fastify': 'Fastify',
	'nestjs': 'NestJS',
	'graphql': 'GraphQL',
	'tailwind': 'Tailwind CSS',
	'tailwindcss': 'Tailwind CSS',
	'zustand': 'Zustand',
	'redux': 'Redux Toolkit',
	'docker': 'Docker',
	'kubernetes': 'Kubernetes',
	'k8s': 'Kubernetes',
	'postgres': 'PostgreSQL',
	'postgresql': 'PostgreSQL',
	'supabase': 'Supabase',
	'firebase': 'Firebase',
	'prisma': 'Prisma',
	'vitest': 'Vitest',
	'jest': 'Jest',
	'playwright': 'Playwright',
	'crdt': 'CRDT',
	'webassembly': 'WebAssembly',
	'wasm': 'WebAssembly',
	'websockets': 'WebSockets',
	'gis': 'PostGIS'
}

export class GitHubAnalyzerSkill {
	public analyze(rawProfile: GitHubProfileDataInput): GitHubAnalysisResult {
		const profile = GitHubProfileDataSchema.parse(rawProfile)

		// 1. Language Aggregation
		const languageBytes: Record<string, number> = {}
		let totalBytes = 0
		let totalStars = 0
		let totalForks = 0
		let totalCommits = profile.totalCommits ?? 0
		const detectedFrameworkSet = new Set<string>()

		for (const repo of profile.repos) {
			totalStars += repo.stars
			totalForks += repo.forks
			if (repo.commitCount) {
				totalCommits += repo.commitCount
			}

			// Aggregate language bytes
			for (const [lang, bytes] of Object.entries(repo.languages)) {
				languageBytes[lang] = (languageBytes[lang] ?? 0) + bytes
				totalBytes += bytes
			}

			// Check repo topics for frameworks
			for (const topic of repo.topics) {
				const lowerTopic = topic.toLowerCase()
				if (FRAMEWORK_TOPIC_MAP[lowerTopic]) {
					detectedFrameworkSet.add(FRAMEWORK_TOPIC_MAP[lowerTopic]!)
				}
			}

			// Check repo description & name
			const textToCheck = `${repo.name} ${repo.description ?? ''}`.toLowerCase()
			for (const [key, canonical] of Object.entries(FRAMEWORK_TOPIC_MAP)) {
				if (textToCheck.includes(key)) {
					detectedFrameworkSet.add(canonical)
				}
			}
		}

		// Calculate language breakdowns
		const languageBreakdown: LanguageBreakdown[] = Object.entries(languageBytes)
			.map(([language, byteCount]) => ({
				language,
				byteCount,
				percentage: totalBytes > 0 ? Number(((byteCount / totalBytes) * 100).toFixed(1)) : 0
			}))
			.sort((a, b) => b.byteCount - a.byteCount)

		const primaryLanguages = languageBreakdown
			.filter((l) => l.percentage >= 10 || l === languageBreakdown[0])
			.map((l) => l.language)

		// 2. Repo Impact Score (0-100)
		const effectiveStars = Math.max(totalStars, profile.totalStars)
		const starScore = Math.min(50, effectiveStars * 0.15)
		const forkScore = Math.min(25, totalForks * 0.5)
		const followerScore = Math.min(25, profile.followers * 0.2)
		const repoImpactScore = Math.min(100, Math.round(starScore + forkScore + followerScore))

		// 3. Activity Score (0-100)
		const repoCountScore = Math.min(30, profile.publicReposCount * 1.5)
		const commitScore = Math.min(50, (totalCommits / 20))
		const recentActivityScore = profile.repos.some((r) => r.lastPushedAt && new Date(r.lastPushedAt).getFullYear() >= 2024) ? 20 : 10
		const activityScore = Math.min(100, Math.round(repoCountScore + commitScore + recentActivityScore))

		// 4. Calibrate Seniority
		let calibratedSeniority: SeniorityLevel = 'mid'
		let confidence = 0.70

		if (repoImpactScore > 70 && activityScore > 75 && primaryLanguages.length >= 2) {
			calibratedSeniority = 'staff'
			confidence = 0.92
		} else if (repoImpactScore > 40 || activityScore > 50 || effectiveStars > 100) {
			calibratedSeniority = 'senior'
			confidence = 0.84
		} else if (activityScore < 30 && effectiveStars < 10) {
			calibratedSeniority = 'junior'
			confidence = 0.65
		}

		// 5. Strengths & Observations
		const strengths: string[] = []
		const observations: string[] = []
		const recommendedFocusAreas: string[] = []

		if (effectiveStars > 50) {
			strengths.push(`Strong open-source validation with ${effectiveStars}+ GitHub stars across repositories.`)
		}
		if (primaryLanguages.includes('TypeScript') || primaryLanguages.includes('JavaScript')) {
			strengths.push('Extensive production TypeScript/JavaScript codebase footprint with modular architecture.')
		}
		if (detectedFrameworkSet.has('React') && detectedFrameworkSet.has('Next.js')) {
			strengths.push('Demonstrated mastery of modern React/Next.js ecosystem and state management.')
		}
		if (detectedFrameworkSet.has('WebSockets') || detectedFrameworkSet.has('CRDT')) {
			strengths.push('Deep hands-on experience building real-time distributed collaborative applications.')
		}

		observations.push(`Analyzed ${profile.repos.length} repositories totaling ${totalBytes.toLocaleString()} bytes of code.`)
		observations.push(`Primary language distribution dominated by ${primaryLanguages.join(', ')}.`)

		if (!detectedFrameworkSet.has('Docker') && !detectedFrameworkSet.has('Kubernetes')) {
			recommendedFocusAreas.push('Containerization & Cloud Infrastructure (Docker, Kubernetes)')
		}
		if (repoImpactScore < 50) {
			recommendedFocusAreas.push('System Design architecture defensibility and scaling trade-offs')
		}

		return GitHubAnalysisResultSchema.parse({
			username: profile.username,
			languageBreakdown,
			primaryLanguages,
			totalStars: effectiveStars,
			totalForks,
			totalReposAnalyzed: profile.repos.length,
			estimatedTotalCommits: totalCommits,
			detectedFrameworks: Array.from(detectedFrameworkSet),
			repoImpactScore,
			activityScore,
			calibratedSeniority,
			codingProficiencyConfidence: Number(confidence.toFixed(2)),
			strengths,
			observations,
			recommendedFocusAreas
		})
	}

	public calibrateKnowledgeGraph(graph: KnowledgeGraph, analysis: GitHubAnalysisResult): GitHubCalibrationResult {
		let updatedNodes = 0
		let evidenceAdded = 0

		// Update or reinforce primary languages in KnowledgeGraph
		for (const lang of analysis.languageBreakdown) {
			const skillId = `skill-${lang.language.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
			const existingNode = graph.getNode(skillId)

			const evidence = `GitHub: ${Math.round(lang.byteCount / 1000)}KB code across repos (${lang.percentage}% of analyzed footprint)`
			const boostedScore = Math.min(0.95, (existingNode?.confidenceScore ?? 0.5) + (lang.percentage > 30 ? 0.2 : 0.1))

			if (existingNode) {
				const updatedStrengths = [...existingNode.strengths]
				if (!updatedStrengths.includes(evidence)) {
					updatedStrengths.push(evidence)
					evidenceAdded++
				}

				graph.updateNode(skillId, {
					confidenceScore: Number(boostedScore.toFixed(2)),
					masteryTier: scoreToMasteryTier(boostedScore),
					evidenceCount: existingNode.evidenceCount + 1,
					strengths: updatedStrengths,
					lastEvaluatedAt: new Date().toISOString()
				})
				updatedNodes++
			} else if (lang.percentage > 15) {
				graph.addNode({
					id: skillId,
					type: 'skill',
					label: lang.language,
					masteryTier: scoreToMasteryTier(boostedScore),
					confidenceScore: Number(boostedScore.toFixed(2)),
					evidenceCount: 1,
					lastEvaluatedAt: new Date().toISOString(),
					strengths: [evidence],
					weaknesses: [],
					metadata: {
						source: 'github-analyzer',
						byteCount: lang.byteCount
					}
				})
				updatedNodes++
				evidenceAdded++
			}
		}

		// Update detected frameworks
		for (const framework of analysis.detectedFrameworks) {
			const skillId = `skill-${framework.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
			const existingNode = graph.getNode(skillId)
			const evidence = `GitHub: Detected in repository stack/topics for user @${analysis.username}`

			if (existingNode) {
				const updatedStrengths = [...existingNode.strengths]
				if (!updatedStrengths.includes(evidence)) {
					updatedStrengths.push(evidence)
					evidenceAdded++
				}

				const boostedScore = Math.min(0.95, existingNode.confidenceScore + 0.1)
				graph.updateNode(skillId, {
					confidenceScore: Number(boostedScore.toFixed(2)),
					masteryTier: scoreToMasteryTier(boostedScore),
					evidenceCount: existingNode.evidenceCount + 1,
					strengths: updatedStrengths,
					lastEvaluatedAt: new Date().toISOString()
				})
				updatedNodes++
			}
		}

		return { updatedNodes, evidenceAdded }
	}
}
