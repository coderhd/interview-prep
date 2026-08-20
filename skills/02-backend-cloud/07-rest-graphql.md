# REST & GraphQL Deep Dive: API Architecture, DataLoader N+1, Idempotency & Rate Limiting

> **Domain**: Backend, Cloud & Data Engineering (`skills/02-backend-cloud/`)  
> **Priority Tier**: `Tier 1` (Core Foundation)  
> **Target Roles**: Senior Full Stack Engineer, Staff API Architect, Senior Backend Engineer  
> **Resume Alignment**: *Convertcart* (High-Throughput REST APIs & Behavioral Ingestion), *DIYPC* (GraphQL Component Compatibility & Custom Build Graph)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | HTTP/1.1 & HTTP/2 Semantics, GraphQL AST Execution Engine, DataLoader Microtask Batching, Distributed Token Bucket |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) $\rightarrow$ Principal API Architect |
| **Runtime Environment** | Node.js / Express / Fastify, Apollo Server / Yoga, Redis Cluster, PostgreSQL |
| **Key Directives** | Enforce strict HTTP method idempotency, eliminate GraphQL N+1 via DataLoader, bound query depth & complexity |

Modern enterprise distributed systems require robust API contracts. While **REST (Representational State Transfer)** emphasizes resource-oriented modeling, cacheability via standard HTTP headers, and strict idempotency semantics, **GraphQL** introduces a strongly-typed schema definition language (SDL) and client-driven data fetching that eliminates over-fetching and under-fetching. Designing high-scale API gateways requires mastering the internal execution lifecycle of GraphQL resolvers, resolving the infamous N+1 database problem via microtask-batched `DataLoader` queues, implementing atomic idempotency keys, and deploying distributed sliding-window rate limiters.

---

## 2. Mental Model & Internal Architecture

### 2.1 HTTP Semantics & The Richardson Maturity Model

```mermaid
graph TD
    Level0["Level 0: The Swamp of POX<br/>(Single URI, Single HTTP POST verb, e.g. XML-RPC / Basic SOAP)"]
    Level1["Level 1: Resources<br/>(Multiple URIs for distinct entities: /orders, /users)"]
    Level2["Level 2: HTTP Verbs & Status Codes<br/>(GET for safe read, POST for create, PUT/DELETE for idempotent mutations)"]
    Level3["Level 3: Hypermedia Controls (HATEOAS)<br/>(Responses include navigable URI links: _links / rel)"]

    Level0 --> Level1 --> Level2 --> Level3

    classDef level fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    class Level0,Level1,Level2,Level3 level;
```

#### HTTP Method Safety & Idempotency Matrix:
| HTTP Verb | Safe? (Zero Side Effects) | Idempotent? ($f(f(x)) = f(x)$) | Cacheable? | RFC Specification |
| :--- | :---: | :---: | :---: | :--- |
| **`GET`** | ✅ Yes | ✅ Yes | ✅ Yes | RFC 9110 §9.3.1 |
| **`HEAD`** | ✅ Yes | ✅ Yes | ✅ Yes | Returns identical headers to GET without response body. |
| **`OPTIONS`**| ✅ Yes | ✅ Yes | ❌ No | CORS pre-flight discovery. |
| **`PUT`** | ❌ No | ✅ Yes | ❌ No | Full resource replacement; sending identical payload $N$ times leaves state identical. |
| **`DELETE`** | ❌ No | ✅ Yes | ❌ No | Resource deletion; deleting an already deleted resource results in consistent state. |
| **`POST`** | ❌ No | ❌ **No** | ⚠️ Conditionally | Subordinate resource creation; repeated calls create duplicate entities. |
| **`PATCH`** | ❌ No | ❌ **No** (Usually) | ❌ No | Partial mutation (e.g. JSON Patch / Merge Patch); non-idempotent if applying relative deltas (`increment(1)`). |

---

### 2.2 GraphQL Internal Execution Pipeline

A GraphQL server processes incoming query strings through three distinct architectural phases: **Parsing**, **Validation**, and **Execution**.

