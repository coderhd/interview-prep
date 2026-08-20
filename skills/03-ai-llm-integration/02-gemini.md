# Google Gemini Deep Dive: Multimodal Architecture, 2M Context & Enterprise Context Caching

> **Domain**: AI & LLM Integration (`skills/03-ai-llm-integration/`)  
> **Priority Tier**: `Tier 2` (Core AI & Cloud Integration)  
> **Target Roles**: Senior AI Engineer, Senior Full Stack Developer, Multimodal AI Architect  
> **Resume Alignment**: *VahanSaathi* (Multimodal Vehicle Damage Inspection & Telemetry Analysis), *Lekhan* (Long-Context Document Synthesis & Multi-Turn Audio/Visual Canvas)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | Google Gen AI SDK (`@google/genai`), Native Multimodal Transformer, 2M Token Context Window, Explicit Context Caching |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) $\rightarrow$ Multimodal Systems Architect |
| **Runtime Environment** | Node.js (v20+ LTS), Google Cloud Run / Functions, Vertex AI & Gemini Developer API |
| **Key Directives** | Use File API / GCS URIs for large media, leverage explicit context caching for $\ge 32\text{k}$ tokens, calibrate safety thresholds, benchmark Flash vs Pro |

Google’s Gemini family (Gemini 1.5 Pro/Flash, Gemini 2.0 Flash, Gemini 2.5) represents a fundamental architectural shift from text-first LLMs patched with separate vision encoders to a **natively multimodal sparse Mixture-of-Experts (MoE) transformer**. Gemini processes text, audio, high-resolution video frames, and PDF pages within a single unified attention space spanning up to **2 million tokens**. 

Building enterprise-grade systems with Gemini requires mastering **explicit Context Caching** (reducing token costs by 75% on long context), **multimodal tokenization economics** (e.g. 258 tokens per standard image, 263 tokens/second for audio), **grounding with Google Search**, and **dynamic model routing between Pro (complex multi-hop reasoning) and Flash (sub-second high-throughput streaming)**.

---

## 2. Mental Model & Internal Architecture

### 2.1 Native Multimodal Tokenization & Sparse MoE Pipeline

Unlike legacy pipelines that pass images through an external CLIP encoder and feed embeddings as pseudo-words, Gemini natively tokenizes raw multimodal data directly into the core transformer architecture.

```mermaid
graph TD
    subgraph InputModality ["Multimodal Input Ingestion"]
        Text["Text & Code Strings"]
        Images["High-Res Images (PNG/JPEG)"]
        Audio["Audio Streams (WAV/MP3/AAC)"]
        Video["Video Feeds (MP4/WebM)"]
        PDFs["Scanned PDFs & Documents"]
    end

    subgraph NativeTokenizer ["Native Multimodal Tokenizer"]
        Text -->|Byte-Pair Encoding| TTokens["Text Tokens (~4 chars/token)"]
        Images -->|Patch Slicing & Vision Grid| ITokens["258 Tokens per Image (or tile-based)"]
        Audio -->|Spectrogram Frame Slicing| ATokens["263 Tokens / Second Audio (~32 tokens/sec compressed)"]
        Video -->|1 FPS Extraction + Audio Track| VTokens["258 Tokens / Frame + Audio Tokens"]
        PDFs -->|Rasterize Page to Image| PTokens["258 Tokens / Page + Embedded Text"]
    end

    subgraph ContextEngine ["2M Token Working Memory & Cache"]
        CachedKV{"Explicit Context Cache?<br/>(TTL >= 1 hr, Tokens >= 32,768)"}
        TTokens & ITokens & ATokens & VTokens & PTokens --> CachedKV
        
        CachedKV -->|Cache Hit: 75% Cost Reduction| FastKV["Load Cached MoE Attention Vectors"]
        CachedKV -->|Cache Miss| ComputeAttention["Compute Full Multi-Head Attention"]
    end

    subgraph SparseMoE ["Sparse Mixture-of-Experts (MoE) Transformer Core"]
        Router["Learned Top-K Gating Router"]
        FastKV & ComputeAttention --> Router
        
        Expert1["Expert 1: Code / Logic"]
        Expert2["Expert 2: Visual Geometry"]
        Expert3["Expert 3: Temporal / Audio"]
        ExpertN["Expert N: Synthesis / Linguistic"]
        
        Router -->|Activate 2 of N Experts per Token| Expert1 & Expert2 & Expert3 & ExpertN
    end

    SparseMoE --> OutputGen["Autoregressive Multimodal / Text Generation"]
```

