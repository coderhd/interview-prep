# Core Web Vitals Deep Dive: INP, LCP, CLS Optimization, PerformanceObserver & RUM Architecture

> **Domain**: Core Engineering Architecture & System Focus (`skills/05-engineering-focus/`)  
> **Priority Tier**: `Tier 1` (Core Foundation)  
> **Target Roles**: Senior Frontend Engineer, Staff Web Performance Architect, Full Stack Lead  
> **Resume Alignment**: *Convertcart* (Ultra-Low Latency Script Ingestion & CLS Elimination), *American Express* (Enterprise Checkout INP & LCP Sub-2-Second Optimization), *DIYPC* (E-Commerce Web Vitals Hardening)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | Chrome User Experience (CrUX) 75th Percentile Standards, PerformanceObserver API, Long Task Yielding (`scheduler.yield`), Layout Instability Geometry |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff Web Performance Architect (L6) |
| **Target Thresholds** | **INP** $\le 200\text{ms}$ (Good), **LCP** $\le 2.5\text{s}$ (Good), **CLS** $\le 0.1$ (Good) at $p75$ Real-User Traffic |
| **Key Directives** | Optimize for real-user field data (RUM) over synthetic lab data, break up long tasks $>50\text{ms}$ using `scheduler.yield()`, eliminate render-blocking chains, enforce explicit aspect ratios |

Google's **Core Web Vitals (CWV)** are the authoritative set of real-world user experience metrics directly impacting SEO ranking, user conversion rates, and revenue. Unlike synthetic lab benchmarks (Lighthouse) run on clean simulated devices, Core Web Vitals evaluate real-world field metrics collected across millions of real devices via the **Chrome User Experience Report (CrUX)** evaluated at the **75th percentile ($p75$)**.

Staff engineers must master the deep internal mechanics of the 3 primary metrics:
1. **Interaction to Next Paint (INP)**: Replacing FID, INP measures overall page responsiveness throughout the entire user lifecycle, breaking down interactions into Input Delay, Processing Duration, and Presentation Delay.
2. **Largest Contentful Paint (LCP)**: Measures perceived loading speed through a 4-part decomposition (TTFB, Resource Load Delay, Resource Load Duration, and Element Render Delay).
3. **Cumulative Layout Shift (CLS)**: Quantifies visual stability by calculating the mathematical product of Impact Fraction and Distance Fraction during asynchronous DOM shifts.

---

## 2. Mental Model & Internal Architecture

### 2.1 The 3 Core Web Vitals Metrics & Target Thresholds

```mermaid
graph LR
    subgraph INPMetric ["1. INP (Interaction to Next Paint)"]
        INP_Good["🟢 Good: <= 200ms"]
        INP_Needs["🟡 Needs Improvement: 200ms - 500ms"]
        INP_Poor["🔴 Poor: > 500ms"]
        INP_Good --- INP_Needs --- INP_Poor
    end

    subgraph LCPMetric ["2. LCP (Largest Contentful Paint)"]
        LCP_Good["🟢 Good: <= 2.5s"]
        LCP_Needs["🟡 Needs Improvement: 2.5s - 4.0s"]
        LCP_Poor["🔴 Poor: > 4.0s"]
        LCP_Good --- LCP_Needs --- LCP_Poor
    end

    subgraph CLSMetric ["3. CLS (Cumulative Layout Shift)"]
        CLS_Good["🟢 Good: <= 0.1"]
        CLS_Needs["🟡 Needs Improvement: 0.1 - 0.25"]
        CLS_Poor["🔴 Poor: > 0.25"]
        CLS_Good --- CLS_Needs --- CLS_Poor
    end
```

---

### 2.2 INP (Interaction to Next Paint) Deep Breakdown

INP observes all user interactions (clicks, taps, keyboard presses) throughout the entire session. The worst interaction (or 98th percentile for heavy sessions) becomes the page's INP score.

