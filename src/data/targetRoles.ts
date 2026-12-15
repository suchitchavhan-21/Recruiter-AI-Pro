export type SeniorityLevel = "Junior" | "Mid" | "Senior" | "Staff";

export interface SeniorityLevelSpec {
  id: SeniorityLevel;
  label: string;
  shortLabel: string;
  quantifiedMetricTarget: number;
  atsExpectation: string;
  difficultyApiValue: "Entry" | "Mid" | "Senior" | "Expert";
}

export const SENIORITY_LEVEL_SPECS: SeniorityLevelSpec[] = [
  {
    id: "Junior",
    label: "Junior · L3 / Associate",
    shortLabel: "Junior (L3)",
    quantifiedMetricTarget: 2,
    atsExpectation: "Evaluate clean fundamentals, project ownership, testing hygiene, and core stack proficiency.",
    difficultyApiValue: "Entry"
  },
  {
    id: "Mid",
    label: "Mid-Level · L4",
    shortLabel: "Mid (L4)",
    quantifiedMetricTarget: 3,
    atsExpectation: "Evaluate production feature delivery, debugging rigor, API/state trade-offs, and quantified impact.",
    difficultyApiValue: "Mid"
  },
  {
    id: "Senior",
    label: "Senior · L5",
    shortLabel: "Senior (L5)",
    quantifiedMetricTarget: 4,
    atsExpectation: "Evaluate end-to-end system ownership, latency/reliability bottlenecks, mentoring, and measurable scale metrics.",
    difficultyApiValue: "Senior"
  },
  {
    id: "Staff",
    label: "Staff / Principal · L6+",
    shortLabel: "Staff+ (L6)",
    quantifiedMetricTarget: 5,
    atsExpectation: "Evaluate cross-team architecture, organizational leverage, failure-domain isolation, and business-level ROI.",
    difficultyApiValue: "Expert"
  }
];

export interface RoleConceptCluster {
  concept: string;
  aliases: string[];
}

export interface TargetRoleSpec {
  id: string;
  title: string;
  category: "Engineering" | "AI & Data" | "Systems" | "Security" | "Product";
  matchRegex: RegExp;
  coreSkills: string[];
  conceptClusters: RoleConceptCluster[];
  rubricFocus: string;
}

