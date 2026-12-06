export interface DeterministicATSMetrics {
  wordCount: number;
  lineCount: number;
  bulletCount: number;
  quantifiedBulletCount: number;
  contactSignals: {
    hasEmail: boolean;
    hasPhone: boolean;
    hasLinkedIn: boolean;
    hasGitHub: boolean;
  };
  detectedSections: string[];
  missingSections: string[];
  matchedRoleKeywords: string[];
  missingRoleKeywords: string[];
  keywordSource?: "job_description" | "role_preset";
  deterministicFormattingScore: number;
  deterministicKeywordScore: number;
}

const ROLE_KEYWORDS_BY_DOMAIN: Array<{ match: RegExp; keywords: string[] }> = [
  {
    match: /frontend|ui|web|react/i,
    keywords: ["TypeScript", "React", "Next.js", "HTML", "CSS", "Accessibility", "Web Vitals", "Testing", "Vite", "State Management"]
  },
  {
    match: /backend|api|distributed|systems/i,
    keywords: ["API", "PostgreSQL", "SQL", "Redis", "Docker", "Kubernetes", "Microservices", "REST", "Latency", "Observability"]
  },
  {
    match: /architect|principal|staff/i,
    keywords: ["Architecture", "Scalability", "Availability", "SLA", "Caching", "Replication", "Security", "Trade-offs", "Observability", "Cost Optimization"]
  },
  {
    match: /devops|sre|cloud|platform|infra/i,
    keywords: ["Kubernetes", "Terraform", "CI/CD", "AWS", "GCP", "Prometheus", "Grafana", "Docker", "Linux", "Incident Response"]
  },
  {
    match: /data|ml|ai|machine learning/i,
    keywords: ["Python", "SQL", "ETL", "Spark", "Airflow", "TensorFlow", "PyTorch", "Evaluation", "Embeddings", "Vector"]
  }
];

const DEFAULT_KEYWORDS = [
  "TypeScript",
  "Python",
  "SQL",
  "Docker",
  "CI/CD",
  "API",
  "Testing",
  "Architecture",
  "Performance",
  "Security"
];

const SYNONYM_GROUPS: string[][] = [
  ["typescript", "ts"],
  ["javascript", "js"],
  ["kubernetes", "k8s"],
  ["postgresql", "postgres"],
  ["react", "react.js", "reactjs"],
  ["node.js", "nodejs", "node"],
  ["next.js", "nextjs"],
  ["ci/cd", "continuous integration", "continuous delivery", "continuous deployment"],
  ["risk management", "risk mgmt"],
  ["microservices", "micro-services"],
  ["graphql", "graph ql"],
  ["rest", "restful", "rest api"],
  ["aws", "amazon web services"],
  ["gcp", "google cloud", "google cloud platform"],
  ["machine learning", "ml"],
  ["artificial intelligence", "ai"],
  ["retrieval augmented generation", "rag"],
  ["sql", "structured query language"],
  ["test driven development", "tdd"],
  ["product management", "pm", "product mgmt"],
  ["site reliability", "sre"]
];

const KNOWN_TECHNICAL_CATALOG = Array.from(
  new Set([
    ...ROLE_KEYWORDS_BY_DOMAIN.flatMap((d) => d.keywords),
    ...SYNONYM_GROUPS.map((g) => g[0]),
    "Python",
    "Go",
    "Java",
    "Rust",
    "C++",
    "Redis",
    "Kafka",
    "MongoDB",
    "SQLite",
    "FastAPI",
    "Express",
    "Tailwind",
    "OAuth",
    "JWT",
    "WebSockets",
    "WebRTC",
    "gRPC",
    "GraphQL",
    "Monitoring",
    "Security",
    "Distributed Systems",
    "System Design"
  ])
);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termAppearsInText(text: string, term: string): boolean {
  const escaped = escapeRegex(term);
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text);
}

function matchesWithSynonyms(text: string, keyword: string): boolean {
  if (termAppearsInText(text, keyword)) return true;
  const lowerKw = keyword.trim().toLowerCase();
  for (const group of SYNONYM_GROUPS) {
    if (group.includes(lowerKw)) {
      if (group.some((alias) => termAppearsInText(text, alias))) {
        return true;
      }
    }
  }
  return false;
}