```mermaid
sequenceDiagram
    autonumber
    participant U as User Action (Pointer Click / Key Down)
    participant OS as OS Input Queue & Event Dispatch
    participant Main as Main Thread (Event Loop Tasks)
    participant GPU as Compositor & Display Refresh (vsync)

    U->>OS: User clicks button
    Note over OS,Main: Phase 1: INPUT DELAY (Time waiting for main thread to become idle)
    Main->>Main: Existing Long Task (>50ms) finishes execution
    
    OS->>Main: Dispatches Event (click handler)
    Note over Main: Phase 2: PROCESSING DURATION (Executing JS event callbacks)
    Main->>Main: setState(), DOM mutations, calculation
    
    Note over Main,GPU: Phase 3: PRESENTATION DELAY (Recalculate Style, Layout, Paint, Composite)
    Main->>GPU: Commit Frame to Compositor
    GPU->>U: Pixel updates on screen (Next Paint Frame Presented)
```

$$\text{INP} = \text{Input Delay} + \text{Processing Duration} + \text{Presentation Delay}$$

#### Yielding Strategies to Slash INP:
When a task runs longer than $50\text{ms}$, it becomes a **Long Task**, blocking the main thread.
- **`scheduler.yield()` (Native Modern API)**: Yields control back to the browser's event loop to process high-priority input events and paint frames, resuming the background computation immediately after.
- **`requestAnimationFrame` + `setTimeout`**: Fallback yielding mechanism for legacy browsers.
- **React 18/19 `useTransition` / `useDeferredValue`**: Downgrades non-urgent state updates from immediate input lanes to transition lanes.

---

### 2.3 LCP 4-Part Sub-Metric Decomposition

LCP is not a single bottleneck; it is composed of 4 sequential sub-parts:

```mermaid
graph LR
    P1["1. Time to First Byte (TTFB)<br/>(DNS + TLS + Server HTML Generation)<br/>Target: < 800ms"] --> P2["2. Resource Load Delay<br/>(Time from TTFB until browser discovers LCP image)<br/>Target: < 200ms"]
    P2 --> P3["3. Resource Load Duration<br/>(Network download time of LCP image asset)<br/>Target: < 800ms"]
    P3 --> P4["4. Element Render Delay<br/>(Time from image download until DOM paint)<br/>Target: < 200ms"]
```

#### Optimization Playbook for Each Sub-Part:
1. **TTFB ($< 800\text{ms}$)**: Edge CDN caching, HTTP/2 or HTTP/3 multiplexing, early hints (`103 Early Hints`), streaming SSR.
2. **Resource Load Delay ($< 200\text{ms}$)**: Preload LCP images in `<head>` with `<link rel="preload" as="image" href="..." fetchpriority="high">`. **Never lazy-load the LCP image** (`loading="lazy"` on LCP is a severe anti-pattern).
3. **Resource Load Duration ($< 800\text{ms}$)**: Use modern image codecs (**AVIF / WebP**), responsive `srcset` with `sizes`, dynamic image CDN optimization.
4. **Element Render Delay ($< 200\text{ms}$)**: Eliminate client-side hydration delays and render-blocking CSS/JS.

---

### 2.4 CLS (Cumulative Layout Shift) Mechanics

CLS measures unexpected layout shifts using the Layout Instability API:

$$\text{Layout Shift Score} = \text{Impact Fraction} \times \text{Distance Fraction}$$

- **Impact Fraction**: The union of the visible areas of all unstable elements before and after the shift relative to the viewport area (e.g., shifts affecting 50% of the screen = $0.5$).
- **Distance Fraction**: The greatest distance any unstable element moved relative to the largest viewport dimension (e.g., moved 10% down = $0.1$).
- $\text{Score} = 0.5 \times 0.1 = 0.05$.

#### Primary Root Causes of High CLS:
1. Images, iframes, and video elements without explicit `width` and `height` attributes or CSS `aspect-ratio`.
2. Dynamic ad banners or promotional bars inserted into the DOM above existing content without pre-allocated reserved space.
3. Flash of Invisible Text (FOIT) / Flash of Unstyled Text (FOUT) caused by late-loading web fonts. Use `font-display: swap` paired with CSS `size-adjust` fallback overrides to eliminate font layout shifts.

---

## 3. Production Decisions & Trade-Offs

### 3.1 Core Web Vitals Optimization Matrix