export const TARGET_ROLE_CATALOG: TargetRoleSpec[] = [
  {
    id: "backend-engineer",
    title: "Backend Engineer",
    category: "Engineering",
    matchRegex: /\b(backend|api|server|ledger|microservices?)\b/i,
    coreSkills: ["API", "PostgreSQL", "SQL", "Redis", "Docker", "Kubernetes", "Microservices", "REST", "Latency", "Observability"],
    conceptClusters: [
      { concept: "Relational Storage", aliases: ["postgresql", "postgres", "mysql", "sqlite", "cockroachdb", "sql"] },
      { concept: "Caching & Queues", aliases: ["redis", "memcached", "kafka", "sqs", "rabbitmq", "celery"] },
      { concept: "Service Transport", aliases: ["rest", "restful", "grpc", "graphql", "websockets"] },
      { concept: "Reliability & Telemetry", aliases: ["observability", "opentelemetry", "prometheus", "grafana", "latency", "p99"] }
    ],
    rubricFocus: "API idempotency, relational concurrency, caching trade-offs, and p99 latency resilience"
  },
  {
    id: "frontend-engineer",
    title: "Frontend Engineer",
    category: "Engineering",
    matchRegex: /\b(frontend|front-end|ui|web\s+engineer|react)\b/i,
    coreSkills: ["TypeScript", "React", "Next.js", "HTML", "CSS", "Accessibility", "Web Vitals", "Testing", "Vite", "State Management"],
    conceptClusters: [
      { concept: "Modern UI Frameworks", aliases: ["react", "next.js", "nextjs", "rsc", "server components"] },
      { concept: "Rendering & Web Vitals", aliases: ["web vitals", "lcp", "cls", "inp", "ssr", "hydration"] },
      { concept: "Accessibility & Semantics", aliases: ["accessibility", "a11y", "wcag", "aria"] },
      { concept: "State & Testing", aliases: ["redux", "zustand", "playwright", "vitest", "jest", "testing library"] }
    ],
    rubricFocus: "Rendering performance, Core Web Vitals, state synchronization, and WCAG accessibility"
  },
  {
    id: "full-stack-engineer",
    title: "Full Stack Engineer",
    category: "Engineering",
    matchRegex: /\b(full\s*stack|fullstack|product\s+engineer)\b/i,
    coreSkills: ["TypeScript", "React", "Node.js", "SQL", "REST", "Testing", "Docker", "Authentication", "Caching", "CI/CD"],
    conceptClusters: [
      { concept: "Frontend Runtime", aliases: ["react", "next.js", "typescript", "tailwind"] },
      { concept: "Backend Services", aliases: ["node.js", "express", "fastapi", "graphql", "rest"] },
      { concept: "Data & Auth", aliases: ["postgresql", "sqlite", "oauth", "jwt", "session"] },
      { concept: "Delivery & Quality", aliases: ["ci/cd", "docker", "playwright", "integration testing"] }
    ],
    rubricFocus: "End-to-end API contracts, auth security boundaries, data modeling, and UI responsiveness"
  },
  {
    id: "ai-llm-engineer",
    title: "AI / LLM Engineer",
    category: "AI & Data",
    matchRegex: /\b(ai\s*\/?\s*llm|llm|agentic|generative\s+ai|gen\s*ai|ai\s+engineer|alignment)\b/i,
    coreSkills: ["LLM", "RAG", "Embeddings", "Vector Search", "Function Calling", "Prompt Engineering", "Evaluation", "Python", "TypeScript", "Latency"],
    conceptClusters: [
      { concept: "Vector Search & Retrieval Indexing", aliases: ["rag", "faiss", "pgvector", "pinecone", "qdrant", "weaviate", "hybrid search"] },
      { concept: "Agentic Tool Use & Function Calling", aliases: ["function calling", "tool use", "mcp", "model context protocol", "structured outputs"] },
      { concept: "LLM Evaluation & Safety", aliases: ["evals", "evaluation", "red teaming", "guardrails", "hallucination"] },
      { concept: "Model Adaptation & Serving", aliases: ["fine-tuning", "lora", "dpo", "rlhf", "vllm", "inference"] }
    ],
    rubricFocus: "RAG retrieval precision, structured outputs, agent tool reliability, eval harnesses, and cost/latency budgets"
  },
  {
    id: "mlops-eval-engineer",
    title: "MLOps / Eval Engineer",
    category: "AI & Data",
    matchRegex: /\b(mlops|ml\s+ops|eval\s+engineer|model\s+reliability|inference\s+infra|ml\s+platform)\b/i,
    coreSkills: ["MLOps", "Evaluation", "Model Serving", "Python", "Kubernetes", "Docker", "Observability", "Feature Store", "CI/CD", "Drift Detection"],
    conceptClusters: [
      { concept: "Model Serving & GPU Infra", aliases: ["vllm", "tgi", "triton", "torchserve", "kubernetes", "cuda"] },
      { concept: "Evaluation & Experimentation", aliases: ["mlflow", "wandb", "weights & biases", "evals", "benchmarks", "a/b testing"] },
      { concept: "Telemetry & Guardrails", aliases: ["langfuse", "langsmith", "opentelemetry", "prometheus", "drift detection"] },
      { concept: "Data & Feature Pipelines", aliases: ["feature store", "feast", "airflow", "ray", "spark"] }
    ],
    rubricFocus: "Automated eval pipelines, canary model rollouts, GPU utilization, drift alerts, and reproducible artifacts"
  },
  {
    id: "system-architect",
    title: "System Architect",
    category: "Systems",
    matchRegex: /\b(system\s+architect|solutions\s+architect|distributed\s+systems|principal\s+systems)\b/i,
    coreSkills: ["Architecture", "Scalability", "Availability", "SLA", "Caching", "Replication", "Security", "Trade-offs", "Observability", "Cost Optimization"],
    conceptClusters: [
      { concept: "Distributed Consensus & Partitioning", aliases: ["sharding", "consistent hashing", "raft", "paxos", "replication"] },
      { concept: "Resilience Patterns", aliases: ["circuit breaker", "backpressure", "rate limiting", "idempotency", "multi-region"] },
      { concept: "High-Throughput Messaging", aliases: ["kafka", "event sourcing", "cqrs", "pub/sub", "websockets"] },
      { concept: "SLOs & FinOps", aliases: ["sla", "slo", "cost optimization", "capacity planning"] }
    ],
    rubricFocus: "Failure-domain isolation, consistency vs availability trade-offs, capacity math, and multi-region resilience"
  },
  {
    id: "devops-engineer",
    title: "DevOps Engineer",
    category: "Systems",
    matchRegex: /\b(devops|sre|site\s+reliability|platform\s+engineer|cloud\s+infra)\b/i,
    coreSkills: ["Kubernetes", "Terraform", "CI/CD", "AWS", "GCP", "Prometheus", "Grafana", "Docker", "Linux", "Incident Response"],
    conceptClusters: [
      { concept: "Infrastructure as Code", aliases: ["terraform", "opentofu", "pulumi", "cloudformation", "aws cdk"] },
      { concept: "Container Orchestration", aliases: ["kubernetes", "k8s", "helm", "docker", "ecs", "eks"] },
      { concept: "Observability & Incident Ops", aliases: ["prometheus", "grafana", "opentelemetry", "pagerduty", "slo"] },
      { concept: "GitOps & Release Safety", aliases: ["github actions", "argocd", "canary", "blue-green", "rollback"] }
    ],
    rubricFocus: "Zero-downtime rollouts, IaC drift prevention, SLO alerting, Linux/network debugging, and incident response"
  },
  {
    id: "data-engineer",
    title: "Data Engineer",
    category: "AI & Data",
    matchRegex: /\b(data\s+engineer|analytics\s+engineer|etl|data\s+platform)\b/i,
    coreSkills: ["Python", "SQL", "ETL", "Spark", "Airflow", "dbt", "BigQuery", "Snowflake", "Kafka", "Data Modeling"],
    conceptClusters: [
      { concept: "Batch & Stream Processing", aliases: ["spark", "flink", "kafka", "beam", "streaming"] },
      { concept: "Warehousing & Modeling", aliases: ["bigquery", "snowflake", "redshift", "duckdb", "iceberg", "parquet"] },
      { concept: "Orchestration & Transform", aliases: ["airflow", "dagster", "dbt", "dataform", "etl", "elt"] },
      { concept: "Data Quality & Lineage", aliases: ["data quality", "great expectations", "schema evolution", "lineage"] }
    ],
    rubricFocus: "Idempotent pipelines, partitioning/clustering, late-arriving data, schema contracts, and query cost tuning"
  },
  {
    id: "security-engineer",
    title: "Security Engineer",
    category: "Security",
    matchRegex: /\b(security|appsec|infosec|zero-trust|cyber\s*security)\b/i,
    coreSkills: ["Zero Trust", "Threat Modeling", "IAM", "OAuth", "mTLS", "KMS", "OWASP", "AppSec", "SAST", "Incident Response"],
    conceptClusters: [
      { concept: "Identity & Federation", aliases: ["iam", "oidc", "oauth2", "oauth", "saml", "rbac"] },
      { concept: "Transport & Secrets", aliases: ["mtls", "tls", "kms", "hsm", "vault", "encryption"] },
      { concept: "AppSec & Vulnerability Management", aliases: ["owasp", "sast", "dast", "cve", "ssrf", "csrf", "xss"] },
      { concept: "Cloud & Container Hardening", aliases: ["seccomp", "apparmor", "zero trust", "threat modeling", "audit logs"] }
    ],
    rubricFocus: "Threat modeling, least-privilege IAM, cryptographic key lifecycle, AppSec exploit prevention, and auditability"
  },
  {
    id: "product-manager",
    title: "Product Manager",
    category: "Product",
    matchRegex: /\b(product\s+manager|product\s+director|pm\b|product\s+lead)\b/i,
    coreSkills: ["Product Strategy", "Roadmap", "A/B Testing", "SQL", "Metrics", "RICE", "User Research", "PRDs", "Cross-Functional Leadership", "Go-to-Market"],
    conceptClusters: [
      { concept: "Experimentation & Analytics", aliases: ["a/b testing", "sql", "cohort", "funnel", "kpi", "okr"] },
      { concept: "Prioritization & Discovery", aliases: ["rice", "roadmap", "user research", "prd", "discovery"] },
      { concept: "AI & Technical Trade-offs", aliases: ["eval metrics", "latency", "privacy", "build vs buy"] }
    ],
    rubricFocus: "Outcome-driven prioritization, experiment design, ambiguous trade-offs, and cross-functional alignment"
  },
  {
    id: "staff-principal-engineer",
    title: "Staff / Principal Engineer",
    category: "Systems",
    matchRegex: /\b(staff|principal|distinguished)\b/i,
    coreSkills: ["Architecture", "Technical Strategy", "Cross-Team Alignment", "Scalability", "Reliability", "Trade-offs", "Mentorship", "Observability", "Security", "Cost Optimization"],
    conceptClusters: [
      { concept: "Org-Wide Architecture", aliases: ["technical strategy", "rfc", "migration", "multi-team", "platform"] },
      { concept: "System Boundaries & Resilience", aliases: ["isolation", "sla", "slo", "distributed systems", "latency"] },
      { concept: "Engineering Leverage", aliases: ["mentorship", "standards", "cost optimization", "reliability"] }
    ],
    rubricFocus: "Cross-org technical strategy, irreversible architecture decisions, risk/ROI framing, and engineering multipliers"
  }
];