function extractKeywordsFromJobDescription(jobDescription: string, targetRole: string): {
  keywords: string[];
  source: "job_description" | "role_preset";
} {
  const jdClean = (jobDescription || "").trim();
  if (jdClean.length < 20) {
    return { keywords: resolveKeywordsForRole(targetRole), source: "role_preset" };
  }

  const found: string[] = [];
  const seenLower = new Set<string>();
  const addKeyword = (raw: string) => {
    const clean = raw.trim();
    const key = clean.toLowerCase();
    if (!clean || clean.length < 2 || seenLower.has(key)) return;
    seenLower.add(key);
    found.push(clean);
  };

  for (const candidate of KNOWN_TECHNICAL_CATALOG) {
    if (matchesWithSynonyms(jdClean, candidate)) {
      addKeyword(candidate);
    }
  }

  // Extract explicit acronyms or mixed-case technical tokens from the JD (e.g., SLA, gRPC, FAISS, SLO)
  const techTokenMatches = jdClean.match(/\b(?:[A-Z]{2,6}|[a-z]+(?:js|\.py|\.io)|[a-z]{1,4}[A-Z][A-Za-z0-9]*|[A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b/g) || [];
  const stopAcronyms = new Set(["THE", "AND", "FOR", "WITH", "YOU", "OUR", "YOUR", "WILL", "ARE", "ALL", "USA", "USD", "REMOTE"]);
  for (const tok of techTokenMatches) {
    if (stopAcronyms.has(tok.toUpperCase())) continue;
    addKeyword(tok);
    if (found.length >= 16) break;
  }

  if (found.length < 3) {
    for (const fallbackKw of resolveKeywordsForRole(targetRole)) {
      addKeyword(fallbackKw);
      if (found.length >= 12) break;
    }
  }

  return { keywords: found.slice(0, 16), source: "job_description" };
}

function resolveKeywordsForRole(targetRole: string): string[] {
  for (const entry of ROLE_KEYWORDS_BY_DOMAIN) {
    if (entry.match.test(targetRole)) {
      return entry.keywords;
    }
  }
  return DEFAULT_KEYWORDS;
}

export function extractDeterministicATSMetrics(
  resumeText: string,
  targetRole: string,
  jobDescription?: string
): DeterministicATSMetrics {
  const normalized = resumeText.replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n").map((l) => l.trim()).filter(Boolean);
  const words = normalized ? normalized.split(/\s+/).filter(Boolean) : [];

  const bulletLines = lines.filter((line) => /^[-*•\u2022]\s+/.test(line) || /^\d+\.\s+/.test(line));
  const metricLines = (bulletLines.length > 0 ? bulletLines : lines).filter((line) =>
    /(\d+%|\$\d+|ms\b|s\b|rps\b|qps\b|\d+x\b|\b\d{2,}\+?\s*(users|requests|engineers|services|ms|mb|gb))/i.test(line)
  );

  const lower = normalized.toLowerCase();
  const contactSignals = {
    hasEmail: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(normalized),
    hasPhone: /(?:\+?\d[\d\s\-()]{6,}\d)/.test(normalized),
    hasLinkedIn: lower.includes("linkedin.com") || /\blinkedin\b/i.test(normalized),
    hasGitHub: lower.includes("github.com") || /\bgithub\b/i.test(normalized)
  };

  const sectionMatchers: Array<{ name: string; regex: RegExp }> = [
    { name: "Experience", regex: /\b(work\s+experience|professional\s+experience|experience|employment)\b/i },
    { name: "Skills", regex: /\b(technical\s+skills|core\s+skills|skills|technologies)\b/i },
    { name: "Education", regex: /\b(education|academic|degree|university)\b/i },
    { name: "Projects", regex: /\b(projects|selected\s+projects|open\s+source)\b/i },
    { name: "Summary", regex: /\b(summary|profile|objective)\b/i }
  ];

  const detectedSections: string[] = [];
  const missingSections: string[] = [];
  for (const sec of sectionMatchers) {
    if (sec.regex.test(normalized)) {
      detectedSections.push(sec.name);
    } else if (sec.name !== "Summary") {
      missingSections.push(sec.name);
    }
  }

  const { keywords: targetKeywords, source: keywordSource } = extractKeywordsFromJobDescription(
    jobDescription || "",
    targetRole
  );
  const matchedRoleKeywords = targetKeywords.filter((kw) => matchesWithSynonyms(normalized, kw));
  const missingRoleKeywords = targetKeywords.filter((kw) => !matchedRoleKeywords.includes(kw));

  const contactCount = Object.values(contactSignals).filter(Boolean).length;
  const sectionCoverageRatio = Math.min(1, detectedSections.length / 4);
  const metricBonus = Math.min(20, metricLines.length * 5);
  const lengthScore = words.length >= 200 && words.length <= 1200 ? 25 : words.length >= 100 ? 15 : 5;
  const deterministicFormattingScore = Math.max(
    10,
    Math.min(100, Math.round(contactCount * 8 + sectionCoverageRatio * 28 + metricBonus + lengthScore))
  );

  const deterministicKeywordScore = targetKeywords.length > 0
    ? Math.round((matchedRoleKeywords.length / targetKeywords.length) * 100)
    : 0;

  return {
    wordCount: words.length,
    lineCount: lines.length,
    bulletCount: bulletLines.length,
    quantifiedBulletCount: metricLines.length,
    contactSignals,
    detectedSections,
    missingSections,
    matchedRoleKeywords,
    missingRoleKeywords,
    keywordSource,
    deterministicFormattingScore,
    deterministicKeywordScore
  };
}