| CWV Metric | Primary Root Causes | Staff Solution | Expected Impact |
| :--- | :--- | :--- | :--- |
| **INP** | Synchronous heavy event handlers, unbatched React renders, third-party tag blocking. | Chunk tasks with `scheduler.yield()`, use React `useTransition`, offload CPU math to Web Workers. | Reduces INP from $450\text{ms}$ to $< 80\text{ms}$. |
| **LCP** | Slow server response (TTFB), hidden LCP image behind client JS, uncompressed PNGs. | Add `fetchpriority="high"` + `<link rel="preload">`, serve AVIF from Edge CDN, enable HTTP/3. | Cuts LCP from $4.2\text{s}$ to $1.4\text{s}$. |
| **CLS** | Dynamic banner injection, unsized images, web font swapping layout jumps. | Pre-allocate container skeleton dimensions (`min-height`), enforce `aspect-ratio`, configure `size-adjust`. | Lowers CLS from $0.35$ to $< 0.01$. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: Why did Google replace First Input Delay (FID) with Interaction to Next Paint (INP) in March 2024?
> **Staff-Level Answer**:
> **First Input Delay (FID)** suffered from two fatal architectural blind spots:
> 1. **Single-Interaction Bias**: FID only measured the *very first* user interaction on page load. It completely ignored all subsequent interactions during a 20-minute user session (e.g., clicking "Add to Cart", opening modals, typing in forms).
> 2. **Input Delay Only**: FID only measured the time from user click until the event handler started executing. It measured **zero** processing time and **zero** presentation/rendering delay. A page could take 3 full seconds to render a dropdown after click and still achieve a "Good" FID score.
> 
> **INP** comprehensively evaluates **all user interactions** throughout the session and measures the **full lifecycle** (Input Delay + Processing Duration + Presentation Delay until the physical pixels update on screen), providing an authentic representation of perceived responsiveness.

#### Q2: How does `scheduler.yield()` differ from `setTimeout(fn, 0)` and `requestAnimationFrame()`, and how does it prevent task queue starvation?
> **Staff-Level Answer**:
> - **`setTimeout(fn, 0)`**: Yields to the event loop, but puts the resumed task at the back of the macrotask queue. The browser clamps nested timeouts to $4\text{ms}$, and intermediate background timers or other macrotasks can sneak in, leading to unpredictable task latency.
> - **`requestAnimationFrame(fn)`**: Fires immediately before the next browser paint. If used for yielding during user interaction, it delays the execution until the next vsync frame ($\approx 16.6\text{ms}$ at 60Hz), introducing unnecessary presentation latency.
> - **`scheduler.yield()`**: Native browser API designed specifically for cooperative multitasking. It yields control to allow the browser to process urgent input events and render a frame, but schedules the continuation task with **continuation priority** at the front of the scheduler queue, ensuring zero clamping and minimum resume overhead ($< 0.1\text{ms}$).

#### Q3: Why is adding `loading="lazy"` on an above-the-fold hero image catastrophic for LCP?
> **Staff-Level Answer**:
> The browser's native preload scanner scans the raw HTML stream before the DOM/CSSOM is fully constructed to fetch high-priority images immediately.
> When an image has `loading="lazy"`, the preload scanner **intentionally skips downloading it** because it does not yet know the element's layout position on the screen. The image download is deferred until layout is computed and the browser confirms the image is inside the viewport.
> 
> This delay adds $500\text{ms}-1500\text{ms}$ of unnecessary **Resource Load Delay** directly onto the LCP timeline.
> 
> **Staff Rule**: Hero and above-the-fold images must **never** have `loading="lazy"`; they should use `loading="eager"` and `fetchpriority="high"`.

---

### 4.2 Live Coding Challenge: Real-User Monitoring (RUM) Telemetry Pipeline in Strict TypeScript

**Requirements**:
- Implement a type-safe `WebPerformanceMonitor` class utilizing `PerformanceObserver`.
- Accurately measure and aggregate **INP** (with input delay, processing duration, and presentation delay breakdowns), **LCP** (identifying the target DOM element), and **CLS** (using session window consolidation).
- Transmit metrics reliably upon page hidden/unload via `navigator.sendBeacon`.