```mermaid
sequenceDiagram
    autonumber
    participant Client as GraphQL Client
    participant Parser as Lexer / Parser
    participant Validator as Schema Validator
    participant Executor as Execution Engine
    participant Resolver as Resolver Tree (Field Resolvers)

    Client->>Parser: POST /graphql { query: "{ user(id: 1) { name posts { title } } }" }
    Parser->>Parser: Tokenize & construct Document AST (Abstract Syntax Tree)
    Parser->>Validator: Pass Document AST
    Validator->>Validator: Validate AST against Schema Definition (Check field types & Query Complexity)
    Validator->>Executor: Execute Validated Operation AST
    Executor->>Resolver: Resolve Root Query: user(id: 1)
    Resolver-->>Executor: Return User object { id: 1, name: "Alice" }
    Executor->>Resolver: Concurrently resolve Child: posts(user)
    Resolver-->>Executor: Return Posts array [{ title: "Post 1" }, { title: "Post 2" }]
    Executor-->>Client: JSON response { data: { user: { name: "Alice", posts: [...] } } }
```

#### Resolver Function Signature:
Every field resolver in the execution tree adheres to a 4-argument contract:
```typescript
type GraphQLFieldResolver<TSource, TContext, TArgs = Record<string, any>> = (
	source: TSource,    // Return value of the parent resolver
	args: TArgs,        // Field arguments passed in query (e.g. limit: 10)
	context: TContext,  // Request-scoped shared context (Auth user, DataLoader instances, DB pool)
	info: GraphQLResolveInfo // AST metadata, field path, schema references
) => Promise<any> | any;
```

---

### 2.3 DataLoader Architecture & The Microtask Batching Loop

In a naive GraphQL server, resolving a list of $N$ authors and fetching their books issues $1$ query for authors followed by $N$ separate queries for books (the **N+1 Problem**). `DataLoader` solves this by coalescing individual `load(key)` calls into a single batched query using the Node.js **Microtask Queue (`process.nextTick`)**.

```mermaid
sequenceDiagram
    autonumber
    participant R1 as Author 1 Resolver
    participant R2 as Author 2 Resolver
    participant DL as DataLoader Instance (Request Scoped)
    participant V8 as V8 Microtask Queue
    participant DB as PostgreSQL Database

    R1->>DL: loader.load("author_1")
    Note over DL: 1. Add "author_1" to internal Key Queue<br/>2. Return pending Promise P1<br/>3. Schedule dispatchBatch() on microtask tick
    
    R2->>DL: loader.load("author_2")
    Note over DL: 1. Add "author_2" to internal Key Queue<br/>2. Return pending Promise P2
    
    Note over V8: Current synchronous call stack completes.<br/>V8 drains Microtask Queue and executes dispatchBatch()!

    DL->>DB: SELECT * FROM books WHERE author_id IN ('author_1', 'author_2')
    DB-->>DL: Return batched results array
    Note over DL: Resolves P1 with Books for Author 1<br/>Resolves P2 with Books for Author 2
    DL-->>R1: P1 fulfills
    DL-->>R2: P2 fulfills
```

---

## 3. Production Decisions & Trade-Offs

### 3.1 Architectural Trade-Off Matrix

| Architectural Pattern | When to Adopt | When to Avoid | Latency / Memory Impact | Failure Modes & Mitigations |
| :--- | :--- | :--- | :--- | :--- |
| **REST (OpenAPI 3.0)** | Public partner APIs, high-frequency CDN cacheable assets, binary file uploads, simple CRUD. | Highly relational, nested frontends requiring dynamic field selection. | Native HTTP caching via `ETag` and CDN edges minimizes backend hits. | **Over/Under-Fetching**: Implement sparse fieldsets (`?fields=id,name`) or BFF (Backend-for-Frontend) layers. |
| **GraphQL Federation (Subgraphs)** | Large microservices organizations with multiple autonomous teams authoring domain subgraphs. | Monolithic architectures, small engineering squads, public unauthenticated APIs. | Gateway query planning adds $\approx 5-15\text{ms}$ latency overhead per request. | **Single Point of Failure**: Deploy redundant Apollo Gateway instances with cached supergraphs. |
| **Cursor-Based Pagination** | Real-time infinite scroll feeds, high-churn datasets with frequent inserts/deletes. | Traditional data tables requiring direct random page jumps (`Jump to page 45`). | Stable $\mathcal{O}(1)$ performance via index seeks (`WHERE id > :cursor LIMIT 20`). | **Opaque Cursors**: Encode cursors as base64 strings containing timestamp + unique ID. |
| **Sliding Window Rate Limiter** | Protecting sensitive mutation endpoints (login, checkout, credit card authorization). | Low-frequency internal RPCs between trusted microservices. | Redis Lua script executes in $< 1\text{ms}$; stores timestamps in sorted sets (ZSET). | **Redis Cluster Failover**: Implement local in-memory fallback rate limiters during Redis connection drops. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: Why is DataLoader instantiated per HTTP request rather than as a global singleton?
> **Staff-Level Answer**:
> DataLoader provides two core features: **batching** and **caching**.
> 1. **Batching**: Operates by coalescing calls within a single event loop tick.
> 2. **Caching**: Caches the result Promise for each unique key.
> 
> **The Critical Security & Memory Danger**:
> If DataLoader were a global singleton across multiple HTTP requests:
> - **Cross-User Data Bleed (Security Breach)**: If User A queries `userLoader.load(1)` and User A has admin privileges, User B (an unprivileged user) querying `userLoader.load(1)` would receive User A's cached result, bypassing authorization filters!
> - **Unbounded Memory Leak**: A global DataLoader cache retains every loaded entity in V8 heap memory indefinitely unless explicitly cleared.
> 
> **Production Rule**: Always instantiate fresh `DataLoader` instances inside the request context factory (`createContext({ req })`).