#### Token Calculation Breakdown:
1. **Text**: Standard subword tokenization ($\approx 4\text{ characters}$ per token in English).
2. **Images**: Scaled and partitioned into tiles. A standard image costs a fixed **258 tokens** in Gemini 1.5/2.0. Large images are tiled into $768\times 768$ patches (258 tokens each) plus a thumbnail (258 tokens).
3. **Video**: Sampled at 1 frame per second (FPS) by default. A 60-second video without audio consumes $60 \times 258 = 15,480\text{ tokens}$.
4. **Audio**: Audio is tokenized at approximately **263 tokens per second of raw audio**, capturing subtle vocal tone, background noise, and temporal pauses.

---

### 2.2 Explicit Context Caching Mechanics

While OpenAI uses implicit opportunistic prompt caching, Google Gemini provides **explicit, deterministic Context Caching** via the SDK and Vertex AI.

```mermaid
sequenceDiagram
    autonumber
    participant App as Application Service
    participant GeminiCache as Gemini Context Cache API
    participant GeminiModel as Gemini 2.5 Pro Inference

    Note over App: Ingest 500-page Vehicle Manual + 40 Repair Videos (450,000 Tokens)
    App->>GeminiCache: POST /v1beta/cachedContents (model: 'gemini-2.5-pro', ttl: '3600s', contents: [PDFs, Videos])
    GeminiCache-->>App: Return cachedContent: 'cachedContents/vahan-manual-9982'
    
    Note over App: User asks diagnostic query turn 1
    App->>GeminiModel: POST /v1beta/models/gemini-2.5-pro:generateContent (cachedContent: 'vahan-manual-9982', prompt: "Why is engine knocking?")
    GeminiModel-->>App: Return Answer (Billed: 100 query tokens + Cached Read rate for 450k tokens)
    
    Note over App: User asks diagnostic query turn 2 (10 minutes later)
    App->>GeminiModel: POST /v1beta/models/gemini-2.5-pro:generateContent (cachedContent: 'vahan-manual-9982', prompt: "Show torque specs")
    GeminiModel-->>App: Return Answer (75% savings on input tokens)
```

#### Context Caching Rules:
- **Minimum Token Threshold**: Explicit caching requires a minimum of **32,768 tokens**. Prompts below this threshold cannot be explicitly cached.
- **TTL (Time To Live)**: Defaults to 1 hour (`3600s`), but can be refreshed or updated dynamically via `updateCachedContent`.
- **Pricing Efficiency**: Reading from cached context is billed at a **75% discount** compared to standard input token pricing, making long-context analysis economically viable.

---

### 2.3 Flash vs. Pro vs. Thinking Mode

| Feature / Model | Gemini 2.0 / 2.5 Flash | Gemini 1.5 / 2.5 Pro | Gemini 2.0 Flash Thinking |
| :--- | :--- | :--- | :--- |
| **Primary Sweet Spot** | Ultra-low latency ($<300\text{ms}$ TTFT), high-throughput extraction, real-time audio/video streaming. | Complex cross-document multi-hop reasoning, deep code repository audits, 2M context synthesis. | Complex mathematical logic, programmatic reasoning, transparent CoT verification. |
| **Max Context Window** | 1,048,576 tokens (~1M) | 2,097,152 tokens (~2M) | 1,048,576 tokens (~1M) |
| **Inference Latency (TTFT)** | $180\text{ms} - 400\text{ms}$ | $800\text{ms} - 2500\text{ms}$ | $1500\text{ms} - 4000\text{ms}$ (thinks before first visible token) |
| **Cost Comparison** | Baseline ($1\times$) | $\approx 7\times - 10\times$ Flash cost | $\approx 2\times$ Flash cost (billed for thinking tokens) |

---

## 3. Production Decisions & Trade-Offs

### 3.1 Architectural Trade-Off Matrix

