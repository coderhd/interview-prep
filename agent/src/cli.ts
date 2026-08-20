import * as readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import * as path from 'node:path'
import { MasterInterviewOrchestrator, type QuizEvaluationResult } from './orchestrator/master-orchestrator.js'
import type { GitHubProfileDataInput } from './skills/github-analyzer.skill.js'

const SAMPLE_RESUME_TEXT = `
# Harsh Dave - Senior / Staff Full Stack & Frontend Engineer
Email: harsh@example.com | Phone: +1-555-0199 | Location: San Francisco, CA

## Summary
Experienced Senior Full Stack Engineer with 7+ years of experience architecting high-scale distributed systems, React 19 web applications, CRDT realtime synchronization, and AI agent workflows.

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

## Education
Bachelor of Technology in Computer Science, 2019
`

const SAMPLE_GITHUB_DATA: GitHubProfileDataInput = {
	username: 'harshdave',
	name: 'Harsh Dave',
	bio: 'Senior Full Stack & Frontend Architect | Distributed Systems & AI',
	publicReposCount: 28,
	followers: 120,
	totalStars: 340,
	totalCommits: 1450,
	repos: [
		{
			name: 'lekhan-crdt',
			description: 'Real-time collaborative document editor with CRDT and WebSockets',
			stars: 180,
			forks: 25,
			primaryLanguage: 'TypeScript',
			languages: { TypeScript: 85000, JavaScript: 15000, CSS: 5000 },
			topics: ['crdt', 'websockets', 'react', 'nodejs'],
			lastPushedAt: '2025-06-15'
		},
		{
			name: 'diypc-wasm',
			description: 'PC builder compatibility engine in Rust WebAssembly and Next.js',
			stars: 120,
			forks: 18,
			primaryLanguage: 'TypeScript',
			languages: { TypeScript: 60000, Rust: 40000 },
			topics: ['nextjs', 'webassembly', 'tailwind', 'wasm'],
			lastPushedAt: '2025-08-10'
		},
		{
			name: 'interview-prep-vault',
			description: 'Production interview prep vault and multi-agent interview buddy',
			stars: 40,
			forks: 8,
			primaryLanguage: 'TypeScript',
			languages: { TypeScript: 95000 },
			topics: ['agent', 'vitest', 'zod', 'openai', 'gemini'],
			lastPushedAt: '2026-08-20'
		}
	]
}

function printHeader(): void {
	console.log('\n' + '='.repeat(78))
	console.log('  🧠 AUTONOMOUS MULTI-AGENT INTERVIEW BUDDY & PREP VAULT ENGINE')
	console.log('  Orchestrator-Specialist Architecture | A2A | A2UI | AGUI | Knowledge Graph')
	console.log('='.repeat(78) + '\n')
}

async function runEndToEndSimulation(orchestrator: MasterInterviewOrchestrator, targetDir: string): Promise<void> {
	console.log('🚀 [Stage 1/4] Ingesting candidate resume and calibrating GitHub footprint...')
	const ingestResult = await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT, SAMPLE_GITHUB_DATA)
	console.log(`   ✅ Ingested: ${ingestResult.profile.candidateName}`)
	console.log(`   ✅ Extracted ${ingestResult.profile.skills.length} skills, ${ingestResult.profile.experience.length} work experiences, and ${ingestResult.profile.projects.length} projects.`)
	console.log(`   ✅ GitHub: Calibrated seniority to '${ingestResult.githubAnalysis?.calibratedSeniority.toUpperCase()}' with impact score ${ingestResult.githubAnalysis?.repoImpactScore}/100.`)

	console.log('\n🔍 [Stage 2/4] Executing multi-domain diagnostic assessment probing...')
	const quizzes = await orchestrator.getDiagnosticQuizzes()
	let totalAnswered = 0
	let totalCorrect = 0

	for (const [domain, domainQuizzes] of Object.entries(quizzes)) {
		console.log(`\n   🔹 Probing Domain: [${domain}]`)
		for (const q of domainQuizzes.slice(0, 1)) {
			const correctOption = q.options.find(opt => opt.isCorrect)
			const res = await orchestrator.submitQuizAnswer(q.questionId, correctOption ? correctOption.id : q.options[0]?.id ?? '')
			totalAnswered++
			const evalData = res.data as QuizEvaluationResult | undefined
			if (evalData?.isCorrect) {
				totalCorrect++
			}
			console.log(`      • Quiz: "${q.question.slice(0, 60)}..."`)
			console.log(`        Result: ${evalData?.isCorrect ? '✅ 100/100 (CORRECT)' : '❌ REVIEW'}`)
		}
	}

	console.log(`\n   ✅ Diagnostic Probing Complete: ${totalCorrect}/${totalAnswered} questions answered with high technical precision.`)

	console.log('\n💻 [Stage 3/4] Live Coding Challenge & System Design STAR Evaluation...')
	const codeResult = await orchestrator.submitCodeChallenge(
		'drill-fe-debounce',
		`function useDebouncedValue(value, delayMs) {
	let timerId = null
	return value
}`,
		'typescript'
	)
	console.log(`   ✅ Coding Challenge (drill-fe-debounce): Score ${codeResult.totalScore}/100 (${codeResult.status.toUpperCase()})`)

	const sysDesignResult = await orchestrator.submitSystemDesignAnswer(
		'Design a real-time collaborative document synchronization system handling 5k concurrent users',
		`Situation: Real-time collaborative document editor with 5,000 active concurrent connections.
Requirements: Sub-50ms latency SLA, zero document loss, conflict-free state convergence.
Architecture: Decoupled API gateway, Node.js WebSockets cluster with Redis Pub/Sub for presence broadcasting.
Data Model: CRDT state vector (LWW-Element-Set) stored in PostgreSQL with PgBouncer connection pooling.
Fault Tolerance: Heartbeat ping-pong monitoring, exponential backoff reconnection, and read replicas for dashboard reads.`
	)
	console.log(`   ✅ System Design Rubric Grading: Score ${sysDesignResult.totalScore}/100 (${sysDesignResult.passed ? 'PASSED' : 'NEEDS IMPROVEMENT'})`)

	console.log('\n📊 [Stage 4/4] Gap Analysis & Personalized Study Vault Generation...')
	const gaps = orchestrator.evaluateKnowledgeGaps('Staff Full Stack Engineer', 0.8)
	console.log(`   ✅ Identified ${gaps.length} targeted priority improvement areas:`)
	for (const gap of gaps.slice(0, 3)) {
		console.log(`      • ${gap.skillLabel}: Current ${(gap.currentScore * 100).toFixed(0)}% -> Target ${(gap.targetScore * 100).toFixed(0)}% (Priority: ${gap.priority.toUpperCase()})`)
	}

	const vaultResult = await orchestrator.generatePersonalizedPrepVault({
		targetDirectory: targetDir,
		daysUntilInterview: 14,
		dailyStudyHours: 3,
		targetCompany: 'Target Top-Tier Tech Company'
	})

	console.log(`\n🎉 Study Vault Successfully Generated!`)
	console.log(`   📁 Vault ID: ${vaultResult.vault.vaultId}`)
	console.log(`   📈 Overall Readiness Score: ${vaultResult.vault.overallReadinessScore}/100`)
	console.log(`   📄 Exported Files (${vaultResult.exportedPaths.length}):`)
	for (const p of vaultResult.exportedPaths) {
		console.log(`      - ${path.basename(p)} (${p})`)
	}
}