#### Q2: How do you implement atomic, idempotent API mutations using the `Idempotency-Key` header in distributed systems?
> **Staff-Level Answer**:
> 1. When a client issues a mutable request (e.g. `POST /api/v1/charges`), it includes a UUIDv4 header: `Idempotency-Key: 7b3a5c2e-...`.
> 2. The API Gateway or middleware executes an atomic `SET idempotency:7b3a... "IN_PROGRESS" NX EX 120` in Redis.
>    - If Redis returns `nil` (key already exists): Another request with this key is already running or completed. The server polls Redis for the cached result or returns `409 Conflict / 425 Too Early`.
> 3. If Redis returns `OK` (first request):
>    - The server executes the payment business logic in the database.
>    - Upon completion, the server stores the HTTP status code and response body in Redis: `SET idempotency:7b3a... '{"status":200, "body":{...}}' EX 86400`.
> 4. If the client retries the request (due to a network timeout), the middleware intercepts the key, reads the completed response directly from Redis, and returns the identical response without re-executing the payment.

#### Q3: How do you prevent malicious GraphQL queries from causing Denial of Service (DoS) attacks on backend databases?
> **Staff-Level Answer**:
> Because GraphQL allows clients to specify arbitrary query shapes, attackers can craft circular, deeply nested queries:
> ```graphql
> query MaliciousQuery {
>   author {
>     books {
>       author {
>         books {
>           author { books { id } }
>         }
>       }
>     }
>   }
> }
> ```
> **Staff Defense-in-Depth**:
> 1. **Query Depth Limiting**: Use `graphql-depth-limit` to reject ASTs exceeding a maximum nesting depth (e.g. max depth $\le 6$).
> 2. **Query Complexity Cost Analysis**: Assign cost points to fields (e.g. scalar = 1 point, list field = 10 points $\times \text{limit}$). Reject queries exceeding a complexity budget (e.g. max 1,000 points).
> 3. **Persisted Queries (Automatic Persisted Queries - APQ)**: In production, disable arbitrary client query execution completely. Only allow execution of pre-registered, hash-whitelisted query documents generated at build time.

---

### 4.2 Live Coding Challenge: Complete Idempotent Request Middleware & Custom Generic DataLoader in Strict TypeScript

**Requirements**:
- Implement a type-safe, generic `MiniDataLoader<K, V>` from scratch that batches keys across an event loop microtask tick without using the external `dataloader` npm package.
- Author an Express/Fastify-compatible **Distributed Idempotency Middleware** using Redis locking semantics, request hash verification, and cached response replaying.

