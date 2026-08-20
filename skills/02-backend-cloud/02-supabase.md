# Supabase Deep Dive: Postgres RLS, Realtime CDC & BaaS Architecture

> **Domain**: Backend, Cloud & Data Engineering (`skills/02-backend-cloud/`)  
> **Priority Tier**: `Tier 3` (Specialized Modern BaaS / Full Stack)  
> **Target Roles**: Senior Full Stack Engineer, Product Architect, Cloud Backend Engineer  
> **Resume Alignment**: *Lekhan* (Real-time Collaborative Canvas & Whiteboard), *DIYPC* (Component Catalog & User Auth/Builds)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | PostgreSQL Engine + PostgREST Auto-API + Realtime (Phoenix/Elixir WAL CDC) + GoTrue Auth |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff (L6) Full Stack Architect |
| **Runtime Environment** | Postgres 15/16, Deno Edge Workers, Elixir Phoenix Channels, Supavisor Connection Pooler |
| **Key Directives** | Enforce security strictly in SQL via RLS, prevent subquery table scans, manage WAL replication bandwidth |

Supabase is not a proprietary black-box database like Firebase; it is an open-source suite of decoupled microservices built directly on top of a standard **PostgreSQL relational database**. Its architecture combines **PostgREST** (which converts relational schemas directly into RESTful OpenAPI endpoints), **GoTrue** (JWT auth service), **Realtime** (an Elixir/Phoenix cluster that logical-decodes PostgreSQL's Write-Ahead Log to broadcast change-data-capture events over WebSockets), **Supavisor** (transaction/session connection pooling), and **Deno Edge Functions**.

---

## 2. Mental Model & Internal Architecture

### 2.1 The Supabase Platform Subsystem Architecture

```mermaid
graph TD
    Client["Client App / Browser / Mobile"]
    
    subgraph SupabasePlatform ["Supabase Managed Platform Layer"]
        Kong["Kong API Gateway (TLS / Routing / Rate Limiting)"]
        
        GoTrue["GoTrue (Auth Service / JWT Issuer)"]
        PostgREST["PostgREST (RESTful SQL Reflection Engine)"]
        Storage["Storage API (S3-compatible Object Engine)"]
        EdgeFn["Edge Functions (Deno V8 Isolates)"]
        Realtime["Realtime Engine (Elixir Phoenix Channels)"]
        
        Kong --> GoTrue
        Kong --> PostgREST
        Kong --> Storage
        Kong --> EdgeFn
        Kong --> Realtime
    end

    subgraph PostgresCore ["PostgreSQL Core Database"]
        Supavisor["Supavisor / PgBouncer (Connection Pooling)"]
        PG_Engine[("PostgreSQL 15/16 RDBMS")]
        RLS["Row-Level Security (RLS) Filter Engine"]
        WAL["Write-Ahead Log (pg_wal)"]
        LogicalDec["Logical Replication Slot (wal2json / pgoutput)"]
        
        PostgREST --> Supavisor
        EdgeFn --> Supavisor
        Supavisor --> PG_Engine
        PG_Engine --- RLS
        PG_Engine --> WAL
        WAL --> LogicalDec
        LogicalDec --> Realtime
    end

    Client <-->|HTTPS REST / GraphQL| Kong
    Client <-->|WSS Multiplexed Channels| Kong

    classDef gateway fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef db fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    class Kong,GoTrue,PostgREST,Storage,EdgeFn,Realtime gateway;
    class Supavisor,PG_Engine,RLS,WAL,LogicalDec db;
```

---

### 2.2 PostgreSQL Row Level Security (RLS) Evaluation Engine

In traditional architectures, authorization logic lives in the Node.js/Express API layer (`if (req.user.id !== resource.owner_id)`). In Supabase, the database itself enforces authorization on every single query via **Row Level Security (RLS)**.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (Browser)
    participant K as Kong Gateway
    participant P as PostgREST
    participant DB as PostgreSQL Engine (RLS)

    C->>K: HTTP GET /rest/v1/documents (Authorization: Bearer <JWT>)
    K->>P: Forward request with JWT header
    Note over P: Parses JWT claims into PostgreSQL transaction settings:<br/>SET LOCAL request.jwt.claims = '{"sub":"user_123", "role":"authenticated"}';
    P->>DB: Executes: SELECT * FROM documents;
    Note over DB: Postgres RLS rewrites AST:<br/>SELECT * FROM documents<br/>WHERE user_id = auth.uid() AND tenant_id IN (SELECT ...);
    DB-->>P: Returns only authorized rows
    P-->>C: Returns JSON response
```

#### RLS Policy Evaluation Rules:
1. `USING` Expression: Evaluated for `SELECT`, `UPDATE` (existing rows), and `DELETE` statements to determine which rows are visible to the query.
2. `WITH CHECK` Expression: Evaluated for `INSERT` and `UPDATE` (newly written row data) statements to validate that the incoming data conforms to security constraints.
3. `auth.uid()` & `auth.jwt()`: Helper functions provided by the `pgjwt` extension that inspect the current transaction context (`current_setting('request.jwt.claims', true)::jsonb`).

---

### 2.3 Realtime Change Data Capture (CDC) via PostgreSQL WAL

Supabase Realtime does **NOT** poll the database. It listens directly to PostgreSQL's **Logical Replication Slot**.

```mermaid
sequenceDiagram
    autonumber
    participant App as Backend / User Action
    participant PG as PostgreSQL Engine
    participant WAL as Write-Ahead Log (WAL)
    participant Realtime as Phoenix / Elixir Realtime Cluster
    participant Client as Frontend WebSocket Client

    Client->>Realtime: Join Channel ('realtime:public:canvas_elements:workspace_id=eq.ws_456')
    App->>PG: INSERT INTO canvas_elements (id, workspace_id, x, y) VALUES (...)
    PG->>WAL: Append physical change record to WAL
    PG->>App: Commit Acknowledgment (200 OK)
    
    WAL->>Realtime: Stream logical decode delta (INSERT event via pgoutput)
    Note over Realtime: Evaluates RLS / filter predicates in Elixir memory<br/>Matches subscription filter: workspace_id == 'ws_456'
    Realtime->>Client: Broadcast WebSocket Frame (payload: { event: 'INSERT', new: {...} })
```

---

## 3. Production Decisions & Trade-Offs

### 3.1 Architectural Trade-Off Matrix

| Architectural Pattern | When to Adopt | When to Avoid | Latency / Memory Impact | Failure Modes & Mitigations |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase PostgREST + Direct RLS** | Rapid MVP development, document collaboration tools, CRUD-heavy multi-tenant SaaS. | Complex distributed orchestrations, high-frequency financial ledgers requiring multi-service Saga patterns. | Eliminates Node.js proxy hops; saves $\approx 10-30\text{ms}$ network overhead. | **RLS Performance Degradation**: Subqueries inside `USING` clauses causing sequential table scans on large tables. Mitigate with composite indexes and `SECURITY DEFINER` cache functions. |
| **Supabase Realtime (WAL CDC)** | Live collaborative canvases, cursor tracking, chat feeds, real-time status dashboards. | Bulk data imports ($\ge 10,000\text{ rows/sec}$); overwhelms logical decoding and floods WebSocket connections. | Elixir cluster handles $\approx 100\text{k}+$ concurrent socket connections with minimal CPU. | **WAL Slot Lag**: High-volume writes cause replication slot lag, ballooning Postgres disk space. Disable realtime on high-churn ingest tables. |
| **Edge Functions (Deno)** | Webhook handlers, third-party integrations (Stripe, Resend), lightweight pre-commit transforms. | Long-running batch compute tasks ($> 60\text{s}$ execution limit) or heavy native C++ binary dependencies. | Cold starts $< 10\text{ms}$ (V8 Isolates vs Docker container warmups $\approx 800\text{ms}$). | **CPU Timeout**: Offload heavy asynchronous background workloads to `pg_cron` or external queue workers. |
| **Supavisor Connection Pooling** | Serverless architectures (AWS Lambda, Vercel Edge, Next.js API routes) spinning up thousands of transient DB connections. | Long-lived stateful persistent backend daemons that already manage internal connection pools (HikariCP, pg-pool). | Transaction mode enables $10,000+$ client connections over $\approx 50$ physical Postgres backend processes. | **Prepared Statement Incompatibility**: In Transaction mode, prepared statements are disabled by default unless named prepared statements are explicitly configured. |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: What is the critical performance difference between `SECURITY INVOKER` and `SECURITY DEFINER` functions when used in Supabase RLS policies?
> **Staff-Level Answer**:
> - `SECURITY INVOKER` (Default): The function executes with the privileges of the user who calls it. When invoked inside an RLS policy, the query optimizer evaluates nested RLS policies recursively for every table referenced inside the function, multiplying query plan complexity.
> - `SECURITY DEFINER`: The function executes with the privileges of the user who **created/owns** the function (typically `postgres` / database superuser). It **bypasses RLS** on tables queried internally within the function body.
> 
> **Staff Optimization Technique**: When evaluating multi-tenant membership (e.g., verifying if `auth.uid()` belongs to an organization in an `organization_members` table), a `SECURITY INVOKER` function triggers an RLS evaluation loop. Wrapping the membership lookup in a `SECURITY DEFINER` function with `SET search_path = public` prevents recursive RLS checks and drops query execution time from $150\text{ms}$ (Seq Scan) to $< 1\text{ms}$ (Index Lookup).

#### Q2: How do you prevent Postgres connection exhaustion when building serverless frontend applications on Supabase?
> **Staff-Level Answer**:
> PostgreSQL allocates a dedicated OS-level process (consuming $\approx 10\text{MB}$ of RAM per connection) for every client connection. Serverless platforms (Vercel / Next.js / AWS Lambda) scale horizontally, creating hundreds or thousands of ephemeral connections that rapidly exhaust `max_connections` (e.g., 100-500 on standard RDS/Supabase instances).
> 
> **Production Architecture**:
> 1. Use **Supavisor in Transaction Mode** (Port 6543) for all serverless functions: Connections are checked out from the pool only for the duration of a single SQL transaction and immediately returned to the pool while the HTTP request completes.
> 2. Use **Direct Connection** (Port 5432) or Session Mode only for migration runners, LISTEN/NOTIFY listeners, or operations requiring session-level state (e.g., `SET LOCAL`).
> 3. Enforce client-side connection pooling limits in ORMs (e.g., Prisma `connection_limit=1` for serverless lambdas).

#### Q3: How does Supabase protect against JWT token tampering and claim spoofing?
> **Staff-Level Answer**:
> 1. GoTrue signs asymmetric/symmetric JWTs with a high-entropy secret (`JWT_SECRET`) using `HS256` or `RS256`.
> 2. When PostgREST receives an incoming HTTP request, it validates the cryptographic signature against the secret before executing any database query.
> 3. PostgREST executes `SET LOCAL request.jwt.claims = '...'` in a local database transaction.
> 4. In Postgres, `auth.uid()` parses the verified `sub` claim from that session variable. Because regular database users (`anon`, `authenticated`) lack `SUPERUSER` privileges, they cannot mutate `request.jwt.claims` directly.

---

### 4.2 Live Coding Challenge: Collaborative Canvas State Syncer & Multi-Tenant RLS Architecture

**Requirements**:
- Author production-grade PostgreSQL DDL with bulletproof Row Level Security (RLS) for a multi-tenant collaborative canvas (like Lekhan).
- Write a type-safe TypeScript subscription manager that connects to Supabase Realtime, tracks user presence (mouse coordinates), handles optimistic canvas updates, and reconciles incoming logical decoding changes with local CRDT/canvas state.

#### Part 1: PostgreSQL Schema & Optimized RLS Policies
```sql
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Workspaces Table
CREATE TABLE public.workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Workspace Members Table
CREATE TABLE public.workspace_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT CHECK (role IN ('owner', 'editor', 'viewer')) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(workspace_id, user_id)
);