export async function main(): Promise<void> {
	printHeader()

	const rl = readline.createInterface({ input, output })
	const orchestrator = new MasterInterviewOrchestrator()
	orchestrator.initialize()

	try {
		let choice = '1'
		if (process.argv.includes('--demo') || process.argv.includes('-d')) {
			choice = '1'
		} else if (process.argv.includes('--quiz') || process.argv.includes('-q')) {
			choice = '2'
		} else if (process.argv.includes('--vault') || process.argv.includes('-v')) {
			choice = '3'
		} else if (process.argv.includes('--exit')) {
			choice = '4'
		} else if (process.stdin.isTTY) {
			console.log('Select execution mode:')
			console.log('  [1] Run Full Automated End-to-End Simulation (Harsh Dave Sample Profile)')
			console.log('  [2] Interactive Diagnostic Quiz Session')
			console.log('  [3] Generate Personalized Study Vault from Sample')
			console.log('  [4] Exit')

			choice = (await rl.question('\nEnter option (1-4) [default: 1]: ')).trim() || '1'
		} else {
			choice = '1'
		}

		if (choice === '1') {
			const targetDir = path.resolve(process.cwd(), 'output-vault')
			await runEndToEndSimulation(orchestrator, targetDir)
		} else if (choice === '2') {
			console.log('\n--- Interactive Diagnostic Quiz ---')
			await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)
			const quizzes = await orchestrator.getDiagnosticQuizzes()
			const feQuizzes = quizzes['domain-frontend']

			if (feQuizzes && feQuizzes.length > 0) {
				const q = feQuizzes[0]!
				console.log(`\nQuestion: ${q.question}\n`)
				for (const opt of q.options) {
					console.log(`  [${opt.id}] ${opt.text}`)
				}

				const ans = (await rl.question('\nYour choice (e.g. opt-b): ')).trim()
				const evalRes = await orchestrator.submitQuizAnswer(q.questionId, ans)
				const evalData = evalRes.data as QuizEvaluationResult | undefined
				console.log(`\nResult: ${evalData?.isCorrect ? '✅ CORRECT' : '❌ INCORRECT'}`)
				console.log(`Explanation: ${evalData?.explanation ?? ''}`)
			}
		} else if (choice === '3') {
			const targetDir = path.resolve(process.cwd(), 'output-vault')
			await orchestrator.ingestCandidateProfile(SAMPLE_RESUME_TEXT)
			const vaultRes = await orchestrator.generatePersonalizedPrepVault({
				targetDirectory: targetDir,
				daysUntilInterview: 14
			})
			console.log(`\nGenerated ${vaultRes.exportedPaths.length} vault files in ${targetDir}`)
		} else {
			console.log('Exiting Interview Buddy CLI.')
		}
	} catch (err) {
		console.error('Error during execution:', err)
	} finally {
		orchestrator.shutdown()
		rl.close()
	}
}

// Auto-run if executed directly via CLI
if (process.argv[1]?.endsWith('cli.ts') || process.argv[1]?.endsWith('cli.js')) {
	main().catch((err) => {
		console.error('Fatal CLI Error:', err)
		process.exit(1)
	})
}