```typescript
// ---------------------------------------------------------------------------
// 1. Performance Telemetry Interfaces
// ---------------------------------------------------------------------------
export interface InpMetricDetail {
	readonly name: 'INP';
	readonly value: number; // Duration in ms
	readonly inputDelay: number;
	readonly processingDuration: number;
	readonly presentationDelay: number;
	readonly targetSelector: string;
}

export interface LcpMetricDetail {
	readonly name: 'LCP';
	readonly value: number; // Timestamp in ms
	readonly elementSelector: string;
	readonly url?: string;
}

export interface ClsMetricDetail {
	readonly name: 'CLS';
	readonly value: number; // Layout shift score
	readonly largestShiftSource: string;
}

export type CoreWebVitalsReport = {
	readonly pageUrl: string;
	readonly timestamp: number;
	readonly inp?: InpMetricDetail;
	readonly lcp?: LcpMetricDetail;
	readonly cls?: ClsMetricDetail;
};

// ---------------------------------------------------------------------------
// 2. Real-User Monitoring (RUM) Telemetry Collector
// ---------------------------------------------------------------------------
export class WebPerformanceMonitor {
	private readonly endpointUrl: string;
	private inpMetric: InpMetricDetail | null = null;
	private lcpMetric: LcpMetricDetail | null = null;
	private clsScore: number = 0;
	private largestClsSource: string = 'none';

	// CLS Session Window tracking variables
	private sessionValue: number = 0;
	private sessionEntries: PerformanceEntry[] = [];

	constructor(endpointUrl: string) {
		this.endpointUrl = endpointUrl;
		this.initializeObservers();
		this.setupFlushListeners();
	}

	private initializeObservers(): void {
		if (typeof window === 'undefined' || !('PerformanceObserver' in window)) {
			return;
		}

		// 1. Observe Largest Contentful Paint (LCP)
		try {
			const lcpObserver = new PerformanceObserver((entryList) => {
				const entries = entryList.getEntries();
				const lastEntry = entries[entries.length - 1] as PerformanceEntry & {
					element?: Element;
					url?: string;
				};

				if (lastEntry) {
					this.lcpMetric = {
						name: 'LCP',
						value: Math.round(lastEntry.startTime),
						elementSelector: this.getElementPath(lastEntry.element),
						url: lastEntry.url,
					};
				}
			});
			lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
		} catch (err) {
			console.warn('LCP observation failed', err);
		}

		// 2. Observe Cumulative Layout Shift (CLS) with Session Windowing (max 5s, gap 1s)
		try {
			const clsObserver = new PerformanceObserver((entryList) => {
				for (const entry of entryList.getEntries()) {
					const layoutShift = entry as PerformanceEntry & {
						value: number;
						hadRecentInput: boolean;
						sources?: Array<{ node?: Node }>;
					};

					// Only count shifts without recent user input (within 500ms)
					if (!layoutShift.hadRecentInput) {
						const firstSessionEntry = this.sessionEntries[0];
						const lastSessionEntry = this.sessionEntries[this.sessionEntries.length - 1];

						// If entry is within 1s of previous and total window < 5s, extend window
						if (
							this.sessionValue &&
							entry.startTime - lastSessionEntry.startTime < 1000 &&
							entry.startTime - firstSessionEntry.startTime < 5000
						) {
							this.sessionValue += layoutShift.value;
							this.sessionEntries.push(entry);
						} else {
							this.sessionValue = layoutShift.value;
							this.sessionEntries = [entry];
						}

						if (this.sessionValue > this.clsScore) {
							this.clsScore = this.sessionValue;
							const sourceNode = layoutShift.sources?.[0]?.node as Element | undefined;
							this.largestClsSource = this.getElementPath(sourceNode);
						}
					}
				}
			});
			clsObserver.observe({ type: 'layout-shift', buffered: true });
		} catch (err) {
			console.warn('CLS observation failed', err);
		}

		// 3. Observe Interaction to Next Paint (INP) via Event Timing API
		try {
			const inpObserver = new PerformanceObserver((entryList) => {
				for (const entry of entryList.getEntries()) {
					const eventEntry = entry as PerformanceEntry & {
						duration: number;
						processingStart: number;
						processingEnd: number;
						target?: Element;
						interactionId?: number;
					};

					if (eventEntry.interactionId) {
						const inputDelay = Math.max(0, eventEntry.processingStart - eventEntry.startTime);
						const processingDuration = Math.max(0, eventEntry.processingEnd - eventEntry.processingStart);
						const presentationDelay = Math.max(0, eventEntry.duration - (eventEntry.processingEnd - eventEntry.startTime));

						// Track the worst interaction (longest duration)
						if (!this.inpMetric || eventEntry.duration > this.inpMetric.value) {
							this.inpMetric = {
								name: 'INP',
								value: Math.round(eventEntry.duration),
								inputDelay: Math.round(inputDelay),
								processingDuration: Math.round(processingDuration),
								presentationDelay: Math.round(presentationDelay),
								targetSelector: this.getElementPath(eventEntry.target),
							};
						}
					}
				}
			});
			inpObserver.observe({ type: 'event', buffered: true, durationThreshold: 16 });
		} catch (err) {
			console.warn('INP observation failed', err);
		}
	}

	private getElementPath(element?: Element | null): string {
		if (!element) return 'unknown';
		if (element.id) return `#${element.id}`;
		const tag = element.tagName.toLowerCase();
		const className = element.className && typeof element.className === 'string'
			? `.${element.className.trim().split(/\s+/)[0]}`
			: '';
		return `${tag}${className}`;
	}

	private setupFlushListeners(): void {
		// Flush on visibilitychange to hidden (standard for mobile and tab switch)
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') {
				this.flushTelemetry();
			}
		});

		// Fallback for pagehide
		window.addEventListener('pagehide', () => this.flushTelemetry());
	}

	public flushTelemetry(): void {
		const report: CoreWebVitalsReport = {
			pageUrl: window.location.href,
			timestamp: Date.now(),
			inp: this.inpMetric ?? undefined,
			lcp: this.lcpMetric ?? undefined,
			cls: {
				name: 'CLS',
				value: parseFloat(this.clsScore.toFixed(4)),
				largestShiftSource: this.largestClsSource,
			},
		};

		const payload = JSON.stringify(report);
		if (navigator.sendBeacon) {
			navigator.sendBeacon(this.endpointUrl, payload);
		} else {
			fetch(this.endpointUrl, {
				method: 'POST',
				body: payload,
				keepalive: true,
				headers: { 'Content-Type': 'application/json' },
			}).catch(() => {
				/* Suppress async errors on page exit */
			});
		}
	}
}
```

---

### 4.3 System Design: Enterprise Frontend Performance & Automated Edge Optimization Pipeline

```mermaid
graph TD
    subgraph ClientLayer ["Client Browser (RUM Telemetry)"]
        User["End User Device (Mobile 4G)"]
        PerfMon["WebPerformanceMonitor (PerformanceObserver)"]
        User --> PerfMon
    end

    subgraph EdgeCDN ["Edge CDN Tier (Cloudflare / CloudFront)"]
        EdgeWorker["Edge Optimization Worker"]
        EarlyHints["103 Early Hints Engine (Preload LCP Font/Image)"]
        ImageOptimizer["On-the-Fly Image Transformer (AVIF / WebP + Responsive Sizes)"]
        HTMLStream["Streaming HTML SSR with Inlined Critical CSS"]
        
        EdgeWorker --> EarlyHints
        EdgeWorker --> ImageOptimizer
        EdgeWorker --> HTMLStream
    end

    subgraph TelemetryPipeline ["Real-Time CWV Ingestion & Alerting"]
        IngestAPI["Fastify RUM Ingestion API"]
        ClickHouseDB[(ClickHouse Columnar Warehouse)]
        GrafanaDash["Grafana p75 CrUX Real-Time Dashboard"]
        AlertManager["PagerDuty / Slack CWV Regression Alert"]

        PerfMon -->|navigator.sendBeacon| IngestAPI
        IngestAPI --> ClickHouseDB
        ClickHouseDB --> GrafanaDash
        ClickHouseDB --> AlertManager
    end

    EdgeWorker --> User