```typescript
import { type Request, type Response, type NextFunction } from 'express';
import { createHash } from 'node:crypto';

// ============================================================================
// PART 1: CUSTOM GENERIC MICROTASK DATALOADER IMPLEMENTATION
// ============================================================================

export type BatchLoadFn<K, V> = (keys: readonly K[]) => Promise<readonly (V | Error)[]>;

export interface DataLoaderOptions<K> {
	readonly cache?: boolean;
	readonly cacheKeyFn?: (key: K) => string;
}

export class MiniDataLoader<K, V> {
	private readonly batchLoadFn: BatchLoadFn<K, V>;
	private readonly cacheEnabled: boolean;
	private readonly cacheKeyFn: (key: K) => string;
	
	private queue: Array<{
		key: K;
		resolve: (value: V) => void;
		reject: (reason: Error) => void;
	}> = [];

	private promiseCache = new Map<string, Promise<V>>();
	private isDispatched = false;

	constructor(batchLoadFn: BatchLoadFn<K, V>, options?: DataLoaderOptions<K>) {
		this.batchLoadFn = batchLoadFn;
		this.cacheEnabled = options?.cache ?? true;
		this.cacheKeyFn = options?.cacheKeyFn ?? ((k: K) => String(k));
	}

	public load(key: K): Promise<V> {
		const cacheKey = this.cacheKeyFn(key);

		if (this.cacheEnabled && this.promiseCache.has(cacheKey)) {
			return this.promiseCache.get(cacheKey)!;
		}

		const promise = new Promise<V>((resolve, reject) => {
			this.queue.push({ key, resolve, reject });

			if (!this.isDispatched) {
				this.isDispatched = true;
				// Schedule batch dispatch on the V8 Microtask Queue
				queueMicrotask(() => this.dispatchBatch());
			}
		});

		if (this.cacheEnabled) {
			this.promiseCache.set(cacheKey, promise);
		}

		return promise;
	}

	private async dispatchBatch(): Promise<void> {
		const currentQueue = this.queue;
		this.queue = [];
		this.isDispatched = false;

		if (currentQueue.length === 0) return;

		const keys = currentQueue.map((item) => item.key);

		try {
			const results = await this.batchLoadFn(keys);

			if (results.length !== keys.length) {
				throw new Error(
					`BatchLoadFn returned array of length ${results.length}, expected ${keys.length}`
				);
			}

			for (let i = 0; i < currentQueue.length; i++) {
				const result = results[i];
				const queueItem = currentQueue[i]!;

				if (result instanceof Error) {
					queueItem.reject(result);
				} else if (result === undefined) {
					queueItem.reject(new Error(`DataLoader returned undefined for key ${String(keys[i])}`));
				} else {
					queueItem.resolve(result);
				}
			}
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			for (const item of currentQueue) {
				item.reject(err);
			}
		}
	}

	public clear(key: K): this {
		const cacheKey = this.cacheKeyFn(key);
		this.promiseCache.delete(cacheKey);
		return this;
	}

	public clearAll(): this {
		this.promiseCache.clear();
		return this;
	}
}

// ============================================================================
// PART 2: DISTRIBUTED IDEMPOTENCY MIDDLEWARE
// ============================================================================

export interface MockRedisClient {
	set(key: string, value: string, mode?: string, duration?: number, flag?: string): Promise<string | null>;
	get(key: string): Promise<string | null>;
}

export function createIdempotencyMiddleware(redis: MockRedisClient) {
	return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		const idempotencyKey = req.headers['idempotency-key'] as string | undefined;

		// Only enforce on mutable methods with explicit Idempotency-Key header
		if (!idempotencyKey || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
			return next();
		}

		// Create deterministic hash of request payload + path to prevent key hijacking
		const payloadHash = createHash('sha256')
			.update(`${req.path}:${JSON.stringify(req.body || {})}`)
			.digest('hex');

		const redisLockKey = `idempotency:lock:${idempotencyKey}`;
		const redisDataKey = `idempotency:data:${idempotencyKey}`;

		try {
			// Step 1: Check if previous response exists
			const existingData = await redis.get(redisDataKey);
			if (existingData) {
				const parsed = JSON.parse(existingData) as {
					hash: string;
					statusCode: number;
					headers: Record<string, string>;
					body: unknown;
				};

				if (parsed.hash !== payloadHash) {
					res.status(422).json({
						error: 'Idempotency Key reuse with altered request payload is prohibited'
					});
					return;
				}

				// Replay cached response
				res.set(parsed.headers);
				res.set('X-Cache-Lookup', 'IDEMPOTENCY-HIT');
				res.status(parsed.statusCode).json(parsed.body);
				return;
			}

			// Step 2: Acquire atomic lock for in-flight execution (TTL 60s)
			const acquired = await redis.set(redisLockKey, payloadHash, 'EX', 60, 'NX');
			if (!acquired) {
				res.status(409).json({
					error: 'A concurrent mutation with this Idempotency-Key is currently in progress'
				});
				return;
			}

			// Step 3: Intercept response to cache result on completion
			const originalJson = res.json.bind(res);

			res.json = function (body: unknown): Response {
				const statusCode = res.statusCode;

				// Async write completed response to Redis with 24h retention
				redis.set(
					redisDataKey,
					JSON.stringify({
						hash: payloadHash,
						statusCode,
						headers: { 'Content-Type': 'application/json' },
						body
					}),
					'EX',
					86400
				).catch((err) => console.error('Failed to cache idempotent response:', err));

				return originalJson(body);
			};

			next();
		} catch (error) {
			next(error);
		}
	};
}
```