export function getTargetRoleTitles(): string[] {
  return TARGET_ROLE_CATALOG.map((r) => r.title);
}

export function findTargetRoleSpec(roleTitle?: string | null): TargetRoleSpec | undefined {
  const clean = (roleTitle || "").trim();
  if (!clean) return undefined;
  const exact = TARGET_ROLE_CATALOG.find((r) => r.title.toLowerCase() === clean.toLowerCase());
  if (exact) return exact;
  return TARGET_ROLE_CATALOG.find((r) => r.matchRegex.test(clean));
}

export function normalizeSeniorityLevel(raw?: string | null): SeniorityLevel {
  const value = (raw || "").trim().toLowerCase();
  if (value === "junior" || value === "entry" || value === "easy" || value === "l3" || value === "associate") {
    return "Junior";
  }
  if (value === "mid" || value === "medium" || value === "l4" || value === "intermediate") {
    return "Mid";
  }
  if (value === "staff" || value === "principal" || value === "expert" || value === "l6" || value === "l7") {
    return "Staff";
  }
  return "Senior";
}

export function getSenioritySpec(level?: string | null): SeniorityLevelSpec {
  const normalized = normalizeSeniorityLevel(level);
  return SENIORITY_LEVEL_SPECS.find((s) => s.id === normalized) || SENIORITY_LEVEL_SPECS[2];
}
