DEFAULT_SEEDED_DOCS = [
    {
        "title": "System Design & Distributed Scalability Guidelines",
        "content": (
            "Distributed Systems & High-Throughput System Design: Key topics include rate limiting with Redis token bucket "
            "algorithms, distributed cache invalidation strategies, database sharding versus read replicas, CAP theorem "
            "tradeoffs, p99 latency optimization, idempotent message queues (Kafka, RabbitMQ), and microservice fault "
            "tolerance with circuit breakers. Probe candidates on single points of failure (SPOF), backpressure, and "
            "graceful degradation during network partitions."
        ),
        "metadata": {"role": "Backend / Staff Engineer", "technology": "System Design, Redis, Kafka", "source_type": "official_curriculum"}
    },
    {
        "title": "Modern Frontend & React Performance Benchmarks",
        "content": (
            "Frontend Architecture & Web Vitals: Key evaluation areas include React Server Components (RSC), App Router "
            "hydration, Core Web Vitals (LCP, INP, CLS), client-side memoization pitfalls, state management (Zustand, Redux), "
            "virtualized lists for high-density rendering, and accessible ARIA keyboard navigation. Candidates should trace "
            "browser rendering stages: Style, Layout, Paint, and Composite."
        ),
        "metadata": {"role": "Frontend / Full Stack Engineer", "technology": "React, TypeScript, Web Vitals", "source_type": "official_curriculum"}
    },
    {
        "title": "AI/ML & RAG Architecture Interview Guide",
        "content": (
            "AI Engineering, RAG & LLM Application Patterns: Critical topics include semantic chunking strategies, vector "
            "databases (FAISS, pgvector, Pinecone), embedding dimensionality, cosine similarity vs inner product, hybrid search "
            "(BM25 lexical + dense vector), cross-encoder reranking, hallucination mitigation, structured JSON schema "
            "enforcement, and evaluation metrics (faithfulness, groundedness, recall@k)."
        ),
        "metadata": {"role": "AI / ML / RAG Engineer", "technology": "Python, RAG, FAISS, LLMs", "source_type": "official_curriculum"}
    },
    {
        "title": "Relational Database Indexing & Transaction Isolation",
        "content": (
            "Database Internals & PostgreSQL Tuning: Probe B-tree vs GIN/GiST index trade-offs, composite index column "
            "ordering, MVCC snapshot isolation anomalies (dirty reads, phantom reads, write skew), serializable locking vs "
            "optimistic concurrency control, connection pooling (PgBouncer), vacuum bloat, and EXPLAIN ANALYZE plan diagnosis."
        ),
        "metadata": {"role": "Backend Engineer", "technology": "PostgreSQL, SQL, SQLite", "source_type": "official_curriculum"}
    },
    {
        "title": "API Security, Authentication & Zero-Trust Controls",
        "content": (
            "Application Security & Identity Architecture: Evaluate short-lived JWT access tokens paired with rotating HttpOnly "
            "refresh tokens, double-submit or SameSite CSRF defenses, Content-Security-Policy (CSP) XSS containment, constant-time "
            "secret comparison, parameterized queries against SQL injection, and tenant-scoped authorization checks."
        ),
        "metadata": {"role": "Security / Backend Engineer", "technology": "OAuth2, JWT, OWASP, CSP", "source_type": "official_curriculum"}
    },
    {
        "title": "Distributed Consensus, Raft & Multi-Region Replication",
        "content": (
            "Consensus & High Availability: Evaluate leader election timeouts, split-brain prevention via quorum leases, "
            "log replication commit indexes, synchronous vs asynchronous cross-region replication, RPO/RTO budgets, conflict "
            "resolution (CRDTs vs LWW), and linearizable reads."
        ),
        "metadata": {"role": "Staff / Principal Engineer", "technology": "Raft, Paxos, etcd", "source_type": "official_curriculum"}
    },
    {
        "title": "Event-Driven Pipelines & Apache Kafka Operations",
        "content": (
            "Streaming & Messaging Architectures: Assess partition key cardinality, hot-partition skew mitigation, consumer "
            "group rebalancing protocols, at-least-once vs exactly-once semantics, transactional outbox patterns, dead-letter "
            "queues (DLQ), and consumer lag backpressure alerts."
        ),
        "metadata": {"role": "Backend / Data Engineer", "technology": "Kafka, Event-Driven", "source_type": "official_curriculum"}
    },
    {
        "title": "Kubernetes Orchestration & Production Reliability",
        "content": (
            "Container Platforms & SRE Practices: Probe pod readiness vs liveness probes, Horizontal Pod Autoscaler (HPA) "
            "tuning, PodDisruptionBudgets, resource requests vs CPU throttling limits, zero-downtime rolling vs canary "
            "deployments, ingress rate limiting, and network policies."
        ),
        "metadata": {"role": "DevOps / SRE Engineer", "technology": "Kubernetes, Docker, Terraform", "source_type": "official_curriculum"}
    },
    {
        "title": "Observability, OpenTelemetry & SLO Error Budgets",
        "content": (
            "Telemetry & Diagnostics: Assess distributed trace context propagation (W3C TraceContext), structured JSON logging "
            "with correlation IDs, high-cardinality metric explosion risks in Prometheus, RED/USE golden signals, and multi-window "
            "burn-rate SLO alerting."
        ),
        "metadata": {"role": "SRE / Platform Engineer", "technology": "OpenTelemetry, Prometheus, Grafana", "source_type": "official_curriculum"}
    },
    {
        "title": "Node.js Runtime Event Loop & Async Concurrency",
        "content": (
            "JavaScript Runtime Internals: Probe microtask vs macrotask queues, blocking CPU work on the main thread, worker "
            "threads, stream backpressure handling via pipeline(), AbortSignal timeout propagation, memory leak diagnosis with "
            "heap snapshots, and graceful SIGTERM shutdown draining."
        ),
        "metadata": {"role": "Backend / Full Stack Engineer", "technology": "Node.js, TypeScript, Express", "source_type": "official_curriculum"}
    },
    {
        "title": "Caching Topologies, Hot Keys & Consistency Patterns",
        "content": (
            "Low-Latency Caching: Contrast read-through, write-through, cache-aside, and write-behind policies; mitigate cache "
            "stampedes via request coalescing (singleflight) or randomized TTL jitter; handle hot keys via local L1 LRU caches "
            "and key salting."
        ),
        "metadata": {"role": "Backend / Systems Engineer", "technology": "Redis, Memcached, CDN", "source_type": "official_curriculum"}
    },
    {
        "title": "API Contracts: REST, GraphQL Federation & gRPC",
        "content": (
            "Service Communication Design: Evaluate REST idempotency keys and HTTP status semantics, gRPC HTTP/2 protobuf "
            "schema evolution and streaming, GraphQL N+1 DataLoader batching, cursor-based vs offset pagination trade-offs, and "
            "backward-compatible versioning."
        ),
        "metadata": {"role": "Full Stack / Platform Engineer", "technology": "REST, gRPC, GraphQL", "source_type": "official_curriculum"}
    },
    {
        "title": "Cloud Cost Optimization & FinOps Engineering",
        "content": (
            "Scalable Unit Economics: Assess autoscaling step policies, spot vs reserved compute commitments, storage lifecycle "
            "tiering, LLM prompt caching and model tier routing (lite vs frontier models), egress transfer minimization, and "
            "per-tenant usage metering."
        ),
        "metadata": {"role": "Staff / Cloud Architect", "technology": "AWS, GCP, Cloud FinOps", "source_type": "official_curriculum"}
    },
    {
        "title": "Payment Systems, Ledgers & Financial Idempotency",
        "content": (
            "Fintech Core Patterns: Probe double-entry immutable accounting ledgers, distributed idempotency keys under retry "
            "storms, webhook signature verification and replay protection, reconciliation jobs, and two-phase authorization/capture "
            "state machines."
        ),
        "metadata": {"role": "Backend Engineer", "technology": "Fintech, PostgreSQL, Stripe", "source_type": "official_curriculum"}
    },
    {
        "title": "Data Lakehouse & Batch/Streaming ETL Design",
        "content": (
            "Modern Data Engineering: Evaluate Iceberg/Delta Lake ACID table formats, partitioning and compaction strategies, "
            "late-arriving event watermarks in Apache Beam/Spark, slowly changing dimensions (SCD Type 2), and data contract "
            "schema validation."
        ),
        "metadata": {"role": "Data Engineer", "technology": "Spark, BigQuery, Iceberg", "source_type": "official_curriculum"}
    },
    {
        "title": "LLM Guardrails, Structured Output & Latency Budgets",
        "content": (
            "Production GenAI Engineering: Probe schema validation and repair retries, prompt injection isolation between system "
            "instructions and untrusted user documents, streaming TTFT optimization, fallback model routing, and circuit breakers "
            "preventing fabricated defaults on provider outages."
        ),
        "metadata": {"role": "AI / ML Engineer", "technology": "Gemini, LLMs, Pydantic", "source_type": "official_curriculum"}
    },
    {
        "title": "Front-End Accessibility, Forms & Resilient UX",
        "content": (
            "Product Engineering Standards: Assess WCAG contrast ratios, semantic landmarks, keyboard focus trapping in modals, "
            "optimistic UI rollback on network failure, debounced search inputs, URL History deep-linking, and code-splitting "
            "lazy boundaries."
        ),
        "metadata": {"role": "Frontend / Product Engineer", "technology": "React, Accessibility, CSS", "source_type": "official_curriculum"}
    },
    {
        "title": "Testing Pyramids, CI/CD & Safe Release Engineering",
        "content": (
            "Automated Verification & Release Pipelines: Compare isolated unit tests, supertest/HTTP integration tests against "
            "real transactional stores, contract testing, browser CDP smoke verification, feature flag blast-radius containment, "
            "and automated rollback triggers."
        ),
        "metadata": {"role": "Full Stack / DevOps Engineer", "technology": "CI/CD, Testing, GitHub Actions", "source_type": "official_curriculum"}
    },
    {
        "title": "Technical Leadership, Trade-offs & Cross-Team Alignment",
        "content": (
            "Staff+ Engineering Leadership: Probe how candidates frame RFC trade-offs with product and security stakeholders, "
            "pay down systemic architectural debt without halting roadmap velocity, mentor engineers through design reviews, and "
            "escalate high-risk timeline blockers early."
        ),
        "metadata": {"role": "Engineering Manager / Staff Engineer", "technology": "Leadership, Architecture", "source_type": "official_curriculum"}
    },
    {
        "title": "STAR Behavioral Mastery & Blameless Postmortems",
        "content": (
            "Behavioral Evaluation Bar: Strong candidates ground Situation, Task, Action, and Result in personal ownership ('I' "
            "vs vague 'we'), measurable metrics (latency, error rate, cost, adoption), honest reflection on mistakes made during "
            "production incidents, and concrete preventative safeguards shipped afterward."
        ),
        "metadata": {"role": "All Engineering Roles", "technology": "Behavioral, STAR, Postmortems", "source_type": "official_curriculum"}
    }
]