---

### 4.3 System Design: Unified Multi-Channel E-Commerce API Gateway (REST + GraphQL Federation)

```mermaid
graph TD
    subgraph Clients ["Multi-Channel Clients"]
        WebSPA["Web SPA (Next.js / React)"]
        MobileApp["Mobile iOS / Android Apps"]
        PartnerAPI["3rd-Party Partner Integrations (B2B)"]
    end

    subgraph EdgeGateway ["API Gateway Tier (Envoy / Kong)"]
        RateLimiter["Distributed Token Bucket Rate Limiter (Redis)"]
        IdempotencyMW["Idempotency Key Filter"]
        AuthFilter["JWT & API Key Authentication"]
        
        RateLimiter --> IdempotencyMW --> AuthFilter
    end

    subgraph APIRouters ["Unified Routing Layer"]
        GraphQLRouter["Apollo GraphQL Federation Gateway"]
        RESTRouter["RESTful Reverse Proxy / OpenAPI Router"]
    end

    subgraph SubgraphServices ["Microservices Domain Mesh"]
        CatalogService["Catalog & Compatibility Subgraph (DIYPC)"]
        OrderService["Order & Checkout Service (Idempotent DB Tx)"]
        AnalyticsService["Behavioral Ingestion Service (Convertcart)"]
    end

    subgraph Persistence ["Data Stores"]
        PostgresDB[(PostgreSQL Primary Database)]
        RedisCache[(Redis Distributed Cache & Locks)]
    end

    WebSPA -->|GraphQL Queries / Subscriptions| RateLimiter
    MobileApp -->|GraphQL Operations| RateLimiter
    PartnerAPI -->|Standard REST OpenAPI| RateLimiter

    AuthFilter --> GraphQLRouter
    AuthFilter --> RESTRouter

    GraphQLRouter --> CatalogService
    GraphQLRouter --> OrderService
    RESTRouter --> OrderService
    RESTRouter --> AnalyticsService

    OrderService --- PostgresDB
    RateLimiter --- RedisCache
```

---

### 4.4 Real-World Root Cause Analysis: GraphQL Nested Circular Query Denial-of-Service

#### The Incident Post-Mortem:
- **Symptom**: DIYPC's production API gateway crashed repeatedly during traffic spikes. CPU utilization on Apollo Server instances reached 100%, and PostgreSQL database connection pools were exhausted within 2 minutes.
- **Triage & Query Log Inspection**:
  - Filtered Apollo Server request logs by longest execution duration ($> 30\text{s}$).
  - Identified a deeply nested cyclic query dispatched by an automated web scraper:
    ```graphql
    query Exploit {
      pcBuilds(first: 50) {
        components {
          compatibleBuilds(first: 50) {
            components {
              compatibleBuilds(first: 50) {
                components { id name price }
              }
            }
          }
        }
      }
    }
    ```
  - Without depth or complexity limits, this single HTTP request generated $50 \times 50 \times 50 = 125,000$ database resolver promises, creating massive heap pressure and freezing the V8 event loop.
- **The Fix**:
  1. Installed `graphql-depth-limit` and clamped maximum query depth to 5 levels:
     ```typescript
     validationRules: [depthLimit(5)]
     ```
  2. Implemented `graphql-query-complexity` with a strict cost threshold of 500 points.
  3. Integrated `DataLoader` for `pcBuilds` and `components` to batch identical database key requests into single SQL queries.