-- Canvas Elements Table
CREATE TABLE public.canvas_elements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
    element_type TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    version INT NOT NULL DEFAULT 1,
    last_modified_by UUID REFERENCES auth.users(id),
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on all tables
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canvas_elements ENABLE ROW LEVEL SECURITY;

-- Indexes for blazing fast RLS lookups
CREATE INDEX idx_workspace_members_lookup ON public.workspace_members(workspace_id, user_id, role);
CREATE INDEX idx_canvas_elements_workspace ON public.canvas_elements(workspace_id);

-- Highly optimized SECURITY DEFINER function to verify membership without RLS recursion
CREATE OR REPLACE FUNCTION public.check_is_workspace_member(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = _workspace_id AND user_id = _user_id
    );
$$;

-- RLS Policies for canvas_elements
CREATE POLICY "Members can view canvas elements"
ON public.canvas_elements
FOR SELECT
TO authenticated
USING (public.check_is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "Editors and owners can insert/update canvas elements"
ON public.canvas_elements
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = canvas_elements.workspace_id 
          AND user_id = auth.uid() 
          AND role IN ('owner', 'editor')
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE workspace_id = canvas_elements.workspace_id 
          AND user_id = auth.uid() 
          AND role IN ('owner', 'editor')
    )
);

-- Enable Realtime publication on canvas_elements
ALTER PUBLICATION supabase_realtime ADD TABLE public.canvas_elements;
```

#### Part 2: TypeScript Realtime Synchronization Manager
```typescript
import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';