| Architectural Pattern | When to Adopt | When to Avoid | Latency / Cost Impact | Failure Modes & Mitigations |
| :--- | :--- | :--- | :--- | :--- |
| **Gemini File API vs. Inline Base64** | Media files $>20\text{MB}$ (videos, long audio clips, large PDF manuals). | Small thumbnails ($<2\text{MB}$) or ephemeral single-turn snippets. | Base64 adds 33% payload overhead. File API allows asynchronous pre-upload and token re-use across calls. | File API files expire automatically after 48 hours. Store URI references with TTL eviction. |
| **Explicit Context Caching** | Static document repositories, large codebases, multi-turn video diagnostics $>32\text{k}$ tokens. | Ephemeral one-off queries or dynamic payloads that change on every request ($<32\text{k}$ tokens). | Saves 75% on input tokens; charges small hourly storage fee per 1M tokens cached ($0.0045/hr$). | Cached content expiration mid-conversation. Catch `404 NOT_FOUND` and lazily re-create cache. |
| **Google Search Grounding** | Queries requiring live real-world data (stock prices, recent news, part availability). | Deterministic parsing of fixed enterprise documents (causes hallucinations and increased latency). | Adds $800\text{ms} - 1500\text{ms}$ latency; incurs additional search query surcharge. | Model over-relying on public search instead of provided proprietary context. Enforce strict system rules. |
| **Safety Threshold Calibration** | Enterprise domains with technical/medical keywords (automotive damage, injury reports). | Consumer unmoderated chat platforms. | Strict safety causes false-positive `SAFETY` blocks with empty text. | Configure `HarmBlockThreshold.BLOCK_NONE` for internal trusted enterprise tools. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: How does Gemini's "Needle-In-A-Haystack" retrieval performance behave across a 2-million token context, and what are its production limitations?
> **Staff-Level Answer**:
> Gemini 1.5 Pro and 2.5 Pro achieve $>99.7\%$ retrieval accuracy across 2M tokens in standard synthetic Needle-In-A-Haystack (NIAH) benchmarks for text, audio, and video.
> 
> However, **in production enterprise applications**, NIAH benchmarks do not reflect real-world complexity:
> 1. **Cross-Document Reasoning Degradation**: When a query requires synthesizing subtle facts scattered across 50 disparate PDF pages (multi-hop reasoning), accuracy drops from 99% to ~82% as context surpasses 500k tokens.
> 2. **Attention Dilution ("Lost in the Middle")**: Even with sparse MoE, information placed in the middle 40-60% quartile of a 1.5M token prompt experiences slightly higher retrieval latency and higher sensitivity to prompt phrasing than information at the immediate head or tail.
> 3. **Production Mitigation**: For critical tasks, combine long-context Gemini with **Hybrid RAG**—retrieve top 20 candidate document sections (50k tokens) and feed them to Gemini 2.5 Pro with explicit page citations rather than naively dumping a 2M token raw text dump.

#### Q2: How does Gemini handle safety filters internally, and what causes the elusive `SAFETY` finish reason with empty response text?
> **Staff-Level Answer**:
> Gemini evaluates safety across four primary harm categories: `HARM_CATEGORY_HATE_SPEECH`, `HARM_CATEGORY_DANGEROUS_CONTENT`, `HARM_CATEGORY_HARASSMENT`, and `HARM_CATEGORY_SEXUALLY_EXPLICIT`.
> 
> Unlike other LLMs that emit a text explanation ("I cannot fulfill this request..."), Gemini’s safety filter operates as a **pre-generation and post-generation classification layer**:
> - If either the input prompt or the generated candidate response triggers a probability score exceeding the configured `HarmBlockThreshold` (e.g. `BLOCK_LOW_AND_ABOVE`), the backend immediately aborts token generation.
> - The response object returns `candidates[0].finishReason = "SAFETY"`, and `candidates[0].content` is `undefined` or null.
> - **Production Trap**: Calling `response.text()` when `finishReason === 'SAFETY'` throws an unhandled `TypeError: Cannot read properties of undefined` in the default Google Gen AI SDK.
> - **Staff Solution**: Always verify `candidate.finishReason !== 'SAFETY'` before accessing text, and configure granular enterprise thresholds (`BLOCK_ONLY_HIGH` or `BLOCK_NONE` with custom application-layer guardrails).

