# Groq LPU & Local Ollama Deep Dive: High-Speed Inference, GGUF Quantization & Hybrid Edge AI

> **Domain**: AI & LLM Integration (`skills/03-ai-llm-integration/`)  
> **Priority Tier**: `Tier 3` (Specialized Edge & Fast Inference)  
> **Target Roles**: Senior Full Stack Engineer, AI Infrastructure Engineer, Edge AI Specialist  
> **Resume Alignment**: *DIYPC* (Ultra-Low Latency PC Compatibility Engine & Local Hardware RAG), *Lekhan* (Offline / Local AI Fallback Mode with Ollama)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | Groq LPU (Language Processing Unit) Tensor Streaming, Ollama (llama.cpp) Runtime, GGUF Quantization Formats |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) $\rightarrow$ AI Infrastructure Engineer |
| **Runtime Environment** | Groq Cloud API, Local Daemon (`ollama serve`), Metal (macOS Apple Silicon) / CUDA (NVIDIA Linux) |
| **Key Directives** | Exploit Groq SRAM throughput for $<50\text{ms}$ TTFT, select optimal GGUF quantization (Q4_K_M vs Q8_0), enforce local VRAM bounds |

Modern LLM applications cannot always tolerate the 1.5 to 4.0-second Time-To-First-Token (TTFT) or escalating API billing of traditional GPU-backed cloud providers. Fast inference architectures leverage two revolutionary paradigms:
1. **Groq LPU (Language Processing Unit)**: A deterministic, non-GPU tensor streaming processor utilizing ultra-high-speed **on-chip SRAM** (yielding memory bandwidth of $\approx 80\text{TB/s}$ vs. GPU HBM3 at $\approx 3.3\text{TB/s}$), capable of generating **500 to 800+ tokens/second** on open weights like Llama 3.3 70B and Mixtral.
2. **Ollama & GGUF Quantization**: An optimized local execution runtime built on `llama.cpp`, enabling zero-cost, privacy-preserving, offline inference by running 4-bit/8-bit quantized models across consumer Apple Silicon unified memory or NVIDIA VRAM.

---

## 2. Mental Model & Internal Architecture

### 2.1 Groq LPU vs. Traditional GPU Architecture

The fundamental bottleneck in autoregressive LLM decoding is **memory bandwidth**, not raw matrix computation. Generating each token requires streaming entire weight matrices from memory to compute units.

```mermaid
graph TD
    subgraph TraditionalGPU ["Traditional GPU Architecture (NVIDIA H100 / A100)"]
        HBM["High Bandwidth Memory (HBM3: ~3.3 TB/s)"]
        Interconnect["PCIe / NVLink Interconnect"]
        SM["Streaming Multiprocessors (Compute Units)"]
        HBM -->|Memory Bandwidth Bottleneck| Interconnect --> SM
        Note1["Autoregressive Memory-Bound: 50-100 Tokens/sec"]
    end

    subgraph GroqLPU ["Groq LPU Architecture (Language Processing Unit)"]
        SRAM["On-Chip Ultra-Fast SRAM (80 TB/s Bandwidth per Node)"]
        ExecutionPipes["Deterministic Instruction Execution Pipeline"]
        SRAM -->|Direct Ultra-Low Latency Bus| ExecutionPipes
        Note2["SRAM Deterministic Compute: 500-800+ Tokens/sec"]
    end
```

#### Why Groq LPUs Outperform GPUs for Sequential Token Generation:
- **No External DRAM / HBM Latency**: Groq chips integrate 230MB of ultra-fast SRAM directly onto the silicon die, providing $80\text{ TB/s}$ of local memory bandwidth.
- **Deterministic Scheduling**: Unlike GPUs with non-deterministic CUDA thread warps and dynamic branch prediction, Groq compiles execution graphs ahead-of-time (AOT) with clock-cycle exact determinism.
- **Massive TTFT Reduction**: First token latency drops from $1,200\text{ms}$ on cloud GPUs to $<60\text{ms}$ on Groq LPUs.

---

### 2.2 Ollama Runtime & GGUF Quantization Mechanics

Ollama packages the high-performance C++ `llama.cpp` runtime into a unified Go daemon. It executes models formatted in **GGUF (GPT-Generated Unified Format)**.