export interface CanvasElement {
	readonly id: string;
	readonly workspaceId: string;
	readonly elementType: string;
	readonly data: Record<string, unknown>;
	readonly version: number;
	readonly lastModifiedBy: string;
	readonly updatedAt: string;
}

export interface UserPresence {
	readonly userId: string;
	readonly cursorX: number;
	readonly cursorY: number;
	readonly activeTool: string;
	readonly onlineAt: string;
}

export interface CanvasSyncCallbacks {
	readonly onElementChange: (element: CanvasElement, eventType: 'INSERT' | 'UPDATE' | 'DELETE') => void;
	readonly onPresenceSync: (presenceMap: Map<string, UserPresence>) => void;
	readonly onError: (error: Error) => void;
}

export class RealtimeCanvasManager {
	private readonly supabase: SupabaseClient;
	private channel: RealtimeChannel | null = null;
	private readonly workspaceId: string;
	private readonly userId: string;
	private readonly callbacks: CanvasSyncCallbacks;

	constructor(
		supabaseUrl: string,
		supabaseAnonKey: string,
		workspaceId: string,
		userId: string,
		callbacks: CanvasSyncCallbacks
	) {
		this.supabase = createClient(supabaseUrl, supabaseAnonKey);
		this.workspaceId = workspaceId;
		this.userId = userId;
		this.callbacks = callbacks;
	}