- **Outcome**: Malicious recursive queries were rejected instantly in $< 1\text{ms}$ during the AST validation phase before touching the database; memory usage stabilized at $85\text{MB}$.

---

## 5. Common Anti-Patterns & Interviewer Traps

```typescript
// ❌ Anti-Pattern 1: Offset Pagination on Massive Datasets
app.get('/api/events', async (req, res) => {
	const offset = parseInt(req.query.offset as string) || 0;
	// TRAP: OFFSET 1000000 scans 1,000,000 rows from disk before returning 20 rows!
	const events = await db.query('SELECT * FROM events ORDER BY id LIMIT 20 OFFSET $1', [offset]);
	res.json(events);
});
// FIX: Always use Cursor / Keyset Pagination: WHERE id > :last_seen_id ORDER BY id LIMIT 20.

// ❌ Anti-Pattern 2: Global DataLoader Instance Bleed
const globalUserLoader = new DataLoader(keys => batchFetchUsers(keys));
// TRAP: Caches data across ALL users, creating a cross-tenant security vulnerability and memory leak!
// FIX: Instantiate fresh DataLoaders in each request's GraphQL context.

// ❌ Anti-Pattern 3: Non-Idempotent HTTP Retries on Network Failures
// Client Axios interceptor retries POST /api/v1/orders on timeout
// TRAP: Duplicates orders and double-charges credit cards if the server processed the write
// but the response network packet dropped!
// FIX: Send unique Idempotency-Key header on all mutable POST requests.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 Convertcart (High-Throughput REST APIs & Behavioral Ingestion)
- **Situation**: High-frequency e-commerce tracking endpoints were vulnerable to request replay storms, duplicate event entries, and traffic spikes during Black Friday promotions.
- **Task**: Design a high-throughput, idempotent ingestion API capable of handling 50,000 req/sec with robust rate limiting.
- **Action**: Engineered a distributed sliding-window rate limiting filter using Redis Lua scripts. Implemented strict HTTP caching semantics with `ETag` and `stale-while-revalidate` headers, and built an idempotency key middleware with atomic Redis distributed locks.
- **Result**: Handled 40M+ daily tracking requests with zero duplicate mutations, maintaining sub-15ms response latency and shielding downstream data stores from traffic surges.

### 📌 DIYPC (GraphQL Component Compatibility & Custom Build Graph)
- **Situation**: Complex PC part compatibility queries required traversing multi-level graph relationships (CPU $\rightarrow$ Motherboard Socket $\rightarrow$ RAM DDR Gen $\rightarrow$ Power Supply Wattage), causing severe N+1 query bottlenecks on relational databases.
- **Task**: Build a high-performance GraphQL schema that resolves multi-level compatibility graphs with minimal database roundtrips.
- **Action**: Architected GraphQL resolvers backed by request-scoped `DataLoader` batching queues. Configured AST query depth limiters and complexity cost analyzers to protect against unbounded graph queries.
- **Result**: Reduced database query count per build configuration page from 42 separate queries to 3 batched SQL operations (92.8% reduction), improving GraphQL resolver latency by 85%.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **HTTP Method Invariants**:
  - `GET`, `HEAD`, `OPTIONS`: Safe and Idempotent.
  - `PUT`, `DELETE`: Idempotent but NOT Safe.
  - `POST`, `PATCH`: Neither Safe nor Idempotent.
- **DataLoader Mechanics**: Coalesces individual `load(key)` calls into a single batched query using the **V8 Microtask Queue (`queueMicrotask` / `process.nextTick`)**. Must **always be request-scoped** to prevent cross-user data leaks.
- **GraphQL Validation Security**:
  - *Depth Limiting*: Restricts maximum AST nesting depth.
  - *Query Complexity Cost*: Computes query cost points before execution.
  - *Persisted Queries (APQ)*: Only execute pre-registered query hashes in production.
- **Cursor vs Offset Pagination**: Offset is $\mathcal{O}(N)$ (scans and discards disk pages); Cursor is $\mathcal{O}(1)$ (indexed seek `WHERE id > :cursor`).
- **Idempotency Key Pattern**: Use Redis `SET key val NX EX 60` for distributed atomic locking, execute business logic, and cache completed HTTP response payload for 24h replay.