```mermaid
graph TD
    subgraph QuantizationPipeline ["Model Quantization Spectrum (Weights Compression)"]
        FP16["FP16 / BF16 (16-bit Float)<br/>Size: 140GB (70B Model)<br/>Perplexity: Baseline (0.00)<br/>Requires 2x A100 GPUs"]
        Q8["Q8_0 (8-bit Quantization)<br/>Size: 70GB (70B Model)<br/>Perplexity: +0.01 (Near lossless)<br/>Fits High-End Mac Studio"]
        Q4KM["Q4_K_M (4-bit Medium K-Quant)<br/>Size: 40GB (70B Model)<br/>Perplexity: +0.07 (Golden Sweet Spot)<br/>Runs on Consumer VRAM (32GB-64GB)"]
        Q2["Q2_K (2-bit Extreme Quant)<br/>Size: 24GB (70B Model)<br/>Perplexity: +0.85 (High Degrade/Gibberish)"]
        
        FP16 --> Q8 --> Q4KM --> Q2
    end

    subgraph VRAMOffloading ["Ollama VRAM Layer Offloading (num_gpu / ngl)"]
        TotalLayers["Llama-3 70B: 80 Transformer Layers"]
        VRAM["GPU VRAM / Metal Unified Memory (Fast: 400 GB/s)"]
        RAM["System RAM (Slow CPU fallback: 50 GB/s)"]
        
        TotalLayers -->|First 48 Layers (num_gpu=48)| VRAM
        TotalLayers -->|Remaining 32 Layers| RAM
    end
```

#### GGUF Quantization Schemes Compared:
1. **FP16 / BF16**: Full 16-bit precision. $2\text{ bytes}$ per parameter. Zero perplexity degradation, but massive memory requirements.
2. **Q8_0**: 8-bit integer quantization. $1\text{ byte}$ per parameter. Negligible quality loss ($\Delta \text{perplexity} < 0.01$).
3. **Q4_K_M (K-Quants Medium)**: Uses 4-bit integers for attention weights and 6-bit for feed-forward gating layers. **Industry standard for production balance of speed, memory, and cognitive fidelity**.
4. **Memory Sizing Formula**:
   $$\text{VRAM Required (GB)} \approx \left(\text{Parameters in Billions} \times \frac{\text{Quantization Bits}}{8}\right) \times 1.25\ (\text{for KV cache overhead})$$
   *Example: Llama 3 8B with Q4_K_M*: $(8 \times 0.5) \times 1.25 \approx 5.0\text{GB VRAM}$.

---

## 3. Production Decisions & Trade-Offs

### 3.1 Architectural Trade-Off Matrix

| Strategy / Provider | When to Adopt | When to Avoid | Latency / Throughput | Failure Modes & Mitigations |
| :--- | :--- | :--- | :--- | :--- |
| **Groq Cloud LPU** | Real-time voice agents, sub-second autocomplete, instant coding assistants ($>500\text{ tps}$). | Long-context multimodal analysis ($>128\text{k}$ tokens) or proprietary frontier model logic (e.g. o1 reasoning). | TTFT: $40-80\text{ms}$; Throughput: $500-800\text{ tokens/sec}$. | TPM/RPM rate limits during regional traffic bursts. Deploy automated fallback to OpenAI/Cerebras. |
| **Local Ollama Instance** | Air-gapped / HIPAA / GDPR compliance, offline local tools, zero-cost developer environments. | High-concurrency multi-tenant web applications ($>50\text{ concurrent users}$). | Depends on local hardware (Apple M3 Max: $\approx 35\text{ tps}$; NVIDIA 4090: $\approx 100\text{ tps}$). | System RAM swapping and OOM crashes under high `num_ctx`. Bounded concurrency queues. |
| **Hybrid Tiering (Groq $\rightarrow$ Cloud $\rightarrow$ Ollama)** | Mission-critical apps requiring $<100\text{ms}$ response times with 99.99% availability. | Simple internal CRUD apps with low latency sensitivity. | Minimizes average latency to $<150\text{ms}$ while ensuring zero outage downtime. | Circuit breaker flapping. Enforce sticky health checks with sliding error windows. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: What causes token generation speed on local Ollama to plummet from 80 tokens/sec to 3 tokens/sec when `num_ctx` is increased from 2048 to 32768?
> **Staff-Level Answer**:
> This severe performance collapse is caused by **KV Cache Memory Overflow triggering CPU Offloading or System Memory Swapping**:
> 1. **Quadratic / Linear Attention Memory**: The Key-Value (KV) cache stores attention matrices for all preceding tokens in context. For a model with 32 layers and 8 KV heads (Grouped Query Attention), the KV cache memory scales linearly with context length:
>    $$\text{KV Cache Size} = 2 \times n_{\text{layers}} \times n_{\text{kv\_heads}} \times d_{\text{head}} \times n_{\text{ctx}} \times \text{precision}$$
> 2. **VRAM Saturation**: At `num_ctx = 2048`, the model weights (4GB) + KV cache (200MB) fit entirely inside the GPU's dedicated VRAM.
> 3. **Memory Eviction**: When `num_ctx = 32768`, the KV cache consumes an additional 4GB to 8GB. If total memory exceeds physical VRAM, `llama.cpp` either evicts transformer layers to host RAM or the OS begins disk paging.
> 4. **PCIe Bus Bottleneck**: Every single autoregressive token generation step now requires transferring gigabytes of attention weights across the slow PCIe bus ($\approx 16-32\text{ GB/s}$ vs. VRAM $\approx 1,000\text{ GB/s}$), dropping throughput by $95\%$.