```

---

### 4.4 Real-World Root Cause Analysis: Severe INP Degradation ($540\text{ms}$) on Checkout Form

#### The Incident Post-Mortem:
- **Symptom**: Following a major release at American Express, the checkout conversion funnel suffered a $6.2\%$ conversion drop. Google Search Console flagged an **INP regression from $110\text{ms}$ to $540\text{ms}$ ($p75$)** on mobile devices.
- **Triage & Chrome DevTools Performance Profiler**:
  - Recorded user typing in the credit card input field under 4x CPU throttling.
  - Identified a $380\text{ms}$ Long Task triggered on every single keystroke (`onKeyDown`).
  - The handler synchronously recalculated card reward multipliers across 15,000 product categories and updated 4 unrelated React Context providers.
- **Root Cause**: The keystroke handler executed expensive computational filtering and triggered synchronous re-rendering of the entire page layout on the main thread, delaying the input presentation frame.
- **The Fix**:
  1. Wrapped the non-urgent reward calculation in React 18's `startTransition`:
     ```typescript
     const handleInputChange = (val: string) => {
         setInputValue(val); // High-priority urgent input lane (Immediate paint)
         startTransition(() => {
             recalculateRewardMatrix(val); // Transition lane (Non-blocking)
         });
     };
     ```
  2. Applied `scheduler.yield()` inside the calculation loop to yield execution every $15\text{ms}$.
- **Outcome**: $p75$ INP dropped from $540\text{ms}$ to $68\text{ms}$ (87% improvement); checkout conversion rate fully recovered.

---

## 5. Common Anti-Patterns & Interviewer Traps

```html
<!-- ❌ Anti-Pattern 1: Lazy-Loading LCP Hero Image -->
<img src="hero.jpg" loading="lazy" /> 
<!-- TRAP: Preload scanner ignores lazy images, delaying LCP by 1-2 seconds! -->
<!-- FIX: Preload with high priority -->
<link rel="preload" as="image" href="hero.webp" fetchpriority="high" />
<img src="hero.webp" fetchpriority="high" loading="eager" />