	public async initialize(): Promise<void> {
		const channelName = `canvas_sync_${this.workspaceId}`;
		
		this.channel = this.supabase.channel(channelName, {
			config: {
				presence: { key: this.userId }
			}
		});

		// 1. Subscribe to Database CDC Events
		this.channel
			.on(
				'postgres_changes',
				{
					event: '*',
					schema: 'public',
					table: 'canvas_elements',
					filter: `workspace_id=eq.${this.workspaceId}`
				},
				(payload) => {
					try {
						const eventType = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
						const elementData = (eventType === 'DELETE' ? payload.old : payload.new) as CanvasElement;
						this.callbacks.onElementChange(elementData, eventType);
					} catch (err) {
						this.callbacks.onError(err instanceof Error ? err : new Error(String(err)));
					}
				}
			)
			// 2. Track Ephemeral User Presence (Cursor tracking)
			.on('presence', { event: 'sync' }, () => {
				if (!this.channel) return;
				const state = this.channel.presenceState<UserPresence>();
				const activeUsers = new Map<string, UserPresence>();
				
				for (const [key, presences] of Object.entries(state)) {
					if (presences && presences.length > 0) {
						activeUsers.set(key, presences[0]!);
					}
				}
				this.callbacks.onPresenceSync(activeUsers);
			})
			.subscribe((status, error) => {
				if (error) {
					this.callbacks.onError(new Error(`Realtime subscription failed: ${error.message}`));
				}
			});
	}

	public async broadcastCursor(cursorX: number, cursorY: number, activeTool: string): Promise<void> {
		if (!this.channel) return;
		await this.channel.track({
			userId: this.userId,
			cursorX,
			cursorY,
			activeTool,
			onlineAt: new Date().toISOString()
		});
	}

	public async updateElement(element: Partial<CanvasElement> & { id: string }): Promise<void> {
		const { error } = await this.supabase
			.from('canvas_elements')
			.update({
				...element,
				last_modified_by: this.userId,
				updated_at: new Date().toISOString()
			})
			.eq('id', element.id)
			.eq('workspace_id', this.workspaceId);

		if (error) {
			throw new Error(`Failed to update canvas element: ${error.message}`);
		}
	}