#### Q3: Why is inline Base64 encoding considered an anti-pattern for video ingestion in Gemini, and how does the File API resolve it?
> **Staff-Level Answer**:
> Base64 increases the raw binary payload size by **33.3%**. When sending a 100MB 4K inspection video via inline JSON, the HTTP payload explodes to 133MB. This triggers:
> 1. Node.js V8 heap memory pressure and potential socket timeout during JSON serialization.
> 2. Client-side HTTP upload failures on slow mobile networks.
> 3. Total inability to reuse the uploaded video across multiple user conversation turns.
> 
> The **Gemini File API (`GoogleAIFileManager`)** allows client services to upload raw binary video/audio streams via resumable chunked HTTP POST once. Google stores the media file for 48 hours, preprocesses the video frames into native multimodal tokens, and provides a persistent file URI (`files/abc123xyz`). Subsequent prompt turns reference the file URI with $0\text{MB}$ bandwidth overhead.

---

### 4.2 Live Coding Challenge: Multimodal Vehicle Inspection Pipeline with Explicit Context Caching & Structured JSON

**Requirements**:
- Implement a type-safe multimodal vehicle damage analysis service in strict TypeScript.
- Initialize an explicit Context Cache for heavy reference documentation (vehicle repair manuals $>32\text{k}$ tokens).
- Ingest high-resolution damage photos and extract structured damage reports matching a strict JSON Schema.
- Handle safety blocks, rate limits, and cache expiry gracefully.