#### Q2: How does Groq's OpenAI-compatible API facilitate zero-downtime provider switching, and what are its API-level differences?
> **Staff-Level Answer**:
> Groq exposes a drop-in replacement endpoint conforming to the `/v1/chat/completions` specification (`https://api.groq.com/openai/v1`).
> 
> **Architectural Advantages & Differences**:
> 1. **Protocol Compatibility**: Client applications using standard OpenAI SDKs or Vercel AI SDK can switch providers by simply changing `baseURL` and `apiKey`.
> 2. **Model Naming Conventions**: Instead of `gpt-4o`, model strings target open-weight architectures (e.g. `llama-3.3-70b-versatile`, `mixtral-8x7b-32768`, `gemma2-9b-it`).
> 3. **Deterministic Seed Behavior**: Groq’s hardware determinism means identical seeds and `temperature: 0.0` guarantee true bitwise-identical output tokens.
> 4. **Unsupported Features**: Features unique to OpenAI (such as Assistants API threads, file search vector stores, or native code interpreter) are not supported on raw Groq LPU endpoints and must be orchestrated client-side.

---

### 4.2 Live Coding Challenge: Multi-Tier Resilient Fallback Router (Groq LPU -> OpenAI -> Local Ollama)

**Requirements**:
- Implement an enterprise-grade AI execution client in strict TypeScript.
- Primary Tier: **Groq Cloud LPU** (target $<100\text{ms}$ TTFT).
- Secondary Tier: **OpenAI Cloud** (fallback on Groq rate limit / 5xx error).
- Tertiary Tier: **Local Ollama** (fallback on total internet / cloud outage).
- Stream normalized SSE chunks uniformly regardless of backend provider.

