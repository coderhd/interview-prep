import { describe, it, expect, beforeEach } from 'vitest'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import * as os from 'node:os'
import { KnowledgeGraph } from '../src/memory/knowledge-graph.js'
import {
	ResumeParserSkill,
	ParsedResumeSchema,
	type ParsedResumeInput
} from '../src/skills/resume-parser.skill.js'
import {
	GitHubAnalyzerSkill,
	GitHubAnalysisResultSchema,
	type GitHubProfileDataInput
} from '../src/skills/github-analyzer.skill.js'
import {
	CodeEvaluatorSkill,
	CodeEvaluationResultSchema,
	type CodeSubmissionInput
} from '../src/skills/code-evaluator.skill.js'
import {
	RubricGraderSkill,
	RubricGradingResultSchema,
	type GradingSubmissionInput
} from '../src/skills/rubric-grader.skill.js'
import {
	VaultGeneratorSkill,
	StudyVaultSchema,
	type VaultGenerationInputRaw
} from '../src/skills/vault-generator.skill.js'

describe('Agent Skills Toolkit', () => {
	let knowledgeGraph: KnowledgeGraph

	beforeEach(() => {
		knowledgeGraph = new KnowledgeGraph()
	})

	describe('ResumeParserSkill', () => {
		const resumeParser = new ResumeParserSkill()

		const sampleResumeText = `
# Harsh Dave - Staff Frontend & Full Stack Engineer
Email: harsh@example.com | Phone: +1-555-0199 | Location: San Francisco, CA

## Summary
Experienced Senior Full Stack Engineer with 7+ years of experience architecting high-scale distributed systems, React web applications, and AI agent workflows.

## Technical Skills
- Frontend: React, Next.js, TypeScript, Zustand, Redux Toolkit, Tailwind CSS, WebSockets, Framer Motion
- Backend: Node.js, Express, PostgreSQL, Supabase, Firebase, Docker, GCP, GraphQL, REST APIs
- AI & LLM: OpenAI APIs, Gemini, Ollama, Vercel AI SDK, LangChain
- Core CS: Algorithms, Data Structures, System Design, Distributed Systems

## Work Experience
### Senior Software Engineer | American Express (AmEx)
Jan 2022 - Present
- Architected enterprise merchant dashboard handling 100k+ daily active users and 10M+ daily transactions.
- Reduced API response latency by 45% using Postgres read replicas and Redis caching layer.
- Migrated legacy monolithic frontend to Next.js App Router with React Server Components, improving First Contentful Paint by 60%.

### Full Stack Developer | Convertcart
Jun 2019 - Dec 2021
- Built real-time analytics pipeline using WebSockets and Node.js microservices processing 50k events/sec.
- Implemented automated A/B testing suite increasing client conversion rate by 18%.

## Key Projects
### Lekhan - Real-Time Collaborative Document Editor
- Developed collaborative editor with CRDT-based synchronization, WebSockets, and optimistic concurrency.
- Scaled to 5k concurrent document edits with zero document corruption.
- Tech stack: React, TypeScript, Node.js, WebSockets, PostgreSQL, Docker.

### DIYPC - Custom PC Builder & Compatibility Engine
- Created interactive component compatibility matrix and 3D PC builder preview.
- Reduced configuration validation time from 1.2s to 80ms using WebAssembly.
- Tech stack: Next.js, TypeScript, Tailwind CSS, WebAssembly, Supabase.

### VahanSaathi - Telematics & Fleet Monitoring Platform
- Real-time GPS and OBD-II vehicle tracking dashboard with geospatial indexing.
- Handled telemetry ingest for 12,000 active vehicles with sub-200ms latency.
- Tech stack: React Native, Node.js, PostgreSQL, PostGIS, GCP.

## Education
Bachelor of Technology in Computer Science, 2019
`

		it('should parse freeform resume text into structured profile matching schema', () => {
			const parsed = resumeParser.parseText(sampleResumeText)

			expect(parsed).toBeDefined()
			expect(parsed.candidateName).toBe('Harsh Dave')
			expect(parsed.email).toBe('harsh@example.com')
			expect(parsed.skills.length).toBeGreaterThan(5)

			const reactSkill = parsed.skills.find((s) => s.name.toLowerCase() === 'react')
			expect(reactSkill).toBeDefined()
			expect(reactSkill?.category).toBe('Frontend')

			const nodeSkill = parsed.skills.find((s) => s.name.toLowerCase() === 'node.js')
			expect(nodeSkill).toBeDefined()

			expect(parsed.projects.length).toBeGreaterThanOrEqual(3)
			const lekhanProject = parsed.projects.find((p) => p.name.includes('Lekhan'))
			expect(lekhanProject).toBeDefined()
			expect(lekhanProject?.techStack).toContain('React')
			expect(lekhanProject?.techStack).toContain('WebSockets')

			expect(parsed.experience.length).toBeGreaterThanOrEqual(2)
			const amexExp = parsed.experience.find((e) => e.company.includes('American Express') || e.company.includes('AmEx'))
			expect(amexExp).toBeDefined()

			expect(parsed.extractedMetrics.length).toBeGreaterThan(0)
			expect(ParsedResumeSchema.safeParse(parsed).success).toBe(true)
		})

		it('should parse structured profile input directly', () => {
			const structuredInput: ParsedResumeInput = {
				candidateName: 'Jane Doe',
				email: 'jane@example.com',
				skills: [
					{ name: 'TypeScript', category: 'Frontend', level: 'expert', yearsOfExperience: 5 },
					{ name: 'PostgreSQL', category: 'Backend', level: 'proficient', yearsOfExperience: 4 }
				],
				projects: [
					{
						name: 'Lekhan Clone',
						description: 'Real-time collaborative workspace',
						techStack: ['TypeScript', 'Node.js', 'PostgreSQL'],
						highlights: ['Built CRDT sync layer'],
						metrics: ['Supported 1k concurrent connections']
					}
				],
				experience: [],
				education: [],
				extractedMetrics: []
			}

			const parsed = resumeParser.parseStructured(structuredInput)
			expect(parsed.candidateName).toBe('Jane Doe')
			expect(parsed.skills).toHaveLength(2)
			expect(ParsedResumeSchema.safeParse(parsed).success).toBe(true)
		})

		it('should populate KnowledgeGraph with domain, skill, and candidate nodes and edges', () => {
			const parsed = resumeParser.parseText(sampleResumeText)
			const result = resumeParser.populateKnowledgeGraph(knowledgeGraph, parsed)

			expect(result.nodesAdded).toBeGreaterThan(0)
			expect(result.edgesAdded).toBeGreaterThan(0)

			const allNodes = knowledgeGraph.getAllNodes()
			const domainNodes = allNodes.filter((n) => n.type === 'domain')
			const skillNodes = allNodes.filter((n) => n.type === 'skill')
			const candidateNodes = allNodes.filter((n) => n.type === 'candidate')

			expect(domainNodes.length).toBeGreaterThan(0)
			expect(skillNodes.length).toBeGreaterThan(5)
			expect(candidateNodes.length).toBe(1)

			const tsNode = skillNodes.find((n) => n.label.toLowerCase() === 'typescript')
			expect(tsNode).toBeDefined()
			expect(tsNode?.confidenceScore).toBeGreaterThan(0)
			expect(tsNode?.strengths.length).toBeGreaterThan(0)

			const allEdges = knowledgeGraph.getAllEdges()
			const containsEdges = allEdges.filter((e) => e.relationship === 'CONTAINS')
			const demonstratesEdges = allEdges.filter((e) => e.relationship === 'DEMONSTRATES')

			expect(containsEdges.length).toBeGreaterThan(0)
			expect(demonstratesEdges.length).toBeGreaterThan(0)
		})
	})

	describe('GitHubAnalyzerSkill', () => {
		const githubAnalyzer = new GitHubAnalyzerSkill()

		const sampleProfileData: GitHubProfileDataInput = {
			username: 'harshdave',
			name: 'Harsh Dave',
			bio: 'Senior Full Stack Engineer & Open Source Contributor',
			publicReposCount: 24,
			followers: 180,
			totalStars: 420,
			totalCommits: 1450,
			repos: [
				{
					name: 'lekhan-editor',
					description: 'Real-time collaborative markdown editor with CRDT and WebSockets',
					stars: 210,
					forks: 34,
					primaryLanguage: 'TypeScript',
					languages: {
						TypeScript: 125000,
						CSS: 15000,
						HTML: 5000
					},
					commitCount: 240,
					topics: ['react', 'crdt', 'websockets', 'nextjs', 'typescript']
				},
				{
					name: 'diypc-builder',
					description: 'PC compatibility engine with WebAssembly constraint solver',
					stars: 145,
					forks: 18,
					primaryLanguage: 'TypeScript',
					languages: {
						TypeScript: 95000,
						Rust: 35000,
						Tailwind: 8000
					},
					commitCount: 180,
					topics: ['nextjs', 'webassembly', 'tailwind', 'zustand']
				},
				{
					name: 'vahansaathi-core',
					description: 'High throughput telemetry ingestion engine with PostgreSQL PostGIS',
					stars: 65,
					forks: 12,
					primaryLanguage: 'Node.js',
					languages: {
						TypeScript: 80000,
						JavaScript: 20000,
						SQL: 15000
					},
					commitCount: 310,
					topics: ['nodejs', 'postgresql', 'docker', 'gis']
				}
			]
		}

		it('should analyze GitHub profile data and calculate language breakdowns, impact and seniority', () => {
			const analysis = githubAnalyzer.analyze(sampleProfileData)

			expect(GitHubAnalysisResultSchema.safeParse(analysis).success).toBe(true)
			expect(analysis.username).toBe('harshdave')
			expect(analysis.totalStars).toBe(420)
			expect(analysis.languageBreakdown.length).toBeGreaterThanOrEqual(3)

			const topLang = analysis.languageBreakdown[0]
			expect(topLang?.language).toBe('TypeScript')
			expect(topLang?.percentage).toBeGreaterThan(60)

			expect(analysis.primaryLanguages).toContain('TypeScript')
			expect(analysis.detectedFrameworks).toContain('React')
			expect(analysis.detectedFrameworks).toContain('Next.js')

			expect(analysis.repoImpactScore).toBeGreaterThan(50)
			expect(analysis.activityScore).toBeGreaterThan(50)
			expect(['mid', 'senior', 'staff']).toContain(analysis.calibratedSeniority)
			expect(analysis.codingProficiencyConfidence).toBeGreaterThan(0.7)
			expect(analysis.strengths.length).toBeGreaterThan(0)
		})

		it('should calibrate KnowledgeGraph with GitHub evidence and boost confidence', () => {
			knowledgeGraph.addNode({
				id: 'skill-typescript',
				type: 'skill',
				label: 'TypeScript',
				masteryTier: 'competent',
				confidenceScore: 0.5,
				evidenceCount: 1,
				lastEvaluatedAt: null,
				strengths: ['Resume claim'],
				weaknesses: [],
				metadata: {}
			})

			const analysis = githubAnalyzer.analyze(sampleProfileData)
			const calibration = githubAnalyzer.calibrateKnowledgeGraph(knowledgeGraph, analysis)

			expect(calibration.updatedNodes).toBeGreaterThan(0)
			expect(calibration.evidenceAdded).toBeGreaterThan(0)

			const tsNode = knowledgeGraph.getNode('skill-typescript')
			expect(tsNode).toBeDefined()
			expect(tsNode?.confidenceScore).toBeGreaterThan(0.5)
			expect(tsNode?.evidenceCount).toBeGreaterThan(1)
			expect(tsNode?.strengths.some((s) => s.includes('GitHub'))).toBe(true)
		})
	})

	describe('CodeEvaluatorSkill', () => {
		const codeEvaluator = new CodeEvaluatorSkill()

		it('should correctly validate JavaScript/TypeScript code syntax', () => {
			const validCode = `
				function twoSum(nums: number[], target: number): number[] {
					const map = new Map<number, number>();
					for (let i = 0; i < nums.length; i++) {
						const complement = target - nums[i];
						if (map.has(complement)) {
							return [map.get(complement)!, i];
						}
						map.set(nums[i], i);
					}
					return [];
				}
			`
			const validResult = codeEvaluator.validateSyntax(validCode, 'typescript')
			expect(validResult.isValid).toBe(true)
			expect(validResult.errors).toHaveLength(0)

			const invalidCode = `
				function brokenCode(nums) {
					if (nums.length > 0 {
						return nums[0];
				}
			`
			const invalidResult = codeEvaluator.validateSyntax(invalidCode, 'javascript')
			expect(invalidResult.isValid).toBe(false)
			expect(invalidResult.errors.length).toBeGreaterThan(0)
		})

		it('should evaluate time and space complexity heuristics', () => {
			const linearCode = `
				function findMax(nums) {
					let max = nums[0];
					for (let i = 1; i < nums.length; i++) {
						if (nums[i] > max) max = nums[i];
					}
					return max;
				}
			`
			const linearComplexity = codeEvaluator.evaluateComplexity(linearCode, 'O(N)', 'O(1)')
			expect(linearComplexity.estimatedTimeComplexity).toBe('O(N)')
			expect(linearComplexity.timeComplexityMatch).toBe(true)
			expect(linearComplexity.estimatedSpaceComplexity).toBe('O(1)')

			const quadraticCode = `
				function bubbleSort(arr) {
					for (let i = 0; i < arr.length; i++) {
						for (let j = 0; j < arr.length - i - 1; j++) {
							if (arr[j] > arr[j + 1]) {
								let temp = arr[j];
								arr[j] = arr[j + 1];
								arr[j + 1] = temp;
							}
						}
					}
					return arr;
				}
			`
			const quadComplexity = codeEvaluator.evaluateComplexity(quadraticCode, 'O(N^2)', 'O(1)')
			expect(quadComplexity.estimatedTimeComplexity).toBe('O(N^2)')
			expect(quadComplexity.timeComplexityMatch).toBe(true)
		})

		it('should evaluate a complete code submission against test cases and edge cases', () => {
			const submission: CodeSubmissionInput = {
				submissionId: 'sub-two-sum-01',
				language: 'typescript',
				problemTitle: 'Two Sum',
				functionName: 'twoSum',
				code: `
					function twoSum(nums, target) {
						const map = new Map();
						for (let i = 0; i < nums.length; i++) {
							const comp = target - nums[i];
							if (map.has(comp)) {
								return [map.get(comp), i];
							}
							map.set(nums[i], i);
						}
						return [];
					}
				`,
				testCases: [
					{
						id: 'tc-1',
						name: 'Standard positive array',
						input: [[2, 7, 11, 15], 9],
						expected: [0, 1]
					},
					{
						id: 'tc-2',
						name: 'Duplicates summing to target',
						input: [[3, 3], 6],
						expected: [0, 1],
						isEdgeCase: true
					},
					{
						id: 'tc-3',
						name: 'Negative numbers',
						input: [[-1, -2, -3, -4, -5], -8],
						expected: [2, 4],
						isEdgeCase: true
					}
				],
				expectedTimeComplexity: 'O(N)',
				expectedSpaceComplexity: 'O(N)'
			}

			const result = codeEvaluator.evaluate(submission)

			expect(CodeEvaluationResultSchema.safeParse(result).success).toBe(true)
			expect(result.status).toBe('passed')
			expect(result.totalScore).toBeGreaterThanOrEqual(90)
			expect(result.testCasesTotal).toBe(3)
			expect(result.testCasesPassed).toBe(3)
			expect(result.edgeCasesTotal).toBe(2)
			expect(result.edgeCasesPassed).toBe(2)
			expect(result.syntaxValid).toBe(true)
			expect(result.complexity.timeComplexityMatch).toBe(true)
		})
	})

	describe('RubricGraderSkill', () => {
		const rubricGrader = new RubricGraderSkill()

		it('should grade a System Design interview response against standard rubric', () => {
			const submission: GradingSubmissionInput = {
				submissionId: 'eval-sysdesign-01',
				category: 'system-design',
				question: 'Design a distributed rate limiter for American Express payment gateway handling 100k req/s.',
				candidateAnswer: `
To design a distributed rate limiter handling 100k requests per second:
1. Requirements & Scale:
- Functional: Limit requests per merchant API key (e.g. 1000 req/min).
- Non-functional: Latency overhead < 5ms, high availability (fail open with alert), atomic rate counting.
- Throughput: 100,000 req/s, 10M active merchants.

2. Architecture:
- API Gateway / Reverse Proxy (Envoy / Kong) intercepts requests.
- Distributed Token Bucket algorithm using Redis with Redis Cluster and Lua scripts for atomic decrement and timestamp checks.
- Local in-memory sliding window cache on gateway nodes to absorb 80% of read traffic and reduce Redis roundtrips.

3. Fault Tolerance & Trade-offs:
- If Redis Cluster is unreachable, fallback to local node memory token bucket (fail open mode with degraded limits).
- Sharding Redis keys by hash(merchant_id) across 16 Redis shards to prevent single-node hotspotting.
- Asynchronous metrics emission via Kafka / PubSub to prevent logging latency on the critical payment path.
				`,
				targetRole: 'Senior Full Stack Engineer'
			}

			const result = rubricGrader.grade(submission)

			expect(RubricGradingResultSchema.safeParse(result).success).toBe(true)
			expect(result.category).toBe('system-design')
			expect(result.totalScore).toBeGreaterThanOrEqual(75)
			expect(result.passed).toBe(true)
			expect(result.criterionScores.length).toBeGreaterThanOrEqual(4)
			expect(result.overallStrengths.length).toBeGreaterThan(0)
			expect(result.summaryFeedback).toBeDefined()
		})

		it('should grade a Behavioral STAR response against STAR rubric', () => {
			const submission: GradingSubmissionInput = {
				submissionId: 'eval-behavioral-01',
				category: 'behavioral',
				question: 'Tell me about a time you resolved a major production outage under pressure.',
				candidateAnswer: `
Situation: During Black Friday at Convertcart, our real-time analytics pipeline experienced backpressure cascades, causing WebSocket dropped events and 99th percentile latency spiking to 4.5s.
Task: As the lead engineer on call, I was responsible for mitigating the cascade, preventing data loss for 50+ enterprise e-commerce stores, and stabilizing throughput within 30 minutes.
Action: I immediately enabled rate limiting at the ingress proxy, isolated slow analytical consumers into dedicated queue partitions, and patched the Node.js event loop blocking query with batch streaming backpressure.
Result: Restored normal P99 latency to 45ms within 18 minutes with 0% data loss. Afterwards, I conducted a blameless post-mortem and added proactive circuit breakers to eliminate single points of failure.
				`
			}

			const result = rubricGrader.grade(submission)

			expect(RubricGradingResultSchema.safeParse(result).success).toBe(true)
			expect(result.category).toBe('behavioral')
			expect(result.totalScore).toBeGreaterThanOrEqual(80)
			expect(result.passed).toBe(true)
			expect(result.criterionScores.some((c) => c.criterionName.toLowerCase().includes('situation') || c.criterionName.toLowerCase().includes('star'))).toBe(true)
		})

		it('should update KnowledgeGraph with grading results', () => {
			const submission: GradingSubmissionInput = {
				category: 'domain-knowledge',
				question: 'Explain React Fiber reconciliation and concurrent lane prioritization.',
				candidateAnswer: 'React Fiber uses a linked list of work units. It separates render phase (interruptible) from commit phase (synchronous DOM mutations). Lanes provide 31-bit integer priority scheduling.'
			}

			const gradeResult = rubricGrader.grade(submission)
			const updatedNode = rubricGrader.recordResultInGraph(knowledgeGraph, 'skill-react', gradeResult)

			expect(updatedNode).toBeDefined()
			expect(updatedNode.id).toBe('skill-react')
			expect(updatedNode.evidenceCount).toBeGreaterThan(0)
		})
	})

	describe('VaultGeneratorSkill', () => {
		const vaultGenerator = new VaultGeneratorSkill()
		let tempDir: string

		beforeEach(async () => {
			tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-test-'))
		})

		it('should generate a complete personalized study vault with all 5 core files', async () => {
			const input: VaultGenerationInputRaw = {
				candidateName: 'Harsh Dave',
				targetRole: 'Staff Frontend & Full Stack Engineer',
				targetCompany: 'American Express',
				daysUntilInterview: 14,
				dailyStudyHours: 4,
				projects: ['AmEx', 'Lekhan', 'DIYPC', 'VahanSaathi', 'Convertcart'],
				knowledgeGaps: [
					{
						skillId: 'skill-react-fiber',
						skillLabel: 'React Fiber & Concurrent Features',
						currentScore: 0.55,
						targetScore: 0.85,
						gap: 0.3,
						priority: 'high',
						domain: 'Frontend'
					},
					{
						skillId: 'skill-distributed-systems',
						skillLabel: 'Distributed Rate Limiting & Consensus',
						currentScore: 0.60,
						targetScore: 0.90,
						gap: 0.3,
						priority: 'high',
						domain: 'System Design'
					},
					{
						skillId: 'skill-postgres-indexing',
						skillLabel: 'PostgreSQL Indexing & Query Plans',
						currentScore: 0.65,
						targetScore: 0.80,
						gap: 0.15,
						priority: 'medium',
						domain: 'Backend'
					}
				]
			}

			const vault = vaultGenerator.generateVault(input)

			expect(StudyVaultSchema.safeParse(vault).success).toBe(true)
			expect(vault.candidateName).toBe('Harsh Dave')
			expect(vault.targetRole).toBe('Staff Frontend & Full Stack Engineer')
			expect(vault.totalDays).toBe(14)
			expect(vault.files.length).toBeGreaterThanOrEqual(5)

			const filenames = vault.files.map((f) => f.filename)
			expect(filenames).toContain('01-day-by-day-study-plan.md')
			expect(filenames).toContain('02-weakness-drill-sheets.md')
			expect(filenames).toContain('03-curated-skill-deep-dives.md')
			expect(filenames).toContain('04-custom-star-stories.md')
			expect(filenames).toContain('05-readiness-summary.md')

			// Verify file contents
			const studyPlan = vault.files.find((f) => f.filename === '01-day-by-day-study-plan.md')
			expect(studyPlan?.content).toContain('Harsh Dave')
			expect(studyPlan?.content).toContain('Day 1')

			const starStories = vault.files.find((f) => f.filename === '04-custom-star-stories.md')
			expect(starStories?.content).toContain('Lekhan')
			expect(starStories?.content).toContain('AmEx')

			// Export to disk and verify files exist
			const createdPaths = await vaultGenerator.exportVaultToFiles(vault, tempDir)
			expect(createdPaths.length).toBe(vault.files.length)

			for (const filePath of createdPaths) {
				const stat = await fs.stat(filePath)
				expect(stat.isFile()).toBe(true)
				const content = await fs.readFile(filePath, 'utf-8')
				expect(content.length).toBeGreaterThan(50)
			}
		})
	})
})