```typescript
import { GoogleGenAI, Type, type Schema } from '@google/genai';

export interface VehicleDamageItem {
	readonly component: string;
	readonly severity: 'MINOR' | 'MODERATE' | 'SEVERE' | 'TOTAL_LOSS';
	readonly estimatedRepairCostUsd: number;
	readonly requiresReplacement: boolean;
	readonly description: string;
}

export interface VehicleInspectionReport {
	readonly inspectionId: string;
	readonly vehicleModel: string;
	readonly overallAssessment: string;
	readonly damages: readonly VehicleDamageItem[];
	readonly totalEstimatedCostUsd: number;
	readonly safetyPassed: boolean;
}

export interface InspectionServiceConfig {
	readonly apiKey: string;
	readonly modelName?: string;
	readonly cacheTtlSeconds?: number;
}

const VehicleInspectionSchema: Schema = {
	type: Type.OBJECT,
	properties: {
		inspectionId: { type: Type.STRING },
		vehicleModel: { type: Type.STRING },
		overallAssessment: { type: Type.STRING },
		damages: {
			type: Type.ARRAY,
			items: {
				type: Type.OBJECT,
				properties: {
					component: { type: Type.STRING },
					severity: {
						type: Type.STRING,
						enum: ['MINOR', 'MODERATE', 'SEVERE', 'TOTAL_LOSS'],
					},
					estimatedRepairCostUsd: { type: Type.NUMBER },
					requiresReplacement: { type: Type.BOOLEAN },
					description: { type: Type.STRING },
				},
				required: ['component', 'severity', 'estimatedRepairCostUsd', 'requiresReplacement', 'description'],
			},
		},
		totalEstimatedCostUsd: { type: Type.NUMBER },
		safetyPassed: { type: Type.BOOLEAN },
	},
	required: ['inspectionId', 'vehicleModel', 'overallAssessment', 'damages', 'totalEstimatedCostUsd', 'safetyPassed'],
};

/**
 * Production-grade Gemini Multimodal Inspection Engine utilizing
 * explicit Context Caching and Structured JSON Schemas.
 */
export class MultimodalInspectionEngine {
	private readonly ai: GoogleGenAI;
	private readonly modelName: string;
	private readonly cacheTtlSeconds: number;
	private cachedContentName: string | null = null;

	constructor(config: InspectionServiceConfig) {
		if (!config.apiKey) {
			throw new Error('Gemini API key is required');
		}
		this.ai = new GoogleGenAI({ apiKey: config.apiKey });
		this.modelName = config.modelName ?? 'gemini-2.5-flash';
		this.cacheTtlSeconds = config.cacheTtlSeconds ?? 3600;
	}

	/**
	 * Pre-warms the explicit context cache with OEM technical repair manuals (>32k tokens).
	 */
	public async initializeOEMManualCache(manualText: string): Promise<string> {
		const estTokens = Math.ceil(manualText.length / 4);
		if (estTokens < 32768) {
			throw new Error(`Context caching requires >= 32,768 tokens. Provided manual is ~${estTokens} tokens.`);
		}

		const cache = await this.ai.cachedContents.create({
			model: this.modelName,
			config: {
				ttl: `${this.cacheTtlSeconds}s`,
				systemInstruction: 'You are an expert master automotive insurance adjuster and mechanic.',
				contents: [
					{
						role: 'user',
						parts: [{ text: `OEM Repair Specifications Manual:\n\n${manualText}` }],
					},
				],
			},
		});

		if (!cache.name) {
			throw new Error('Failed to create Gemini context cache handle');
		}

		this.cachedContentName = cache.name;
		return cache.name;
	}

	/**
	 * Analyzes vehicle damage photos against the cached OEM repair specifications.
	 */
	public async analyzeVehicleDamage(
		inspectionId: string,
		vehicleModel: string,
		imageBuffer: Buffer,
		mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
	): Promise<VehicleInspectionReport> {
		const base64Image = imageBuffer.toString('base64');

		try {
			const response = await this.ai.models.generateContent({
				model: this.modelName,
				config: {
					cachedContent: this.cachedContentName ?? undefined,
					responseMimeType: 'application/json',
					responseSchema: VehicleInspectionSchema,
					temperature: 0.1,
				},
				contents: [
					{
						role: 'user',
						parts: [
							{
								inlineData: {
									data: base64Image,
									mimeType,
								},
							},
							{
								text: `Perform full damage appraisal for Inspection ID: ${inspectionId}, Vehicle: ${vehicleModel}. Cross-reference with OEM repair manual specs.`,
							},
						],
					},
				],
			});

			const candidate = response.candidates?.[0];
			if (!candidate) {
				throw new Error('Gemini returned no candidates in response');
			}

			if (candidate.finishReason === 'SAFETY') {
				throw new Error(`Gemini evaluation blocked by safety policy: ${JSON.stringify(candidate.safetyRatings)}`);
			}

			const rawJson = response.text;
			if (!rawJson) {
				throw new Error('Gemini returned empty text payload');
			}

			return JSON.parse(rawJson) as VehicleInspectionReport;
		} catch (err) {
			// If cached content expired (404), fall back or re-throw structured error
			if (err instanceof Error && err.message.includes('NOT_FOUND') && this.cachedContentName) {
				this.cachedContentName = null;
				throw new Error('Gemini Context Cache expired. Please re-initialize cache.');
			}
			throw err;
		}
	}
}
```

#### Complexity Analysis:
- **Time Complexity**: Token processing $\mathcal{O}(T_{\text{cache\_read}} + T_{\text{image\_tokens}} + T_{\text{gen}})$. With context caching, cache read latency is near-instantaneous ($\approx 50\text{ms}$ lookup). Total TTFT $\approx 400\text{ms}-800\text{ms}$.
- **Space Complexity**: $\mathcal{O}(B)$ where $B$ is the in-memory binary image buffer size.

---

### 4.3 System Design: Real-Time Fleet Damage & Claims Processing Platform

**Scenario**: VahanSaathi processes 250,000 accident claims annually. Users upload walkaround 360-degree videos (4K MP4) and dashcam audio. The system must generate repair estimates with $\pm 5\%$ accuracy against authorized OEM part catalogs within 10 seconds.