```typescript
export interface FallbackChatMessage {
	readonly role: 'system' | 'user' | 'assistant';
	readonly content: string;
}

export interface RouterConfig {
	readonly groqApiKey: string;
	readonly openaiApiKey: string;
	readonly ollamaBaseUrl?: string; // Default: http://localhost:11434
	readonly timeoutMs?: number;
}

export type ProviderTier = 'groq' | 'openai' | 'ollama';

export interface StreamEvent {
	readonly provider: ProviderTier;
	readonly delta: string;
	readonly isDone: boolean;
}

/**
 * Production Multi-Tier Provider Router providing automated
 * ultra-low-latency streaming with local edge fallback.
 */
export class ResilientLLMRouter {
	private readonly groqApiKey: string;
	private readonly openaiApiKey: string;
	private readonly ollamaBaseUrl: string;
	private readonly timeoutMs: number;

	constructor(config: RouterConfig) {
		this.groqApiKey = config.groqApiKey;
		this.openaiApiKey = config.openaiApiKey;
		this.ollamaBaseUrl = (config.ollamaBaseUrl ?? 'http://localhost:11434').replace(/\/+$/, '');
		this.timeoutMs = config.timeoutMs ?? 10000;
	}

	/**
	 * Streams completion chunks from the fastest available tier, automatically cascading on failure.
	 */
	public async *streamChat(
		messages: readonly FallbackChatMessage[],
		signal?: AbortSignal
	): AsyncGenerator<StreamEvent, void, unknown> {
		// Tier 1: Groq LPU (Ultra-fast cloud)
		try {
			yield* this.streamGroq(messages, signal);
			return;
		} catch (groqErr) {
			console.warn('[Router] Groq LPU failed, falling back to OpenAI Cloud:', groqErr);
		}

		// Tier 2: OpenAI Cloud (High-reliability fallback)
		try {
			yield* this.streamOpenAI(messages, signal);
			return;
		} catch (openaiErr) {
			console.warn('[Router] OpenAI Cloud failed, falling back to Local Ollama:', openaiErr);
		}

		// Tier 3: Local Ollama (Offline / Air-Gapped edge)
		try {
			yield* this.streamOllama(messages, signal);
		} catch (ollamaErr) {
			throw new Error(`All LLM provider tiers failed. Root Ollama error: ${String(ollamaErr)}`);
		}
	}

	private async *streamGroq(
		messages: readonly FallbackChatMessage[],
		signal?: AbortSignal
	): AsyncGenerator<StreamEvent, void, unknown> {
		const res = await this.fetchWithTimeout(
			'https://api.groq.com/openai/v1/chat/completions',
			{
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${this.groqApiKey}`,
				},
				body: JSON.stringify({
					model: 'llama-3.3-70b-versatile',
					messages,
					stream: true,
					temperature: 0.2,
				}),
			},
			signal
		);

		if (!res.ok) {
			throw new Error(`Groq HTTP ${res.status}: ${await res.text()}`);
		}

		yield* this.parseOpenAIStyleStream(res, 'groq');
	}

	private async *streamOpenAI(
		messages: readonly FallbackChatMessage[],
		signal?: AbortSignal
	): AsyncGenerator<StreamEvent, void, unknown> {
		const res = await this.fetchWithTimeout(
			'https://api.openai.com/v1/chat/completions',
			{
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${this.openaiApiKey}`,
				},
				body: JSON.stringify({
					model: 'gpt-4o-mini',
					messages,
					stream: true,
					temperature: 0.2,
				}),
			},
			signal
		);

		if (!res.ok) {
			throw new Error(`OpenAI HTTP ${res.status}: ${await res.text()}`);
		}

		yield* this.parseOpenAIStyleStream(res, 'openai');
	}

	private async *streamOllama(
		messages: readonly FallbackChatMessage[],
		signal?: AbortSignal
	): AsyncGenerator<StreamEvent, void, unknown> {
		const res = await this.fetchWithTimeout(
			`${this.ollamaBaseUrl}/api/chat`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					model: 'llama3:latest',
					messages,
					stream: true,
					options: { temperature: 0.2, num_ctx: 4096 },
				}),
			},
			signal
		);

		if (!res.ok) {
			throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
		}

		if (!res.body) throw new Error('No readable stream from Ollama');
		const reader = res.body.getReader();
		const decoder = new TextDecoder('utf-8');
		let buffer = '';

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			buffer = lines.pop() ?? '';

			for (const line of lines) {
				const trimmed = line.trim();
				if (!trimmed) continue;
				const data = JSON.parse(trimmed) as { message?: { content?: string }; done?: boolean };
				yield {
					provider: 'ollama',
					delta: data.message?.content ?? '',
					isDone: data.done ?? false,
				};
			}
		}
	}

	private async *parseOpenAIStyleStream(
		res: Response,
		provider: ProviderTier
	): AsyncGenerator<StreamEvent, void, unknown> {
		if (!res.body) throw new Error(`Empty stream body for ${provider}`);
		const reader = res.body.getReader();
		const decoder = new TextDecoder('utf-8');
		let buffer = '';

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			buffer = lines.pop() ?? '';

			for (const line of lines) {
				const trimmed = line.trim();
				if (!trimmed.startsWith('data: ')) continue;
				const payload = trimmed.slice(6).trim();
				if (payload === '[DONE]') {
					yield { provider, delta: '', isDone: true };
					return;
				}

				const parsed = JSON.parse(payload) as {
					choices: Array<{ delta: { content?: string }; finish_reason?: string | null }>;
				};
				const delta = parsed.choices[0]?.delta.content ?? '';
				const isFinished = Boolean(parsed.choices[0]?.finish_reason);
				yield { provider, delta, isDone: isFinished };
			}
		}
	}

	private async fetchWithTimeout(
		url: string,
		options: RequestInit,
		parentSignal?: AbortSignal
	): Promise<Response> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);

		const abortListener = (): void => controller.abort();
		if (parentSignal) parentSignal.addEventListener('abort', abortListener, { once: true });

		try {
			const res = await fetch(url, { ...options, signal: controller.signal });
			clearTimeout(timer);
			if (parentSignal) parentSignal.removeEventListener('abort', abortListener);
			return res;
		} catch (err) {
			clearTimeout(timer);
			if (parentSignal) parentSignal.removeEventListener('abort', abortListener);
			throw err;
		}
	}
}
```

#### Complexity Analysis:
- **Time Complexity**: Groq TTFT: $\approx 40-60\text{ms}$; OpenAI TTFT: $\approx 600-1200\text{ms}$; Local Ollama TTFT: $\approx 150-400\text{ms}$. Stream chunk throughput scales at $\mathcal{O}(T_{\text{tokens}})$.
- **Space Complexity**: $\mathcal{O}(1)$ stream buffer maintained in Node.js V8 memory.

---

### 4.3 System Design: Hybrid Edge-Cloud AI Architecture for Sub-50ms Conversational Agents

**Scenario**: DIYPC powers a real-time PC Compatibility and Part Recommendation engine. As gamers select components (motherboard, CPU, GPU, power supply), the AI must validate compatibility and suggest alternatives in $<50\text{ms}$ while handling 100k daily builds at minimum cloud cost.

```mermaid
graph TD
    ClientApp["DIYPC Web / Desktop App (Next.js + Electron)"]
    
    subgraph EdgeLayer ["Edge & Local Compute Tier"]
        LocalOllama["Local Ollama Daemon (Embedded Llama-3 8B Q4_K_M)<br/>Sub-10ms Local Part Autocomplete & Syntax Checking"]
        EdgeProxy["Cloudflare Workers Edge Router"]
    end

    subgraph FastCloudTier ["Ultra-Fast LPU Cloud Tier"]
        GroqLPU["Groq LPU Cluster (Llama-3.3 70B Versatile)<br/>500 Tokens/sec Real-Time Compatibility Matrix"]
    end

    subgraph DeepCloudTier ["Frontier Cloud Tier"]
        FrontierCloud["OpenAI / Gemini 2.5 Pro<br/>Complex Multi-Part Thermodynamic & Bottleneck Simulations"]
    end

    ClientApp -->|1. Offline / Real-time typing| LocalOllama
    ClientApp -->|2. High-speed Validation Request| EdgeProxy
    
    EdgeProxy -->|Low Latency (<50ms)| GroqLPU
    EdgeProxy -.->|On Deep Physics / RAG Query| FrontierCloud
```

---

### 4.4 Real-World Root Cause Analysis: Ollama Memory Thrashing & OOM Crash

#### Incident Post-Mortem:
- **Symptom**: On DIYPC’s local development and edge deployment nodes (macOS M2 Max 32GB), the Ollama process crashed with `SIGKILL` (Out Of Memory) whenever multi-turn chat sessions exceeded 10 turns.
- **Triage & System Logs**:
  - `top` and `vm_stat` showed unified memory consumption spiking from 6GB to 31.8GB before the kernel OOM killer terminated the `ollama_llama_server` binary.
  - Modelfile inspection revealed `PARAMETER num_ctx 32768` configured on a 70B Q4_K_M model without layer offload constraints.
- **Root Cause**:
  1. **KV Cache Overhead on Unified Memory**: At 32k context, the self-attention KV cache allocated 18GB of unified memory on top of the 40GB model footprint, instantly exhausting physical memory.
  2. **Uncapped Concurrent Turn Spawns**: Each incoming HTTP request to `localhost:11434` spawned an independent KV cache context without queue limits.
- **The Fix**:
  1. Clamped `num_ctx` to `8192` (sufficient for PC build validation).
  2. Configured Ollama environment variables: `OLLAMA_NUM_PARALLEL=2` and `OLLAMA_MAX_LOADED_MODELS=1`.
  3. Enforced client-side sliding window pruning to retain only the last 6 component selections.
- **Outcome**: Memory usage stabilized at a constant 8.4GB; zero OOM crashes over 100,000 simulated build evaluations.

---

## 5. Common Anti-Patterns & Interviewer Traps

```typescript
// ❌ Anti-Pattern 1: Setting num_ctx to Max Limit on Local Ollama Without Sizing
const res = await fetch('http://localhost:11434/api/generate', {
	method: 'POST',
	body: JSON.stringify({
		model: 'llama3:70b',
		options: { num_ctx: 131072 } // TRAP: Allocates >40GB for KV cache alone, crashing host OS!
	})
});
// FIX: Calculate exact VRAM headroom and size num_ctx strictly (e.g. 4096 or 8192).

// ❌ Anti-Pattern 2: Hardcoding OpenAI URLs without Configurable BaseURL
// TRAP: Prevents zero-downtime switching to Groq LPU or local Ollama endpoints.
// FIX: Always abstract baseURL and model name into environment configuration.

// ❌ Anti-Pattern 3: Assuming Groq Supports Custom Embedding Endpoints
// TRAP: Groq excels at sequential token generation on LPUs, but does not provide traditional dense vector databases.
// FIX: Use dedicated vector providers (Qdrant, Pinecone) or local fast embeddings (e.g. nomic-embed-text via Ollama).
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 DIYPC (Real-Time Hardware Compatibility Engine & Local RAG)
- **Situation**: DIYPC users constructing custom PC builds experienced annoying 3-second lag on compatibility checks when relying solely on cloud LLMs, degrading the interactive shopping experience.
- **Task**: Reduce compatibility verification latency to $<100\text{ms}$ while eliminating cloud API costs for routine queries.
- **Action**: Architected a hybrid inference engine using Groq LPUs (`llama-3.3-70b`) for lightning-fast sub-80ms cloud validation, paired with local Ollama (`llama3:8b-instruct-q4_K_M`) for offline component autocomplete. Built an automated fallback circuit breaker in TypeScript.
- **Result**: Reduced end-to-end component validation latency from $3,200\text{ms}$ to $68\text{ms}$ (97.8% reduction), enabled 100% offline builder capability, and decreased monthly OpenAI cloud API expenditures by 84%.

### 📌 Lekhan (Local AI Fallback Mode)
- **Situation**: Enterprise users in privacy-sensitive legal and financial domains required complete air-gapped data confidentiality without sending document text to third-party cloud APIs.
- **Task**: Build an offline-first AI workspace mode capable of running on local user workstations.
- **Action**: Integrated an Ollama client adapter supporting GGUF quantized models with automated Metal/CUDA hardware detection, dynamic `num_ctx` memory scaling, and unified streaming interfaces.
- **Result**: Delivered 100% offline privacy compliance with zero cloud data transmission, sustaining 42 tokens/sec on standard Apple Silicon M-series hardware.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Groq LPU vs. GPU**: Groq replaces GPU DRAM/HBM with **on-chip SRAM** ($80\text{ TB/s}$ bandwidth), eliminating memory bandwidth bottlenecks to achieve **500-800+ tokens/sec**.
- **GGUF Quantization Tiers**:
  - `FP16`: 16-bit float, baseline quality, $2\text{ bytes/param}$.
  - `Q8_0`: 8-bit, negligible quality loss, $1\text{ byte/param}$.
  - `Q4_K_M`: 4-bit medium K-quant, optimal balance of VRAM savings and perplexity (standard for production).
- **VRAM Sizing Rule**: $\text{VRAM (GB)} \approx (\text{Params in B} \times \frac{\text{Bits}}{8}) \times 1.25$.
- **Ollama Configuration Keys**:
  - `num_ctx`: Context window size (do not set higher than needed; KV cache scales linearly with VRAM).
  - `num_gpu`: Number of layers to offload to GPU/Metal.
  - `temperature`: Lower ($0.1-0.3$) for deterministic extraction; higher ($0.7$) for creative text.
- **Hybrid Fallback Hierarchy**: Groq LPU (Speed) $\rightarrow$ Cloud OpenAI/Gemini (Deep Reasoning & Multimodal) $\rightarrow$ Local Ollama (Privacy & Offline Fallback).