	public async teardown(): Promise<void> {
		if (this.channel) {
			await this.supabase.removeChannel(this.channel);
			this.channel = null;
		}
	}
}
```

---

### 4.3 System Design: Real-time Multi-tenant Collaborative Workspace Architecture (Lekhan)

```mermaid
graph TD
    subgraph Clients ["Collaborative Clients (Browsers)"]
        UserA["User A (Editor)"]
        UserB["User B (Editor)"]
        UserC["User C (Viewer)"]
    end

    subgraph EdgeTier ["Supabase Edge & Ingestion Gateway"]
        KongGW["Kong API Gateway"]
        AuthService["GoTrue Auth Service"]
        DenoEdge["Deno Edge Function (CRDT Snapshot Compactor)"]
    end

    subgraph DataRealtimeCluster ["Postgres & Realtime Cluster"]
        SupavisorPool["Supavisor (Transaction Mode Pooler)"]
        PostgresPrimary[("PostgreSQL 16 DB (RLS Enforced)")]
        WAL_Stream["WAL Logical Replication Engine"]
        PhoenixRealtime["Elixir Realtime Cluster (Presence + CDC Channels)"]
    end

    subgraph ColdStorage ["Storage & Snapshots"]
        S3Bucket[("Supabase Storage (Canvas PNG/Vector Export)")]
    end

    UserA -->|WSS Presence & State| KongGW
    UserB -->|WSS Presence & State| KongGW
    UserC -->|HTTPS Initial State| KongGW

    KongGW --> AuthService
    KongGW --> PhoenixRealtime
    KongGW --> SupavisorPool

    SupavisorPool --> PostgresPrimary
    PostgresPrimary --> WAL_Stream
    WAL_Stream --> PhoenixRealtime
    PhoenixRealtime -.->|Multiplexed WSS Push| KongGW

    DenoEdge -->|Periodic Vector Checkpoint| PostgresPrimary
    DenoEdge -->|Export Raster| S3Bucket
```

#### Key Architecture Highlights:
1. **Separation of Ephemeral vs Persistent State**:
   - Ephemeral mouse cursor coordinates, selection bounding boxes, and typing indicators are broadcast entirely in-memory through **Supabase Realtime Presence Channels** (zero database writes, zero disk I/O).
   - Canvas element creations, modifications, and deletions are written to PostgreSQL via RLS-protected transactions, generating durable WAL records.
2. **Deterministic Conflict Resolution**: Elements maintain monotonic version counters. If concurrent edits arrive, the engine adopts Last-Write-Wins (LWW) per attribute or applies CRDT delta transforms.

---

### 4.4 Real-World Root Cause Analysis: RLS Subquery Full Table Scan Bottleneck

#### The Incident Post-Mortem:
- **Symptom**: In Lekhan, when active workspaces grew past 5,000 members and $500,000$ canvas elements, client queries to fetch workspace elements (`/rest/v1/canvas_elements?workspace_id=eq.xxx`) degraded from $12\text{ms}$ to over $3,800\text{ms}$, leading to HTTP 504 Gateway Timeouts.
- **Triage & Database EXPLAIN (ANALYZE, BUFFERS) Profiling**:
  - Ran `EXPLAIN ANALYZE` on the PostgREST-generated query.
  - Discovered that the RLS policy:
    ```sql
    CREATE POLICY "bad_policy" ON canvas_elements FOR SELECT USING (
        workspace_id IN (SELECT workspace_id FROM workspace_members WHERE user_id = auth.uid())
    );
    ```
    caused PostgreSQL to execute a **correlated subquery Seq Scan** across the entire `canvas_elements` table for every evaluated row.
  - Total shared buffer read hits spiked to over $1,200,000$ pages per query.
- **The Fix**:
  1. Replaced the subquery with an optimized, immutable `SECURITY DEFINER` function `check_is_workspace_member(workspace_id, auth.uid())` marked as `STABLE`.
  2. Created a composite B-Tree index on `workspace_members(workspace_id, user_id)`.
  3. Added explicit filter indices on `canvas_elements(workspace_id)`.
- **Outcome**: Execution plan converted from a full table scan to an `Index Scan` using the composite index; query execution time dropped from $3,800\text{ms}$ to $0.85\text{ms}$ (a 4,400x speedup).

---

## 5. Common Anti-Patterns & Interviewer Traps

```sql
-- ❌ Anti-Pattern 1: Unindexed RLS Subqueries causing O(N*M) Cartesian Scans
CREATE POLICY "slow_policy" ON documents
FOR SELECT TO authenticated
USING (organization_id IN (SELECT org_id FROM users WHERE id = auth.uid()));
-- TRAP: Scans the 'users' table repeatedly for every single document in the database!
-- FIX: Wrap in a STABLE SECURITY DEFINER function or index organization_id + user_id.