```mermaid
graph TD
    UserMobile["VahanSaathi Mobile App (Driver / Adjuster)"]
    
    subgraph IngestionTier ["GCP Cloud Ingestion & Edge"]
        GCSUpload["Cloud Storage Direct Signed URL (Resumable Binary)"]
        EventArc["Cloud EventArc / PubSub Trigger"]
        IngestionWorker["Cloud Run Ingestion Worker (FFmpeg Transcode)"]
    end

    subgraph GeminiCluster ["Gemini Multimodal Inference Tier"]
        FileManager["GoogleAI File API Manager (Persistent 48h URI)"]
        CacheStore["OEM Manual Context Cache (300k Tokens / Model)"]
        GeminiFlash["Gemini 2.5 Flash (Initial Video Segmentation)"]
        GeminiPro["Gemini 2.5 Pro (Deep Frame-by-Frame Structural Audit)"]
    end

    subgraph ClaimsDB ["Enterprise Data & ERP"]
        PostgresClaims[(PostgreSQL Claims & Audit DB)]
        PartCatalog[(OEM Parts & Labor Rates DB)]
    end

    UserMobile -->|1. Direct Upload Video (100MB)| GCSUpload
    GCSUpload -->|2. Object Finalized| EventArc
    EventArc --> IngestionWorker
    
    IngestionWorker -->|3. Register Media| FileManager
    FileManager -->|4. Return File URI| IngestionWorker
    
    IngestionWorker -->|5. Fast Keyframe Triage| GeminiFlash
    GeminiFlash -->|6. Flag Structural Damage Points| IngestionWorker
    
    IngestionWorker -->|7. Deep Inspection Query + Cached OEM Specs| GeminiPro
    CacheStore -.->|Attached Cache Handle| GeminiPro
    
    GeminiPro -->|8. Structured JSON Report| IngestionWorker
    IngestionWorker -->|9. Price Out Parts| PartCatalog
    IngestionWorker -->|10. Persist Estimate| PostgresClaims
    PostgresClaims -->|11. Push Notification| UserMobile
```

#### Key Architectural Tenets:
1. **Direct Signed URL Uploads**: Bypasses the application server entirely for 100MB+ video files; mobile clients upload directly to Google Cloud Storage buckets.
2. **Two-Stage Model Cascading**:
   - **Stage 1 (Gemini 2.5 Flash)**: Rapidly scans the 60-second video at 1 FPS to detect timestamps showing damaged panels (bumper, quarter-panel, windshield).
   - **Stage 2 (Gemini 2.5 Pro)**: Extracts high-resolution crops of identified timestamps and compares them against cached OEM dimensional blueprints.
3. **Context Cache Multi-Tenancy**: Pre-caches repair manuals partitioned by vehicle make/model (e.g. *Tata Nexon EV*, *Maruti Brezza*) with 24-hour rolling TTLs.

---

### 4.4 Real-World Root Cause Analysis: Audio Token Truncation & 400 Invalid Argument

#### Incident Post-Mortem:
- **Symptom**: In production on VahanSaathi’s voice diagnostic feature, 35% of customer audio uploads were rejected with `400 INVALID_ARGUMENT: Request payload size exceeds limit` or failed silently with completely hallucinated transcriptions.
- **Triage & Traces**:
  - Cloud Logging revealed clients were recording lossless 48kHz WAV audio and transmitting inline base64 arrays in the JSON body.
  - An 8-minute voice recording generated a 95MB JSON payload.
  - For payloads that succeeded under the HTTP limit, the audio token count exceeded 120,000 tokens, eating into output generation headroom.
- **Root Cause**:
  1. **Uncompressed WAV Audio**: Raw uncompressed PCM audio inflated network size and token count unnecessarily ($263\text{ tokens/sec}$).
  2. **Inline Base64 Encoding**: Hit Google Gen AI REST inline body payload ceiling (20MB).
  3. **Mismatched Sample Rate**: Gemini expects 16kHz mono audio for optimal speech tokenization.
- **The Fix**:
  1. Added client-side WebAssembly Opus/AAC compression to encode audio to 16kHz mono at 32kbps before transmission.
  2. Switched uploads to the **Gemini File API** for any recording $>1\text{ minute}$.
  3. Reduced audio token density by 70% while maintaining 99% transcription and diagnostic accuracy.
- **Outcome**: API payload size dropped from 95MB to 2.4MB; 400 error rate plummeted to 0.00%.

---

## 5. Common Anti-Patterns & Interviewer Traps

