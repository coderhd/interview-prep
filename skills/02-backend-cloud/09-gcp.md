# Google Cloud Platform (GCP) Deep Dive: Cloud Run, Pub/Sub, Storage & Serverless Architecture

> **Domain**: Backend, Cloud & Data Engineering (`skills/02-backend-cloud/`)  
> **Priority Tier**: `Tier 3` (Specialized Cloud Infrastructure)  
> **Target Roles**: Senior Cloud / Full Stack Engineer, Platform Architect, Senior Backend Engineer  
> **Resume Alignment**: *Convertcart* (GCP Cloud Run & Pub/Sub Event Ingestion Pipeline Processing 40M+ Events/Day), *VahanSaathi* (Serverless Telemetry & Cloud Storage Engine)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | Knative Serverless Container Runtime (Cloud Run / gVisor), Global Pub/Sub Messaging Backbone, Google Cloud Storage (GCS) V4 Signed URLs |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) Cloud Architect |
| **Runtime Environment** | GCP Cloud Run, Cloud Functions Gen 2, Cloud Pub/Sub, Cloud Storage, Secret Manager, Cloud SQL |
| **Key Directives** | Maximize container concurrency, enforce Pub/Sub consumer idempotency, authenticate via Workload Identity (zero static keys) |

Google Cloud Platform (GCP) provides an enterprise-grade infrastructure ecosystem optimized for developer velocity and massive data scale. At the core of modern GCP architecture is **Cloud Run**—a fully managed container execution runtime built on Knative and hardened with **gVisor sandboxing** that supports multi-concurrency per container instance (unlike AWS Lambda's single-concurrency model). Designing high-throughput, serverless backends on GCP requires deep understanding of Cloud Run autoscaling dynamics, Pub/Sub at-least-once message delivery and dead-lettering, direct-to-bucket GCS V4 signed URL uploads, and private Serverless VPC peering to Cloud SQL.

---

## 2. Mental Model & Internal Architecture

### 2.1 Cloud Run Internals: Knative, gVisor & Multi-Concurrency

Unlike traditional FaaS engines that spin up a separate runtime process for each concurrent request, Cloud Run is a **container-based serverless engine** capable of handling up to **1,000 concurrent HTTP requests per container instance**.

```mermaid
graph TD
    subgraph GCPInfrastructure ["Google Cloud Global Infrastructure"]
        GFE["Google Frontend (GFE) / Cloud Load Balancing"]
        Autoscaler["Cloud Run Autoscaler & Envoy Ingress Proxy"]
    end

    subgraph ContainerInstance ["Cloud Run Container Instance (gVisor Sandbox)"]
        gVisor["gVisor Sentry / Gofer (User-Space Kernel Boundary)"]
        
        subgraph NodeProcess ["Node.js / Go Server (PID 1)"]
            Worker["HTTP Server (Express / Fastify)"]
            Req1["Request 1"]
            Req2["Request 2"]
            ReqN["Request N (up to concurrency limit, e.g. 80)"]
            
            Worker --> Req1
            Worker --> Req2
            Worker --> ReqN
        end
    end

    GFE --> Autoscaler
    Autoscaler --> gVisor
    gVisor --> NodeProcess

    classDef gcp fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef container fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    class GFE,Autoscaler gcp;
    class gVisor,NodeProcess container;
```

#### Key Architecture Concepts:
1. **gVisor Sandboxing**: Cloud Run wraps containers inside gVisor (`runsc`), an application kernel written in Go that intercepts and handles Linux system calls in user-space, providing hypervisor-level security isolation with container-level startup speed.
2. **Concurrency (`--concurrency`)**: Specifies how many simultaneous requests a single container instance can process (default 80, max 1000). Autoscaler provisions additional container instances only when average concurrency per instance exceeds the target.
3. **CPU Allocation Models**:
   - **Request-Based CPU (Default)**: CPU is throttled down to nearly zero when no requests are being processed. Background threads outside request handlers will freeze!
   - **Always-Allocated CPU**: CPU is permanently available, allowing background polling, WebSockets, or cron tasks to run continuously.

---

### 2.2 Cloud Pub/Sub Messaging Architecture

Cloud Pub/Sub is a globally distributed, horizontally scalable asynchronous messaging service providing **at-least-once delivery**.

```mermaid
sequenceDiagram
    autonumber
    participant Publisher as Ingestion Service (Publisher)
    participant Topic as Cloud Pub/Sub Topic
    participant Sub as Subscription (Pull / Push Worker)
    participant Consumer as Downstream Worker Service
    participant DLQ as Dead Letter Topic (DLQ)

    Publisher->>Topic: publish({ data: payload, orderingKey: "account_123" })
    Topic->>Sub: Replicate message across multi-region storage
    Sub->>Consumer: Deliver message (ACK Deadline: 30s)
    
    alt Successful Processing
        Consumer->>Consumer: Execute idempotent business logic
        Consumer->>Sub: Acknowledge message (ack())
        Sub->>Sub: Remove message from queue
    else Processing Failure / Crash
        Consumer-->>Sub: NACK or ACK Deadline Expires
        Note over Sub: Exponential Backoff Retry (5s -> 10s -> 20s)
        Sub->>Consumer: Redeliver message (Attempt 2, 3...)
    else Max Retries Exceeded (e.g. 5 failures)
        Sub->>DLQ: Route poison pill message to Dead Letter Queue
        DLQ->>DLQ: Retain for manual inspection & alerting
    end
```

#### Delivery & Ordering Guarantees:
1. **At-Least-Once Delivery**: Due to network retries, a single message may be delivered more than once. Consumers **must be idempotent**.
2. **Ordering Keys (`orderingKey`)**: When messages are published with the same ordering key, Pub/Sub delivers them strictly in order to the subscriber as long as acknowledgment deadlines are met.
3. **Dead-Letter Topics (DLT)**: Automatically redirects failing messages after $N$ unsuccessful delivery attempts to prevent poison-pill messages from blocking subscriber throughput.

---

### 2.3 Cloud Storage (GCS) V4 Signed URLs Pipeline

To prevent API gateways from becoming bandwidth bottlenecks during large file uploads (e.g., videos, telemetry logs, high-res images), clients upload directly to GCS via **V4 HMAC Signed URLs**.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Frontend Browser / Mobile App
    participant API as Cloud Run Backend API
    participant IAM as GCP IAM / Service Account
    participant GCS as Google Cloud Storage (GCS Bucket)

    Client->>API: POST /api/v1/uploads/request-url { filename, contentType }
    API->>IAM: Sign V4 Upload URL with Service Account Credentials (TTL 15 min)
    IAM-->>API: Return signed URL: https://storage.googleapis.com/bucket/file.png?X-Goog-Signature=...
    API-->>Client: HTTP 200 OK { uploadUrl }

    Note over Client,GCS: Direct Browser-to-GCS Binary Transfer (Bypasses Backend API entirely!)
    Client->>GCS: HTTP PUT /bucket/file.png (Binary Body Payload)
    GCS->>GCS: Verify V4 Signature & Write Object
    GCS-->>Client: HTTP 200 OK (Upload Complete)
    
    GCS-.->|Eventarc / PubSub Notification| API: ObjectCreated Notification Trigger
```

---

## 3. Production Decisions & Trade-Offs

### 3.1 Architectural Trade-Off Matrix

| Strategy / Service | When to Adopt | When to Avoid | Cost & Latency Impact | Failure Modes & Mitigations |
| :--- | :--- | :--- | :--- | :--- |
| **Cloud Run (Request-Based CPU)** | Stateless HTTP APIs, event-driven webhooks, microservices with bursty/intermittent traffic. | Stateful long-lived WebSocket clusters, high-frequency background worker loops. | Scale-to-zero saves $80\%+$ cloud cost; cold start $\approx 400-800\text{ms}$. | **Background Task Freezing**: Ensure all async promises complete before returning the HTTP response. |
| **Cloud Run (Always-Allocated CPU)** | WebSocket servers, persistent connection gateways, background queue pollers. | Purely episodic webhooks or low-frequency batch triggers. | Billed continuously for allocated CPU/RAM regardless of traffic. | **Idle Cost**: Use request-based CPU unless persistent threads are strictly required. |
| **Pub/Sub Push vs Pull** | *Push*: Cloud Run / Serverless endpoints.<br/>*Pull*: Long-running GKE pods or high-throughput batch consumers. | *Push*: Batch workers that cannot handle sudden HTTP traffic spikes.<br/>*Pull*: Scale-to-zero serverless APIs. | Push converts messages into standard HTTP POST calls. | **Push Throttling**: Configure maximum push concurrency and rate limits on subscription. |
| **Workload Identity Federation** | Authenticating GitHub Actions CI/CD or AWS workloads to GCP without static JSON keys. | Non-cloud legacy on-premise hardware lacking OIDC identity providers. | Eliminates long-lived static service account keys completely. | **Token Expiry**: Automate short-lived STS token exchanges in deployment pipelines. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: Why does Cloud Run support multi-concurrency per container instance, and how does this change Node.js backend sizing compared to AWS Lambda?
> **Staff-Level Answer**:
> - **AWS Lambda Model**: Single-concurrency per execution environment. If 100 requests arrive concurrently, Lambda spins up 100 separate Lambda microVM instances, leading to 100x cold starts, connection pool storms on downstream databases, and linear memory billing.
> - **Cloud Run Model**: Multi-concurrency per container. A single Cloud Run container can process up to 1,000 concurrent requests over its single HTTP server port (default 80 concurrent requests).
> 
> **Impact on Node.js Sizing**:
> In Cloud Run, Node.js uses its single-threaded asynchronous libuv event loop to multiplex 80 non-blocking I/O requests concurrently within a single 1 vCPU / 512MB container instance.
> - **Sizing Rule**: For I/O-bound microservices (Postgres/Redis reads), set `concurrency = 80-100`. For CPU-intensive operations (image transforms, crypto), set `concurrency = 1-5` to avoid event loop starvation.

#### Q2: How do you achieve exactly-once processing on top of Cloud Pub/Sub's at-least-once delivery model?
> **Staff-Level Answer**:
> Cloud Pub/Sub guarantees at-least-once delivery. Network dropouts or delayed ACKs will cause duplicate message delivery.
> 
> **Staff Solution: Distributed Idempotency Filter**:
> 1. Every published message includes a unique business identifier or Pub/Sub `messageId`.
> 2. When the consumer receives a message, it executes an atomic check-and-set in Redis or PostgreSQL:
>    ```sql
>    INSERT INTO processed_messages (message_id, processed_at) 
>    VALUES (:msg_id, NOW()) 
>    ON CONFLICT (message_id) DO NOTHING;
>    ```
> 3. If the insert returns `0 rows affected`, the message is an identical duplicate: the worker **immediately acknowledges (`ack()`) the message and skips business processing**.
> 4. If the insert succeeds, the business transaction is executed, committed, and acknowledged.

#### Q3: Why is storing Service Account JSON keys in GitHub Secrets an enterprise security anti-pattern, and how does Workload Identity Federation solve it?
> **Staff-Level Answer**:
> Static Service Account JSON keys are long-lived, unrotatable credentials. If leaked in logs, code repositories, or compromised developer laptops, attackers gain permanent access until manually revoked.
> 
> **Workload Identity Federation**:
> 1. GitHub Actions issues a short-lived, cryptographically signed OIDC token for the running workflow.
> 2. The CI/CD step passes this OIDC token to Google Cloud's Security Token Service (STS).
> 3. GCP STS verifies the GitHub OIDC signature against the configured Workload Identity Pool and exchanges it for a **short-lived (1-hour) federated GCP access token**.
> 4. Zero static credentials exist to be stolen, audited, or rotated.

---

### 4.2 Live Coding Challenge: High-Throughput GCP Cloud Run / Pub/Sub DLQ & Resumable Signed URL Upload Manager

**Requirements**:
- Implement a type-safe GCP integration suite in strict TypeScript.
- Author a resilient **Cloud Pub/Sub Ingestion & Idempotent Consumer** with dead-letter queue routing and exponential backoff retry.
- Author a **Cloud Storage V4 Signed URL Generator** with content-type verification, metadata injection, and bucket lifecycle protection.

```typescript
import { PubSub, type Message, type Subscription } from '@google-cloud/pubsub';
import { Storage, type GetSignedUrlConfig } from '@google-cloud/storage';
import { createHash } from 'node:crypto';

// ============================================================================
// PART 1: RESILIENT PUBSUB INGESTION & IDEMPOTENT CONSUMER
// ============================================================================

export interface TelemetryEvent {
	readonly eventId: string;
	readonly vehicleId: string;
	readonly speed: number;
	readonly coordinates: { lat: number; lng: number };
	readonly timestamp: number;
}

export interface MockDBCache {
	setIfAbsent(key: string, ttlSeconds: number): Promise<boolean>;
}

export class PubSubTelemetryConsumer {
	private readonly pubsub: PubSub;
	private readonly subscriptionName: string;
	private readonly dbCache: MockDBCache;

	constructor(projectId: string, subscriptionName: string, dbCache: MockDBCache) {
		this.pubsub = new PubSub({ projectId });
		this.subscriptionName = subscriptionName;
		this.dbCache = dbCache;
	}

	public startListening(onProcess: (event: TelemetryEvent) => Promise<void>): Subscription {
		const subscription = this.pubsub.subscription(this.subscriptionName, {
			flowControl: {
				maxMessages: 100,
				allowExcessMessages: false
			}
		});

		subscription.on('message', async (message: Message) => {
			const messageId = message.id;
			const lockKey = `pubsub:dedup:${messageId}`;

			try {
				// Step 1: Idempotency Gate (Deduplicate at-least-once redeliveries)
				const isFirstDelivery = await this.dbCache.setIfAbsent(lockKey, 3600);
				if (!isFirstDelivery) {
					// Duplicate detected: ACK immediately and discard
					message.ack();
					return;
				}

				// Step 2: Parse and Validate Payload
				const rawData = message.data.toString('utf-8');
				const event = JSON.parse(rawData) as TelemetryEvent;

				if (!event.eventId || !event.vehicleId) {
					throw new Error('Malformed telemetry payload');
				}

				// Step 3: Execute Business Processing
				await onProcess(event);

				// Step 4: Acknowledge Message
				message.ack();
			} catch (error) {
				console.error(`Failed to process message ${messageId}:`, error);
				// NACK message to trigger Pub/Sub exponential backoff retry or DLQ routing
				message.nack();
			}
		});

		subscription.on('error', (err) => {
			console.error('Pub/Sub Subscription stream error:', err);
		});

		return subscription;
	}
}

// ============================================================================
// PART 2: GOOGLE CLOUD STORAGE V4 SIGNED URL GENERATOR
// ============================================================================

export interface SignedUploadRequest {
	readonly bucketName: string;
	readonly objectKey: string;
	readonly contentType: string;
	readonly contentLengthBytes: number;
	readonly expiresMinutes?: number;
}

export interface SignedUploadResponse {
	readonly uploadUrl: string;
	readonly fileUrl: string;
	readonly expiresAt: Date;
}

export class CloudStorageUploadManager {
	private readonly storage: Storage;

	constructor(projectId: string) {
		this.storage = new Storage({ projectId });
	}

	public async generateV4SignedUploadUrl(
		request: SignedUploadRequest
	): Promise<SignedUploadResponse> {
		// Enforce maximum file size limit (e.g. 50MB)
		const MAX_ALLOWED_BYTES = 50 * 1024 * 1024;
		if (request.contentLengthBytes > MAX_ALLOWED_BYTES) {
			throw new Error(`File size ${request.contentLengthBytes} exceeds maximum permitted 50MB limit`);
		}

		const bucket = this.storage.bucket(request.bucketName);
		const file = bucket.file(request.objectKey);

		const expiresMinutes = request.expiresMinutes ?? 15;
		const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

		const signingOptions: GetSignedUrlConfig = {
			version: 'v4',
			action: 'write',
			expires: expiresAt,
			contentType: request.contentType,
			extensionHeaders: {
				'x-goog-content-length-range': `0,${MAX_ALLOWED_BYTES}`
			}
		};

		const [uploadUrl] = await file.getSignedUrl(signingOptions);

		return {
			uploadUrl,
			fileUrl: `https://storage.googleapis.com/${request.bucketName}/${request.objectKey}`,
			expiresAt
		};
	}
}
```

---

### 4.3 System Design: Serverless Event-Driven Behavioral Tracking Pipeline (Convertcart / VahanSaathi)

```mermaid
graph TD
    ClientDevices["Client Browsers / IoT Telemetry Units"]

    subgraph GCPCloudRunTier ["Ingestion Tier (Cloud Run Serverless Multi-Concurrency)"]
        LB["Cloud Load Balancing (Global Anycast IP + SSL)"]
        RunInstance1["Cloud Run Instance 1 (Concurrency: 80)"]
        RunInstance2["Cloud Run Instance 2 (Concurrency: 80)"]
        RunInstanceN["Cloud Run Instance N (Autoscaled 0 -> 200)"]
        
        LB --> RunInstance1
        LB --> RunInstance2
        LB --> RunInstanceN
    end

    subgraph MessagingTier ["Cloud Pub/Sub Messaging Backbone"]
        TelemetryTopic["Pub/Sub Topic: telemetry-events-v1"]
        DLQTopic["Dead Letter Topic: telemetry-dlq"]
        
        SubPull["Pull Subscription (Stream Consumer Group)"]
        SubBigQuery["Direct BigQuery Subscription (Zero-Code Storage)"]
        
        TelemetryTopic --> SubPull
        TelemetryTopic --> SubBigQuery
        SubPull -.->|Max Retries Breached| DLQTopic
    end

    subgraph ProcessingTier ["Stream Processing & Storage"]
        CloudRunWorker["Cloud Run Batch Worker (Idempotent DB Sink)"]
        BigQueryLake[("BigQuery Analytical Data Lake")]
        CloudSQL[("Cloud SQL PostgreSQL (Operational DB)")]
        GCS[("Cloud Storage (Raw Archive & Cold Storage)")]
    end

    ClientDevices -->|HTTPS POST| LB
    RunInstance1 -->|Publish Event| TelemetryTopic
    RunInstance2 -->|Publish Event| TelemetryTopic
    RunInstanceN -->|Publish Event| TelemetryTopic

    SubPull --> CloudRunWorker
    CloudRunWorker --> CloudSQL
    SubBigQuery --> BigQueryLake
```

#### Key Architecture Principles:
1. **Zero-Code BigQuery Streaming**: Pub/Sub provides native Direct BigQuery Subscriptions, routing raw clickstream events directly into BigQuery analytical partitions without requiring custom ETL consumer code.
2. **Horizontal Scale-to-Zero**: Cloud Run instances automatically scale down to zero replicas during quiet hours, eliminating idle compute costs while scaling up to 200 container instances during flash traffic spikes.

---

### 4.4 Real-World Root Cause Analysis: Cloud Run Cold Starts & Pub/Sub Duplicate Message Cascades

#### The Incident Post-Mortem:
- **Symptom**: At Convertcart, during sudden traffic spikes, Cloud Run ingestion latency surged to over $4,500\text{ms}$. Downstream payment processors reported duplicate transaction webhooks, and billing records showed double-counted customer loyalty points.
- **Triage & Cloud Trace / Cloud Logging Inspection**:
  - Cloud Trace revealed that container cold starts were taking $3,800\text{ms}$ because the container image was $1.4\text{GB}$ in size and loaded heavy machine learning models synchronously during startup.
  - While the container was booting, Pub/Sub push subscription HTTP requests timed out after the default 10-second acknowledgment deadline.
  - Pub/Sub marked the messages unacknowledged and redelivered them to other newly booting containers, triggering a **thundering herd cold-start storm** and duplicate execution cascades.
- **The Fix**:
  1. Optimized Dockerfile with Google Distroless multi-stage builds, reducing image size from $1.4\text{GB}$ to $145\text{MB}$ and slashing container pull/boot time to $350\text{ms}$.
  2. Configured Cloud Run **`min-instances: 3`** on critical ingestion services to keep warm instances ready for traffic bursts.
  3. Increased Pub/Sub subscription **`ackDeadlineSeconds` to 60 seconds** and enabled **Exponential Backoff Retry**.
  4. Implemented Redis-based atomic message deduplication (`SET NX EX 3600`) inside all Pub/Sub message consumers.
- **Outcome**: $p99$ response latency dropped to $18\text{ms}$; eliminated 100% of duplicate transaction executions.

---

## 5. Common Anti-Patterns & Interviewer Traps

```typescript
// ❌ Anti-Pattern 1: Running Background Async Work After Returning HTTP Response in Cloud Run
app.post('/api/track', (req, res) => {
	res.status(200).send('OK');
	// TRAP: In Request-Based CPU mode, Cloud Run THROTTLES CPU TO ZERO the instant the response finishes!
	// This background database write will FREEZE and may never complete!
	db.analytics.insert(req.body); 
});
// FIX: Always await async promises BEFORE sending res.send(), or switch to Always-Allocated CPU.

// ❌ Anti-Pattern 2: Committing Static GCP Service Account JSON Keys
// const keys = require('./service-account-key.json');
// TRAP: High-severity security risk. If checked into git, anyone with the key has permanent access.
// FIX: Use Workload Identity Federation or default compute service accounts.

// ❌ Anti-Pattern 3: Assuming Pub/Sub Delivers Exactly-Once
// TRAP: Pub/Sub is an at-least-once delivery system. Treating messages as unique causes duplicate billing!
// FIX: Enforce consumer idempotency with unique message keys in Redis/PostgreSQL.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 Convertcart (GCP Cloud Run & Pub/Sub Event Ingestion Pipeline)
- **Situation**: Analytics ingestion servers struggled with traffic spikes ($40\text{M}+$ daily events), suffering cold-start latency spikes and duplicate event ingestion during flash sales.
- **Task**: Architect a resilient, serverless GCP event-driven ingestion pipeline handling 50,000 req/sec with sub-25ms response latency and zero data duplication.
- **Action**: Deployed Cloud Run container microservices with tuned multi-concurrency (80 concurrent requests/instance) and `min-instances` scaling guards. Built a Pub/Sub event pipeline with dead-letter topics and Redis atomic idempotency filtering. Streamed raw clickstream events directly into BigQuery via native Pub/Sub subscriptions.
- **Result**: Scaled throughput to 40M+ daily events, lowered $p99$ ingestion latency from $4,500\text{ms}$ to $18\text{ms}$ (99.6% reduction), and cut cloud infrastructure costs by 55% via scale-to-zero autoscaling.

### 📌 VahanSaathi (Serverless Telemetry & Cloud Storage Engine)
- **Situation**: Vehicle document verification and high-resolution photo uploads were causing high bandwidth costs and connection bottlenecks on backend API gateways.
- **Task**: Offload media and document uploads from backend compute to cloud storage.
- **Action**: Implemented Cloud Storage V4 HMAC Signed URLs for direct client-to-bucket uploads with strict content-type and size boundaries. Configured automated Cloud Storage lifecycle policies to transition raw telemetry archives to Coldline storage.
- **Result**: Reduced backend bandwidth consumption by 90% and accelerated file upload completion speeds by 4x for mobile users.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Cloud Run Architecture**: Knative + **gVisor sandboxed containers**. Supports **multi-concurrency** (up to 1,000 requests/container instance), unlike AWS Lambda's 1:1 concurrency.
- **CPU Allocation**:
  - *Request-Based (Default)*: CPU throttled between requests. Never run un-awaited background promises!
  - *Always-Allocated*: CPU always available; required for WebSockets/background threads.
- **Pub/Sub Guarantees**:
  - *At-Least-Once Delivery*: Redeliveries happen; **consumers must be idempotent** (use Redis/SQL deduplication keys).
  - *Ordering Keys*: Guarantees strictly ordered delivery per entity key.
  - *Dead-Letter Topics (DLT)*: Routes un-acknowledgeable poison pill messages after $N$ failed retries.
- **GCS V4 Signed URLs**: Generates pre-signed PUT URLs for direct client-to-bucket uploads, bypassing backend API servers and saving network bandwidth.
- **Workload Identity Federation**: Authenticates CI/CD (GitHub Actions) or external clouds to GCP via short-lived OIDC tokens, completely eliminating static JSON service account keys.