-- ❌ Anti-Pattern 2: Forgetting WITH CHECK Clauses on UPDATE/INSERT
CREATE POLICY "insecure_update" ON accounts
FOR UPDATE TO authenticated
USING (owner_id = auth.uid());
-- TRAP: Users can view their own account, but can UPDATE owner_id to ANY OTHER USER'S ID!
-- FIX: Always provide a matching WITH CHECK (owner_id = auth.uid()) clause.

-- ❌ Anti-Pattern 3: Exposing Service Role Keys on the Client
-- TRAP: Bundling SUPABASE_SERVICE_ROLE_KEY into Next.js/React frontend environment variables.
-- The service role key BYPASSES ALL RLS POLICIES, granting full superuser database access.
-- FIX: Only expose SUPABASE_ANON_KEY on the client. Keep service role keys in secure server environments.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 Lekhan (Real-time Collaborative Canvas & Whiteboard)
- **Situation**: Lekhan needed to support real-time multi-user canvas collaboration, live cursor sharing, and workspace permissioning without maintaining an expensive custom distributed WebSocket cluster.
- **Task**: Architect a scalable real-time backend leveraging Supabase, ensuring sub-50ms canvas sync latency and bulletproof data isolation across multi-tenant workspaces.
- **Action**: Designed a hybrid architecture bifurcating transient presence data (Phoenix WebSocket channels) from durable element mutations (PostgreSQL WAL logical replication). Authored high-performance `SECURITY DEFINER` RLS policies backed by composite B-Tree indexes to prevent subquery query plan degradation.
- **Result**: Scaled the canvas to support 100+ concurrent collaborators per whiteboard with sub-35ms broadcast latency, achieving 99.9% uptime and zero security policy leaks during external penetration testing.

### 📌 DIYPC (E-Commerce Catalog & Custom PC Builder)
- **Situation**: User build compatibility configurations and catalog price tracking required secure multi-tenant data access with rapid client-side querying.
- **Task**: Implement authorization and real-time stock alert subscriptions using Supabase BaaS.
- **Action**: Authored comprehensive RLS rules governing public catalog reads vs authenticated user-saved custom PC builds. Implemented Realtime subscriptions on component inventory tables to notify builders immediately when price drops or restocks occurred.
- **Result**: Reduced backend API boilerplate by 80%, delivered instantaneous live inventory updates to shoppers, and maintained $< 15\text{ms}$ query response times.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **Supabase Architecture Stack**: Kong (API Gateway) $\rightarrow$ PostgREST (REST-to-SQL) $\rightarrow$ GoTrue (Auth/JWT) $\rightarrow$ Supavisor (PgBouncer pooler) $\rightarrow$ PostgreSQL Engine $\rightarrow$ Realtime (Elixir CDC WAL reader).
- **RLS Invariant**: `USING` filters readable rows (`SELECT`, `DELETE`, `UPDATE` target); `WITH CHECK` validates incoming row data (`INSERT`, `UPDATE` payload).
- **RLS Performance Rule**: Never write raw `IN (SELECT ...)` subqueries in RLS policies without indexes. Use `STABLE SECURITY DEFINER` functions to prevent recursive RLS execution and full table scans.
- **Realtime CDC**: Listens to PostgreSQL's **Logical Replication Slot** (`pg_wal`). Realtime Presence (ephemeral cursor/status) runs in-memory in Elixir without writing to PostgreSQL.
- **Supavisor Modes**:
  - *Transaction Mode (Port 6543)*: Ideal for serverless (Next.js/Lambda); releases connection after every transaction.
  - *Session Mode (Port 5432)*: Required for migrations, `LISTEN/NOTIFY`, and session-level variables.
- **Security Rule**: `anon` key respects RLS; `service_role` key completely bypasses RLS and must **never** be exposed to browser/mobile clients.