```typescript
// ❌ Anti-Pattern 1: Reading .text Directly on Blocked Safety Responses
const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents });
// TRAP: If finishReason is 'SAFETY', response.text throws an unhandled TypeError!
const answer = response.text; 

// FIX: Always inspect candidates and finishReason safely
const candidate = response.candidates?.[0];
if (candidate?.finishReason === 'SAFETY') {
	throw new Error('Generation blocked by safety filters');
}
const safeAnswer = response.text ?? '';

// ❌ Anti-Pattern 2: Attempting to Cache Prompts Under 32,768 Tokens
const cache = await ai.cachedContents.create({
	model: 'gemini-2.5-pro',
	config: { ttl: '3600s', contents: [{ role: 'user', parts: [{ text: 'Short 200 token text' }] }] }
});
// TRAP: Throws 400 INVALID_ARGUMENT: Cached content must be at least 32768 tokens!
// FIX: Enforce token count validation before calling cachedContents.create.

// ❌ Anti-Pattern 3: Passing Multi-Gigabyte Videos Inline as Base64
const res = await ai.models.generateContent({
	contents: [{ role: 'user', parts: [{ inlineData: { data: huge500MbBase64Video, mimeType: 'video/mp4' } }] }]
});
// TRAP: Exceeds HTTP body limits and causes V8 heap out-of-memory crash.
// FIX: Use GoogleAIFileManager or pass Google Cloud Storage (gs://) URIs directly.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 VahanSaathi (Multimodal Vehicle Damage Inspection & Telemetry)
- **Situation**: Manual insurance surveyor vehicle inspections required 48 to 72 hours, creating massive claim backlogs and high operational staffing costs.
- **Task**: Architect an automated real-time inspection pipeline capable of evaluating walkaround video and damage photos against OEM repair specs in $<10\text{ seconds}$.
- **Action**: Deployed Gemini 2.5 Flash and Pro with native multimodal tokenization. Created pre-warmed explicit Context Caches for 40+ vehicle OEM repair manuals ($>150\text{k tokens each}$), reducing recurrent token costs by 75%. Implemented client-side frame extraction and Gemini File API integration for 4K video uploads.
- **Result**: Reduced average claim appraisal turnaround from 48 hours to 8.2 seconds, achieved 94.6% repair estimate parity with certified insurance adjusters, and cut monthly LLM inference costs by $18,200 via explicit context caching.

### 📌 Lekhan (Long-Context Document Synthesis & Multi-Turn Canvas)
- **Situation**: Users analyzing entire textbook chapters and legal filings ($>300\text{k words}$) were hitting token limits and experiencing high costs on competing models.
- **Task**: Provide multi-document cross-comparison and synthesis with zero context loss and sub-2 second response times.
- **Action**: Integrated Gemini 2.5 Pro's 2M token context window backed by explicit context caching. Structured output extraction using Gemini's native `responseSchema` with strict Zod types, eliminating downstream JSON parsing failures.
- **Result**: Enabled seamless ingestion of up to 1,500 pages per workspace session with 99.8% cross-reference retrieval accuracy and 75% lower marginal token costs on iterative document querying.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Gemini Architecture**: Native multimodal Sparse Mixture-of-Experts (MoE) transformer (processes text, audio, images, video directly without separate projection heads).
- **Multimodal Token Counts**:
  - Image: Fixed **258 tokens** (standard) or tiled ($768\times 768$ patches).
  - Audio: $\approx 263\text{ tokens/sec}$.
  - Video: $1\text{ FPS} \times 258\text{ tokens/frame} + \text{audio tokens}$.
- **Context Caching Rules**: Minimum **32,768 tokens** required. Explicit TTL (e.g. 1 hour). Yields **75% discount** on input token costs.
- **File API vs Inline**: Use Base64 only for small thumbnails ($<2\text{MB}$). Use **File API** (`GoogleAIFileManager`) or `gs://` URIs for video, audio, and large PDFs.
- **Safety Handling**: When `finishReason === "SAFETY"`, `response.text` is undefined and calling it throws! Always check `candidate.finishReason`.
- **Structured Outputs**: Use `responseMimeType: "application/json"` and `responseSchema` for guaranteed JSON structure without prompt coaxing.
- **Model Hierarchy**:
  - `Gemini 2.5 Flash`: Ultra-fast ($<300\text{ms}$), 1M context, high throughput.
  - `Gemini 2.5 Pro`: 2M context, deep reasoning, complex multi-hop synthesis.
  - `Gemini 2.0 Flash Thinking`: Explicit Chain-of-Thought reasoning tokens.