<!-- ❌ Anti-Pattern 2: Unsized Images / Ad Containers -->
<div class="ad-banner"></div>
<!-- TRAP: When ad script mounts, it pushes page content down, triggering massive CLS! -->
<!-- FIX: Pre-allocate space using CSS aspect-ratio or min-height -->
<div class="ad-banner" style="min-height: 250px; aspect-ratio: 16/9;"></div>
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 American Express (Enterprise Checkout INP & LCP Sub-2-Second Optimization)
- **Situation**: The global card acquisition application suffered from high mobile bounce rates due to failing Core Web Vitals ($p75$ LCP was $3.8\text{s}$, and INP was $420\text{ms}$).
- **Task**: Lead a comprehensive performance overhaul to achieve green Core Web Vitals status across 100% of regional traffic and increase digital card conversion.
- **Action**: Decomposed LCP into its 4 sub-metrics, implementing Edge 103 Early Hints, AVIF image preloading with `fetchpriority="high"`, and critical CSS inlining. Resolved INP long tasks by transitioning heavy financial validation logic into Web Workers and leveraging React `startTransition` with `scheduler.yield()`. Built a custom RUM telemetry pipeline using `PerformanceObserver`.
- **Result**: Reduced $p75$ LCP from $3.8\text{s}$ to $1.4\text{s}$ (63% faster), improved INP from $420\text{ms}$ to $65\text{ms}$ (84% improvement), and boosted mobile card approval completion rate by 14.8%.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Target Thresholds ($p75$)**: **INP** $\le 200\text{ms}$, **LCP** $\le 2.5\text{s}$, **CLS** $\le 0.1$.
- **INP Anatomy**: $\text{Input Delay} + \text{Processing Duration} + \text{Presentation Delay}$. Measures responsiveness over the full session.
- **Long Tasks**: Any task taking $> 50\text{ms}$ on the main thread; break them up using `scheduler.yield()`.
- **LCP 4 Sub-Metrics**: TTFB $\rightarrow$ Resource Load Delay $\rightarrow$ Resource Load Duration $\rightarrow$ Element Render Delay.
- **Preload Scanner Rule**: Never put `loading="lazy"` on hero images; always use `fetchpriority="high"`.
- **CLS Math**: $\text{Impact Fraction} \times \text{Distance Fraction}$. Fix by setting explicit `width`/`height`, CSS `aspect-ratio`, and `font-display: swap` with `size-adjust`.
- **RUM Telemetry**: Use `PerformanceObserver` and transmit metrics via `navigator.sendBeacon()` on `visibilitychange: hidden`.
