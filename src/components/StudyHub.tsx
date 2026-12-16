import React, { useState } from "react";
import { apiFetch } from "../lib/api";
import { formatDisplayDate } from "../lib/dateUtils";
import {
  BookOpen,
  Terminal,
  FileText,
  ArrowRight,
  Layers,
  GitBranch,
  Archive,
  Search,
  CheckCircle2,
  Sparkles,
  X
} from "lucide-react";
import { SavedSTARStory, UserProfile } from "../types";
import { NeuralSegmentedTabs } from "./neural/NeuralPrimitives";
import LearnFromScratchWorkspace from "./learning/LearnFromScratchWorkspace";

interface StudyHubProps {
  currentUser: UserProfile | null;
  savedStarStories: SavedSTARStory[];
  onSaveStarStory: (story: SavedSTARStory) => Promise<boolean> | void;
  onDeleteStarStory: (id: string) => Promise<void> | void;
  onUseTemplate?: (company: string, role: string, jdText: string) => void;
}

interface StudyResource {
  title: string;
  description: string;
  url: string;
}

interface JDStudyTopicItem {
  id: string;
  topic: string;
  priority: "Core" | "Important" | "Bonus";
  currentTechStandard: string;
  whyItMatters: string;
  keyConcepts: string[];
  studyChecklist: string[];
  sampleQuestion: string;
  structuredStudyGuide: string;
}

interface JDStudyPlanResult {
  roleTitle: string;
  seniorityLevel: string;
  summary: string;
  recommendedStudyOrder: string[];
  mustKnowTopics: JDStudyTopicItem[];
  handsOnDrills: string[];
  modelUsed?: string;
}

interface RoleTemplate {
  id: string;
  category: "frontend" | "backend" | "ai" | "cloud" | "data_science" | "devops" | "system_design" | "product_management" | "cyber_security";
  categoryLabel: string;
  role: string;
  company: string;
  department: string;
  skills: string[];
  questions: string[];
  jdText: string;
  studyResources: StudyResource[];
}

export default function StudyHub({
  currentUser,
  savedStarStories,
  onSaveStarStory,
  onDeleteStarStory,
  onUseTemplate
}: StudyHubProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    "star_builder" | "learn_scratch" | "jd_prep" | "templates" | "system_design" | "algorithmic" | "behavioral_bank"
  >("star_builder");

  // JD-driven pre-interview study roadmap state
  const [jdStudyRole, setJdStudyRole] = useState("");
  const [jdStudySeniority, setJdStudySeniority] = useState("Senior");
  const [jdStudyText, setJdStudyText] = useState("");
  const [jdStudyPlan, setJdStudyPlan] = useState<JDStudyPlanResult | null>(null);
  const [isGeneratingStudyPlan, setIsGeneratingStudyPlan] = useState(false);
  const [studyPlanError, setStudyPlanError] = useState<string | null>(null);
  const [studiedTopicIds, setStudiedTopicIds] = useState<string[]>([]);

  // Filter templates category & search selection
  const [selectedTemplateCat, setSelectedTemplateCat] = useState<string>("all");
  const [templateSearch, setTemplateSearch] = useState<string>("");

  // Expanded template ID for viewing study material resources
  const [expandedTmplId, setExpandedTmplId] = useState<string | null>(null);

  // STAR Story builder inputs
  const [situation, setSituation] = useState("");
  const [task, setTask] = useState("");
  const [action, setAction] = useState("");
  const [result, setResult] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);
  const [evaluation, setEvaluation] = useState<{
    overallRating: string;
    critiqueSituation: string;
    critiqueTask: string;
    critiqueAction: string;
    critiqueResult: string;
    expertModelStory: string;
  } | null>(null);

  const showToast = (text: string, type: "success" | "error" | "info" = "success") => {
    setStatusNotice({ text, type });
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const handleGenerateStudyPlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStudyPlanError(null);
    if (jdStudyText.trim().length < 20) {
      setStudyPlanError("Paste a job description (at least 20 characters) to map required topics.");
      return;
    }

    setIsGeneratingStudyPlan(true);
    try {
      const res = await apiFetch("/api/interviews/study-topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jd: jdStudyText.trim(),
          ...(jdStudyRole.trim() ? { role: jdStudyRole.trim() } : {}),
          seniorityLevel: jdStudySeniority
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.studyPlan) {
        const msg =
          data?.error?.message || data?.error || "Failed to generate JD study roadmap.";
        throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      }
      setJdStudyPlan(data.studyPlan);
      setStudiedTopicIds([]);
      showToast(
        `Generated ${data.studyPlan.mustKnowTopics?.length || 0} current-tech study topics for ${
          data.studyPlan.roleTitle || jdStudyRole || "your target JD"
        }.`,
        "success"
      );
    } catch (err: any) {
      setStudyPlanError(err?.message || "Failed to generate study topics.");
    } finally {
      setIsGeneratingStudyPlan(false);
    }
  };

  const toggleTopicStudied = (topicId: string) => {
    setStudiedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
    );
  };

  // Curated templates matching the requested categories exactly
  const curatedTemplates: RoleTemplate[] = [
    {
      id: "tmpl-frontend",
      category: "frontend",
      categoryLabel: "Frontend Engineering",
      role: "Senior Frontend Platform Architect",
      company: "Vercel",
      department: "Framework Core & Hydration Engine",
      skills: ["React 19 Server Actions", "Next.js App Router", "HMR Optimization", "Web Vitals Optimization", "Edge SSR Streaming"],
      questions: [
        "How would you coordinate React Server Components (RSC) and Client Components during hybrid client-side route transitions?",
        "Deconstruct how Next.js conducts localized chunk prefetching without main-thread blocking."
      ],
      jdText: `We are seeking an outstanding Senior Frontend Platform Architect.
You will lead technical design for low-latency hydration models and edge-hosted rendering orchestration.
Requirements:
- Deep expertise in DOM streaming engines and AST bundler optimization compilers.
- Extensive knowledge of rendering cycles, paint benchmarks, and core Web Vitals.`,
      studyResources: [
        {
          title: "React 19 Server Components Specifications",
          description: "Official documentation detailing Server Components architecture, Actions, and the hydration pipeline.",
          url: "https://react.dev/reference/rsc/server-components"
        },
        {
          title: "Next.js App Router Architecture",
          description: "Comprehensive guide on layout routing, partial rendering, streaming HTML, and route prefetching.",
          url: "https://nextjs.org/docs/app/building-your-application/routing"
        },
        {
          title: "Web Vitals Performance Metrics Guide",
          description: "Technical MDN & web.dev specifications for optimizing LCP, FID, CLS, and Interaction to Next Paint (INP).",
          url: "https://web.dev/explore/vitals"
        },
        {
          title: "Frontend Developer Interactive Roadmap",
          description: "An industry-standard roadmap to navigate frontend system engineering, bundlers, and runtime optimizations.",
          url: "https://roadmap.sh/frontend"
        }
      ]
    },
    {
      id: "tmpl-backend",
      category: "backend",
      categoryLabel: "Backend Engineering",
      role: "Staff Distributed Ledger Engineer",
      company: "Stripe",
      department: "Core Billing Transactions",
      skills: ["Go Runtime Optimization", "Strict ACID Ledgers", "Redis Locking (Redlock)", "Idempotency Guarantees", "PostgreSQL Sharding"],
      questions: [
        "Design a robust, distributed idempotency model that guarantees exactly-once processing under extreme concurrent retry storms.",
        "How do you optimize double-entry bookkeeping ledgers to mitigate lock contention and write-amplification?"
      ],
      jdText: `Join Stripe to scale high-consistency financial billing infrastructure.
You will implement ledger systems with zero-tolerance failure bounds under massive query mutation spikes.
Requirements:
- Expert proficiency in strict ACID compliance patterns, database query planners, and high performance TCP runtimes.`,
      studyResources: [
        {
          title: "PostgreSQL Concurrency Control & MVCC Guide",
          description: "Official guide on relational isolation levels, multi-version concurrency control, and index lock optimization.",
          url: "https://www.postgresql.org/docs/current/mvcc.html"
        },
        {
          title: "Stripe API Engineering Standards",
          description: "Stripe's open development guidelines for building resilient, developer-centric, and idempotent web APIs.",
          url: "https://github.com/stripe/api-standards"
        },
        {
          title: "Designing Data-Intensive Applications Primer",
          description: "O'Reilly's classic reference reviews covering distributed logs, transaction boundaries, and system consensus.",
          url: "https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/"
        },
        {
          title: "Go Concurrency & Runtime Documentation",
          description: "Official Go specifications detailing channels, goroutines, scheduler execution, and waitgroup synchronization.",
          url: "https://go.dev/doc/"
        }
      ]
    },
    {
      id: "tmpl-ai",
      category: "ai",
      categoryLabel: "Artificial Intelligence",
      role: "Staff LLM Training Infrastructure Specialist",
      company: "OpenAI",
      department: "Supercomputing Scaling Group",
      skills: ["PyTorch Core", "JAX/XLA Parallelism", "Megatron-LM Sharding", "GPU Memory Kernels", "NCCL Collectives"],
      questions: [
        "Compare the memory and network trade-offs of Tensor Parallelism vs Pipeline Parallelism when training a 100B parameter model over InfiniBand channels.",
        "How would you troubleshoot and remediate a silent CUDA out-of-memory (OOM) fragmentation error during mid-epoch checkpointing?"
      ],
      jdText: `Lead performance optimization for our global training supercomputer clusters.
Tune distributed NCCL communication protocols, optimize memory layouts, and minimize synchronization overhead.
Requirements:
- Strong familiarity with multi-GPU/TPU distributed collective operations, high performance network interfaces, and bare-metal cluster topologies.`,
      studyResources: [
        {
          title: "PyTorch Distributed Training & FSDP Manual",
          description: "Official documentation outlining Fully Sharded Data Parallel, DistributedDataParallel, and sharding algorithms.",
          url: "https://pytorch.org/docs/stable/distributed.html"
        },
        {
          title: "NVIDIA Megatron-LM Multi-GPU Scaling Framework",
          description: "Source repository and technical specs for training large language models with extreme tensor parallelism.",
          url: "https://github.com/NVIDIA/Megatron-LM"
        },
        {
          title: "The Illustrated Transformer & Self-Attention Guide",
          description: "Visual, highly detailed mathematical and structural overview of deep multi-head attention systems.",
          url: "https://jalammar.github.io/illustrated-transformer/"
        },
        {
          title: "Deep Learning Textbook by Ian Goodfellow",
          description: "Standard academic resource on gradient descent scaling, network backprop, and distributed SGD algorithms.",
          url: "https://www.deeplearningbook.org/"
        }
      ]
    },
    {
      id: "tmpl-cloud",
      category: "cloud",
      categoryLabel: "Cloud Operations",
      role: "Lead Cloud Infrastructure Architect",
      company: "Google",
      department: "Google Cloud reliability engine",
      skills: ["Kubernetes Operator Development", "Raft Consensus Protocols", "BGP Anycast Routing", "Linux Kernel Core Tuning"],
      questions: [
        "Design an autonomous Kubernetes operator capable of managing stateful distributed clusters spanning three distinct cloud sectors.",
        "Analyze a scenario where a Raft consensus cluster suffers a network partition; deconstruct recovery steps and data consistency bounds."
      ],
      jdText: `Architect resilient platform infrastructure for Google Cloud products.
Ensure high availability and configure automatic recovery pipelines for hyper-scale cluster configurations.
Requirements:
- Proven experience with low-level kernel networking, high throughput queue systems, and BGP anycast architecture.`,
      studyResources: [
        {
          title: "Google SRE (Site Reliability Engineering) Books",
          description: "Official SRE handbooks defining service level objectives, cascading failure mitigation, and distributed system design.",
          url: "https://sre.google/sre-book/table-of-contents/"
        },
        {
          title: "Raft Consensus Protocol Specs & Interactive Visualization",
          description: "An animated walkthrough of leader election, heartbeat timeouts, and log replication safety bounds.",
          url: "https://raft.github.io/"
        },
        {
          title: "Kubernetes Operator Pattern & Extension Guide",
          description: "Concepts and SDK patterns to extend the Kubernetes API with stateful automation controllers.",
          url: "https://kubernetes.io/docs/concepts/extend-kubernetes/operator/"
        },
        {
          title: "DevOps & SRE Master Roadmap",
          description: "Detailed roadmap of systems engineering, routing protocols, cluster virtualization, and instrumentation layers.",
          url: "https://roadmap.sh/devops"
        }
      ]
    },
    {
      id: "tmpl-data",
      category: "data_science",
      categoryLabel: "Data Science & ML",
      role: "Principal Machine Learning Scientist",
      company: "Netflix",
      department: "Recommendation Algorithms & Vector Engines",
      skills: ["Python (Scikit / PyTorch)", "TensorFlow Architecture", "Distributed Spark ML", "Real-time Vector Search", "A/B Metrology"],
      questions: [
        "Deconstruct a real-time vector recommendation index designed to serve personalized results under 10ms matching latencies.",
        "How do you design a robust multi-armed bandit testing experiment to optimize recommendation algorithms under heavy cold-start churn?"
      ],
      jdText: `Formulate algorithms that drive personal choice recommendations for over 250 million international users.
Build deep learning structures, analyze complex user data profiles, and validate predictive performance metrics.
Requirements:
- Advanced degree or peer-reviewed history in Machine Learning, neural search embeddings, or collaborative filtering layers.`,
      studyResources: [
        {
          title: "FAISS Vector Search Engine Manual (Meta AI)",
          description: "Official guidelines for facebook AI similarity indexing patterns to achieve sub-millisecond similarity lookups.",
          url: "https://github.com/facebookresearch/faiss"
        },
        {
          title: "Scikit-Learn Machine Learning Algorithm Blueprint",
          description: "A highly intuitive flowchart guiding the selection of dataset estimators, regressions, and clusterings.",
          url: "https://scikit-learn.org/stable/tutorial/machine_learning_map/index.html"
        },
        {
          title: "An Introduction to Statistical Learning (ISLR)",
          description: "Free access to the classic machine learning book covering random forests, validation splits, and neural layers.",
          url: "https://www.statlearning.com/"
        },
        {
          title: "TensorFlow Recommenders & Multi-Task Models",
          description: "Guide on constructing deep ranking, candidate generation, and user feedback models inside TF.",
          url: "https://www.tensorflow.org/recommenders"
        }
      ]
    },
    {
      id: "tmpl-devops",
      category: "devops",
      categoryLabel: "DevOps & Pipelines",
      role: "Lead DevOps Deployment Specialist",
      company: "Linear",
      department: "Release Operations & Telemetry",
      skills: ["Terraform Cloud", "GitHub Actions CI/CD", "Docker Optimization", "Canary Deployment Routing", "OpenTelemetry Suites"],
      questions: [
        "Configure a zero-downtime blue-green deployment pipeline with automated canary rollback triggers keyed to 99th percentile error spikes.",
        "How would you eliminate drifts across 50 separate multi-tenant microservice environments using GitOps validation engines?"
      ],
      jdText: `Streamline release processes and developer pipelines.
Configure high-frequency continuous delivery networks and integrate system telemetry to ensure seamless updates.
Requirements:
- Mastery of infrastructure-as-code, Docker virtualization, edge container orchestration, and deep instrumentation suites.`,
      studyResources: [
        {
          title: "Terraform Infrastructure Language Core Documentation",
          description: "Detailed documentation for state management, configuration locks, and cloud orchestration blocks.",
          url: "https://developer.hashicorp.com/terraform/intro"
        },
        {
          title: "GitHub Actions CI/CD Automation Guide",
          description: "Official guide on pipeline creation, runner optimization, environment secrets, and custom actions.",
          url: "https://docs.github.com/en/actions"
        },
        {
          title: "OpenTelemetry Specifications & Instrumentation API",
          description: "Standards and APIs for collecting traces, metrics, and application logs in real-time.",
          url: "https://opentelemetry.io/docs/"
        },
        {
          title: "Docker Image Optimization Best Practices",
          description: "How to design secure, minimal-size multi-stage docker files and maximize layer caching.",
          url: "https://docs.docker.com/develop/develop-images/dockerfile_best-practices/"
        }
      ]
    },
    {
      id: "tmpl-design",
      category: "system_design",
      categoryLabel: "System Design",
      role: "Principal Systems Architect",
      company: "Meta",
      department: "Messenger Global Scale Delivery",
      skills: ["Real-time WebSockets", "Kafka Distributed Queues", "Apache Cassandra Databases", "Consistent Hashing Ring"],
      questions: [
        "Design a global, real-time message sync network for 2 billion active connections that ensures strict sequence delivery and offline state management.",
        "Explain how consistent hashing prevents cascading node failures when cluster capacity undergoes a rapid 10x auto-scale event."
      ],
      jdText: `Architect distributed messaging components operating under continuous hyper-concurrency.
Determine scaling strategies, database partitioning schemas, and caching layers to guarantee optimal message transmission metrics.
Requirements:
- Practical history building distributed systems handling millions of persistent concurrent WebSockets or long-polling channels.`,
      studyResources: [
        {
          title: "System Design Primer Repository by Donne Martin",
          description: "The gold-standard GitHub repository covering scalable system components, database partitions, and load balancer setups.",
          url: "https://github.com/donnemartin/system-design-primer"
        },
        {
          title: "Apache Kafka Streaming & Queue System Guide",
          description: "Official architecture manual covering partition scaling, offset commits, consumer replication, and durability.",
          url: "https://kafka.apache.org/documentation/"
        },
        {
          title: "Amazon's Dynamo Consistent Hashing Architecture",
          description: "The seminal engineering paper defining distributed consistent hashing rings and sloppy quorums.",
          url: "https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html"
        },
        {
          title: "System Design Career Learning Pathway",
          description: "Interactive roadmap outlining core systems mechanics: load balancers, proxies, caches, and CDN networks.",
          url: "https://roadmap.sh/system-design"
        }
      ]
    },
    {
      id: "tmpl-product",
      category: "product_management",
      categoryLabel: "Product Management",
      role: "Senior Technical Product Director",
      company: "Apple",
      department: "Siri AI Intelligence Platform",
      skills: ["AI Feature Roadmapping", "RICE Prioritization Matrix", "UX Telemetry Audits", "Hardware Acceleration Alignment"],
      questions: [
        "How would you prioritize on-device privacy-focused features versus cloud-hosted LLM extensions under rigid hardware manufacturing deadlines?",
        "Describe your methodology for utilizing user telemetry to iterate on a feature experiencing high initial activation churn."
      ],
      jdText: `Lead technical product definition for consumer-facing intelligence engines.
Bridge engineering, design, and hardware teams to deliver elegant, secure, and responsive user-centric experiences.
Requirements:
- Demonstrated experience managing complex user products driven by deep learning frameworks and embedded edge processing.`,
      studyResources: [
        {
          title: "RICE Prioritization Scoring Framework Guide",
          description: "Definitive guide on establishing Reach, Impact, Confidence, and Effort calculations for feature roadmap items.",
          url: "https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/"
        },
        {
          title: "INSPIRED: How to Create Tech Products Customers Love",
          description: "Product strategy book exploring cross-functional discovery, MVP bounds, and UX analytics.",
          url: "https://www.svpg.com/inspired-how-to-create-products-customers-love/"
        },
        {
          title: "A/B Testing & User Cohort Experimentation Principles",
          description: "Detailed industry practices for configuring sample size, statistical significance, and cohort segmentation.",
          url: "https://hbr.org/2017/09/the-surprising-power-of-online-experiments"
        },
        {
          title: "Technical Product Manager Career Roadmap",
          description: "A specialized PM pathway charting user research, system APIs, agile loops, and product analytics metrics.",
          url: "https://roadmap.sh/product-manager"
        }
      ]
    },
    {
      id: "tmpl-security",
      category: "cyber_security",
      categoryLabel: "Cyber Security",
      role: "Lead Zero-Trust Infrastructure Defender",
      company: "Microsoft",
      department: "Azure Cloud Security Center",
      skills: ["Mutual TLS (mTLS)", "KMS / Cloud HSM Systems", "Threat Surface Modeling", "Cloud IAM Governance", "OAuth Audit Engines"],
      questions: [
        "Design an automated system to audit, identify, and correct non-compliant mTLS configs across 10,000 independent cloud services.",
        "How do you protect encryption keys housed inside Cloud HSM architectures against advanced side-channel cold-boot vector threats?"
      ],
      jdText: `Develop and deploy zero-trust security postures across Azure enterprise clouds.
Review cloud permissions, secure encryption hardware, and construct threat monitoring algorithms.
Requirements:
- Advanced knowledge of cloud security, TLS specs, symmetric encryption schemes, and real-time network anomaly detection.`,
      studyResources: [
        {
          title: "NIST Special Publication 800-207: Zero Trust Architecture",
          description: "The authoritative government standards publication specifying continuous verification and policy decision nodes.",
          url: "https://csrc.nist.gov/publications/detail/sp/800-207/final"
        },
        {
          title: "OWASP Top Ten Web Application Security Threats",
          description: "Industry consensus standard document on critical system threats, injection vectors, and cipher misconfigurations.",
          url: "https://owasp.org/www-project-top-ten/"
        },
        {
          title: "Securing Distributed Systems with mTLS Guidelines",
          description: "CNCF security analysis demonstrating certificate authorities, automatic rotation, and peer identity setups.",
          url: "https://www.cncf.io/blog/2021/08/17/securing-microservices-with-mtls/"
        },
        {
          title: "Cyber Security Engineering Learning Pathway",
          description: "Interactive roadmap outlining core security vectors: networking, crypto standards, system breaches, and IAM governance.",
          url: "https://roadmap.sh/cyber-security"
        }
      ]
    }
  ];

  // Filter templates based on category and search query
  const filteredTemplates = curatedTemplates.filter((t) => {
    const matchesCat = selectedTemplateCat === "all" || t.category === selectedTemplateCat;
    const q = templateSearch.trim().toLowerCase();
    if (!q) return matchesCat;
    return (
      matchesCat &&
      (t.role.toLowerCase().includes(q) ||
        t.company.toLowerCase().includes(q) ||
        t.categoryLabel.toLowerCase().includes(q) ||
        t.skills.some((s) => s.toLowerCase().includes(q)))
    );
  });

  const handleLoadStoryIntoWorksheet = (story: SavedSTARStory) => {
    setStoryTitle(story.title || story.role || "");
    setSituation(story.situation || "");
    setTask(story.task || "");
    setAction(story.action || "");
    setResult(story.result || "");
    setEvaluation(null);
    setActiveSubTab("star_builder");
    showToast(`Loaded "${story.role}" into STAR Worksheet for editing.`, "info");
  };

  // Handle submit STAR Story narrative
  const handleGradeSTAR = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!situation || !task || !action || !result) {
      showToast("Please fill out all four STAR coordinates (Situation, Task, Action, Result) first!", "error");
      return;
    }

    setIsEvaluating(true);
    setEvaluation(null);

    try {
      const res = await apiFetch("/api/evaluate-star", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: storyTitle.trim() || "Senior Software Engineer",
          company: "Target Tech Company",
          situation,
          task,
          action,
          result
        })
      });

      if (res.ok) {
        const data = await res.json();
        setEvaluation(data);
        showToast("STAR narrative evaluated and calibrated successfully!", "success");
      } else {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData?.error?.message || errData?.message || "STAR evaluation service is temporarily unavailable. Please retry.";
        showToast(typeof errMsg === "string" ? errMsg : "STAR evaluation failed.", "error");
      }
    } catch (err: any) {
      console.error(err);
      showToast(err?.message || "Failed to reach STAR evaluation service. Please retry.", "error");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSaveToBank = async () => {
    if (!situation) {
      showToast("Please enter a STAR narrative before saving to your Answer Bank.", "error");
      return;
    }
    const newStory: SavedSTARStory = {
      id: "story-" + Date.now(),
      timestamp: new Date().toLocaleDateString(),
      role: storyTitle.trim() || "STAR Story " + (savedStarStories.length + 1),
      company: evaluation?.overallRating || "Self Drafted Story",
      situation,
      task,
      action,
      result,
      expertStory: evaluation?.expertModelStory || "",
      title: storyTitle.trim() || undefined
    };
    const saved = await onSaveStarStory(newStory);
    if (saved === false) return;
    showToast("STAR Story saved to your SQLite Answer Bank!", "success");
    
    // Clear inputs
    setSituation("");
    setTask("");
    setAction("");
    setResult("");
    setStoryTitle("");
    setEvaluation(null);
  };

  const handlePracticeWithTemplate = (tmpl: RoleTemplate) => {
    if (onUseTemplate) {
      onUseTemplate(tmpl.company, tmpl.role, tmpl.jdText);
    } else {
      showToast(`Selected ${tmpl.role} at ${tmpl.company}. Navigating to simulator.`, "info");
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Status Notice Toast */}
      {statusNotice && (
        <div className={`p-3.5 rounded-xl border bg-[var(--bg-card)] text-xs flex items-center justify-between gap-3 animate-fade-in ${
          statusNotice.type === "success" 
            ? "border-[var(--positive)]/40 text-[var(--positive)]"
            : statusNotice.type === "error"
            ? "border-[var(--negative)]/40 text-[var(--negative)]"
            : "border-[var(--accent)]/40 text-[var(--accent-ink)]"
        }`}>
          <span>{statusNotice.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setStatusNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer p-0.5"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Tab selection header */}
      <div className="bento-card relative overflow-hidden p-5 sm:p-6 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div>
          <span className="text-xs font-mono text-[var(--accent-ink)] block mb-1">
            Structured interview preparation
          </span>
          <h2
            className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Study &amp; Preparation Hub
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Build STAR story sheets, browse role templates, review system design notes, and practice core patterns.
          </p>
        </div>

        <NeuralSegmentedTabs
          layoutId="study-hub-tabs"
          activeId={activeSubTab}
          onChange={setActiveSubTab}
          className="max-w-full shrink-0"
          options={[
            { id: "star_builder", label: "STAR Worksheet" },
            { id: "learn_scratch", label: "Learn From Scratch" },
            { id: "jd_prep", label: "JD Study Roadmap" },
            { id: "templates", label: "Role Templates" },
            { id: "system_design", label: "System Design" },
            { id: "algorithmic", label: "Algorithms" },
            { id: "behavioral_bank", label: "Answer Bank" }
          ]}
        />
      </div>

      {/* SUB-TAB 1A: LEARN FROM SCRATCH WORKSPACE */}
      {activeSubTab === "learn_scratch" && (
        <LearnFromScratchWorkspace
          onUseTemplate={onUseTemplate}
          onNotify={showToast}
        />
      )}

      {/* SUB-TAB 1: STAR STORY WORKSHEET BUILDER */}
      {activeSubTab === "star_builder" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bento-card relative overflow-hidden p-6 space-y-5">
            <div className="neural-pathway-accent-line" />
            <div>
              <span className="text-xs font-mono text-[var(--accent-ink)]">STAR worksheet</span>
              <h3
                className="text-[var(--text-primary)] text-base font-semibold tracking-tight mt-0.5"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Story Optimization Worksheet
              </h3>
            </div>

            <form onSubmit={handleGradeSTAR} className="space-y-4">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Story or context title</label>
                <input
                  type="text"
                  placeholder="Scaling checkout cache clusters under mutation storms"
                  className="w-full surface-input rounded-lg py-2 px-3 text-sm"
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-[var(--accent-ink)] mb-1.5">
                    Situation (Context & tension)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Describe the context, scale bottleneck, or project constraint"
                    className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed"
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-[var(--positive)] mb-1.5">
                    Task (Your directive)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="What was your specific mandate and technical constraint?"
                    className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed"
                    value={task}
                    onChange={(e) => setTask(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-[var(--warning)] mb-1.5">
                    Action (Engineering work)
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Explain technologies, trade-offs, and implementation steps"
                    className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed"
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-[var(--text-primary)] mb-1.5">
                    Result (Quantified outcome)
                  </label>
                  <textarea
                    rows={5}
                    placeholder="Quantify latency, throughput, or reliability gains"
                    className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed"
                    value={result}
                    onChange={(e) => setResult(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isEvaluating}
                className="w-full h-10 btn-primary rounded-lg text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isEvaluating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span className="font-mono text-xs">Auditing STAR narrative</span>
                  </>
                ) : (
                  <span>Grade STAR Story Narrative</span>
                )}
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {evaluation ? (
              <div className="bento-card relative overflow-hidden p-6 space-y-4">
                <div className="neural-pathway-accent-line" />
                <div className="flex justify-between items-center border-b border-[var(--border-hairline)] pb-3">
                  <h4
                    className="text-sm font-semibold text-[var(--text-primary)]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    STAR Scorecard
                  </h4>
                  <span className="text-[var(--positive)] text-xs font-medium font-mono tabular-nums">
                    {evaluation.overallRating}
                  </span>
                </div>

                <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <div>
                    <span className="block text-xs font-mono text-[var(--accent-ink)] mb-1">Situation critique</span>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg">
                      {evaluation.critiqueSituation}
                    </p>
                  </div>

                  <div>
                    <span className="block text-xs font-mono text-[var(--positive)] mb-1">Task critique</span>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg">
                      {evaluation.critiqueTask}
                    </p>
                  </div>

                  <div>
                    <span className="block text-xs font-mono text-[var(--warning)] mb-1">Action critique</span>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg">
                      {evaluation.critiqueAction}
                    </p>
                  </div>

                  <div>
                    <span className="block text-xs font-mono text-[var(--negative)] mb-1">Result critique</span>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-hairline)] p-3 rounded-lg">
                      {evaluation.critiqueResult}
                    </p>
                  </div>

                  <div className="border-t border-[var(--border-hairline)] pt-3">
                    <span className="block text-xs font-mono text-[var(--text-muted)] mb-2">
                      Refactored model story
                    </span>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-strong)] p-3.5 rounded-lg text-xs font-mono text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                      {evaluation.expertModelStory}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveToBank}
                  className="w-full h-9 btn-secondary rounded-lg text-[13px] font-medium cursor-pointer"
                >
                  Save Story to Answer Bank
                </button>
              </div>
            ) : (
              <div className="bento-card p-6 text-center space-y-3 h-full flex flex-col justify-center items-center py-16">
                <div className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] flex items-center justify-center">
                  <FileText className="h-5 w-5 text-[var(--accent-ink)]" strokeWidth={1.5} />
                </div>
                <h4
                  className="text-sm font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Grading console ready
                </h4>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                  Draft your Situation, Task, Action, and Result fields on the left to generate structured feedback and a benchmark rewrite.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 1B: JD TOPIC ROADMAP (PRE-INTERVIEW CURRENT TECH PREP) */}
      {activeSubTab === "jd_prep" && (
        <div className="space-y-6 animate-fade-in">
          <div className="bento-card relative overflow-hidden p-6 space-y-5">
            <div className="neural-pathway-accent-line" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-mono text-[var(--accent-ink)]">
                  2026 Current Tech &amp; Domain Study Engine
                </span>
                <h3
                  className="text-[var(--text-primary)] text-base font-semibold tracking-tight mt-0.5"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Study All Job Description Topics Before Interviewing
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-2xl">
                  Paste any Job Description to break down every required skill into current 2026 standards, study checklists, deep-dive notes, and sample interview probes before launching a mock interview.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {curatedTemplates.slice(0, 3).map((tmpl) => (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => {
                      setJdStudyRole(tmpl.role);
                      setJdStudyText(tmpl.jdText);
                      setStudyPlanError(null);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-app)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  >
                    Load: {tmpl.role.split(" ")[1] || tmpl.categoryLabel}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleGenerateStudyPlan} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                    Target Role Title (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Senior AI Platform Engineer, Staff Backend Engineer, Product Manager"
                    value={jdStudyRole}
                    onChange={(e) => setJdStudyRole(e.target.value)}
                    className="w-full surface-input rounded-lg py-2 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                    Seniority Calibration
                  </label>
                  <select
                    value={jdStudySeniority}
                    onChange={(e) => setJdStudySeniority(e.target.value)}
                    className="w-full surface-input rounded-lg py-2 px-3 text-sm"
                  >
                    <option value="Entry">Entry / Junior</option>
                    <option value="Mid">Mid-Level</option>
                    <option value="Senior">Senior</option>
                    <option value="Staff">Staff / Lead</option>
                    <option value="Principal">Principal / Architect</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Paste Job Description (requirements, stack, responsibilities)
                </label>
                <textarea
                  rows={5}
                  placeholder="Paste the full job description here to generate a complete 2026 study roadmap covering every required stack, pattern, and interview topic..."
                  value={jdStudyText}
                  onChange={(e) => setJdStudyText(e.target.value)}
                  className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed"
                />
              </div>

              {studyPlanError && (
                <div className="p-3 rounded-lg bg-[var(--negative-soft)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
                  {studyPlanError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={isGeneratingStudyPlan}
                  className="h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.6} />
                  <span>
                    {isGeneratingStudyPlan ? "Mapping Current Tech Topics..." : "Generate JD Study Roadmap"}
                  </span>
                </button>
                {onUseTemplate && jdStudyText.trim().length >= 20 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUseTemplate(
                        "Target Company",
                        jdStudyPlan?.roleTitle || jdStudyRole.trim() || "Target Role",
                        jdStudyText.trim()
                      )
                    }
                    className="h-9 px-4 btn-secondary rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Start Interview on This JD</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                )}
              </div>
            </form>
          </div>

          {jdStudyPlan && (
            <div className="space-y-6">
              <div className="bento-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-mono text-[var(--accent-ink)]">
                      {jdStudyPlan.seniorityLevel} Readiness Roadmap
                    </span>
                    <h4
                      className="text-lg font-semibold text-[var(--text-primary)] mt-0.5"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {jdStudyPlan.roleTitle}
                    </h4>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                    Studied {studiedTopicIds.length} / {jdStudyPlan.mustKnowTopics.length} topics
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {jdStudyPlan.summary}
                </p>

                {jdStudyPlan.recommendedStudyOrder.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-2">
                    <span className="text-[11px] font-mono text-[var(--text-muted)] block">
                      Recommended Study Order
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {jdStudyPlan.recommendedStudyOrder.map((step, i) => (
                        <span
                          key={i}
                          className="text-xs px-2.5 py-1 rounded-md bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                        >
                          {i + 1}. {step}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {jdStudyPlan.handsOnDrills.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1.5">
                    <span className="text-[11px] font-mono text-[var(--positive)] block">
                      Practical Pre-Interview Drills
                    </span>
                    <ul className="space-y-1">
                      {jdStudyPlan.handsOnDrills.map((drill, i) => (
                        <li key={i} className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                          <span className="text-[var(--accent-ink)] mt-0.5">•</span>
                          <span>{drill}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {jdStudyPlan.mustKnowTopics.map((item) => {
                  const isStudied = studiedTopicIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`bento-card p-5 space-y-4 transition-colors ${
                        isStudied ? "border-[var(--positive)]/60" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span
                            className={`inline-block text-[10px] font-mono px-2 py-0.5 rounded border ${
                              item.priority === "Core"
                                ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent)]/40"
                                : item.priority === "Important"
                                ? "bg-[var(--bg-raised)] text-[var(--warning)] border-[var(--border-strong)]"
                                : "bg-[var(--bg-app)] text-[var(--text-muted)] border-[var(--border-hairline)]"
                            }`}
                          >
                            {item.priority} Priority
                          </span>
                          <h5
                            className="text-base font-semibold text-[var(--text-primary)]"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {item.topic}
                          </h5>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleTopicStudied(item.id)}
                          className={`h-8 px-3 rounded-lg text-xs font-mono flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                            isStudied
                              ? "bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive)]/40"
                              : "bg-[var(--bg-app)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                          <span>{isStudied ? "Studied" : "Mark Studied"}</span>
                        </button>
                      </div>

                      <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] space-y-1">
                        <span className="text-[11px] font-mono text-[var(--accent-ink)] block">
                          2026 Current Standard
                        </span>
                        <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                          {item.currentTechStandard}
                        </p>
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        <strong className="text-[var(--text-primary)] font-medium">Why interviewers test this: </strong>
                        {item.whyItMatters}
                      </p>

                      {item.keyConcepts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.keyConcepts.map((c, ci) => (
                            <span
                              key={ci}
                              className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--border-hairline)] text-[var(--text-secondary)]"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      )}

                      {item.studyChecklist.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[11px] font-mono text-[var(--text-muted)] block">
                            Study Checklist
                          </span>
                          <ul className="space-y-1">
                            {item.studyChecklist.map((chk, ci) => (
                              <li key={ci} className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                                <span className="text-[var(--positive)] mt-0.5">✓</span>
                                <span>{chk}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] space-y-1">
                        <span className="text-[11px] font-mono text-[var(--text-muted)] block">
                          Structured Study Guide
                        </span>
                        <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                          {item.structuredStudyGuide}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[var(--border-hairline)]">
                        <span className="text-[11px] font-mono text-[var(--accent-ink)] block mb-1">
                          Likely Interview Probe
                        </span>
                        <p className="text-xs text-[var(--text-primary)] italic">
                          "{item.sampleQuestion}"
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: ROLE TEMPLATES PAGE */}
      {activeSubTab === "templates" && (
        <div className="space-y-6 animate-fade-in">
          <div className="bento-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Browse pre-configured role expectations across 9 tracks. Select a template to seed an interview session.
              </p>
              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.6} />
                <input
                  type="text"
                  aria-label="Search role templates"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Search tracks or skills..."
                  className="w-full h-8 pl-8 pr-3 surface-input rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: "All Curated Roles" },
                { id: "frontend", label: "Frontend" },
                { id: "backend", label: "Backend" },
                { id: "ai", label: "AI & ML" },
                { id: "cloud", label: "Cloud Platform" },
                { id: "data_science", label: "Data Science" },
                { id: "devops", label: "DevOps" },
                { id: "system_design", label: "System Design" },
                { id: "product_management", label: "Product Management" },
                { id: "cyber_security", label: "Cyber Security" }
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedTemplateCat(cat.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                    selectedTemplateCat === cat.id
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-medium"
                      : "bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((tmpl) => {
              const isExpanded = expandedTmplId === tmpl.id;
              return (
                <div
                  key={tmpl.id}
                  className={`bento-card neural-card-interactive p-5 flex flex-col justify-between min-h-[400px] ${
                    isExpanded ? "md:col-span-2 lg:col-span-3 border-[var(--accent)]" : ""
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-mono text-[var(--accent-ink)]">
                        {tmpl.categoryLabel}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] font-mono">
                        {tmpl.company}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h4
                        className="text-base font-semibold text-[var(--text-primary)] leading-snug"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {tmpl.role}
                      </h4>
                      <span className="text-xs text-[var(--text-muted)] font-mono block">{tmpl.department}</span>
                    </div>

                    <div className={`grid grid-cols-1 gap-5 ${isExpanded ? "lg:grid-cols-3" : ""}`}>
                      <div className="space-y-3.5">
                        <div className="space-y-1">
                          <span className="text-xs text-[var(--text-muted)] font-mono block">Target JD summary</span>
                          <p
                            className={`text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-app)] p-3 rounded-lg border border-[var(--border-hairline)] ${
                              isExpanded ? "" : "line-clamp-4"
                            }`}
                          >
                            {tmpl.jdText}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs text-[var(--accent-ink)] font-mono block">Sample questions</span>
                          <div className="space-y-1.5">
                            {tmpl.questions.map((q, idx) => (
                              <div key={idx} className="flex gap-2 items-start text-xs text-[var(--text-secondary)] leading-relaxed font-mono">
                                <span className="text-[var(--accent-ink)] shrink-0">Q{idx + 1}:</span>
                                <span>{q}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="lg:col-span-2 border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] pt-4 lg:pt-0 lg:pl-6 space-y-4">
                          <div>
                            <span className="text-xs font-medium text-[var(--text-primary)] font-mono flex items-center gap-1.5">
                              <BookOpen className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                              <span>Reference study materials</span>
                            </span>
                            <p className="text-xs text-[var(--text-secondary)] mt-1">
                              Documentation and technical guides aligned with {tmpl.company} expectations.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {tmpl.studyResources.map((res, rIdx) => (
                              <a
                                key={rIdx}
                                href={res.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-lg transition-colors group"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-ink)] transition-colors">
                                    {res.title}
                                  </span>
                                  <span className="text-xs text-[var(--text-muted)] font-mono border border-[var(--border-hairline)] px-1.5 py-0.5 rounded shrink-0">
                                    Open
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-normal">
                                  {res.description}
                                </p>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between mt-5">
                    <div className="flex flex-wrap gap-1.5 max-w-full">
                      {tmpl.skills.slice(0, isExpanded ? tmpl.skills.length : 2).map((sk) => (
                        <span
                          key={sk}
                          className="text-xs bg-[var(--bg-app)] border border-[var(--border-hairline)] px-2 py-0.5 rounded font-mono text-[var(--text-secondary)]"
                        >
                          {sk}
                        </span>
                      ))}
                      {!isExpanded && tmpl.skills.length > 2 && (
                        <span className="text-xs text-[var(--text-muted)] font-mono self-center">
                          +{tmpl.skills.length - 2}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedTmplId(isExpanded ? null : tmpl.id)}
                        className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono cursor-pointer"
                      >
                        {isExpanded ? "Collapse" : "Study Materials"}
                      </button>

                      <button
                        onClick={() => handlePracticeWithTemplate(tmpl)}
                        className="h-8 px-3.5 btn-primary rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <span>Practice</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SYSTEM DESIGN COMPENDIUM */}
      {activeSubTab === "system_design" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bento-card relative overflow-hidden p-6 space-y-3">
            <div className="neural-pathway-accent-line" />
            <span className="text-xs font-mono text-[var(--accent-ink)] block">
              Distributed caching
            </span>
            <h4
              className="text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Consistent Hashing &amp; Dynamic Ring Topology
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              When scaling Redis clusters under high concurrency, standard hash mod allocation causes widespread cache misses when nodes are added. Consistent hashing maps nodes and keys onto a ring so only K/N keys move on rebalance.
            </p>
            <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg font-mono text-xs text-[var(--text-secondary)] space-y-1">
              <strong className="text-[var(--accent-ink)] block mb-1 font-medium">Review checkpoints</strong>
              <p>• Virtual nodes (vnodes) to prevent hot shards.</p>
              <p>• Exponential backoff during cluster failover.</p>
              <p>• Cache stampede mitigation via singleflight locking.</p>
            </div>
          </div>

          <div className="bento-card relative overflow-hidden p-6 space-y-3">
            <div className="neural-pathway-accent-line" />
            <span className="text-xs font-mono text-[var(--positive)] block">
              API operations
            </span>
            <h4
              className="text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Token Bucket Rate Limiting Architecture
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Token bucket enforces burst-tolerant server limits at API gateways. Tokens refill at a steady rate; incoming requests consume one token and reject with HTTP 429 once empty.
            </p>
            <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg font-mono text-xs text-[var(--text-secondary)] space-y-1">
              <strong className="text-[var(--positive)] block mb-1 font-medium">Review checkpoints</strong>
              <p>• Atomic Lua scripts or Redis sorted sets for sliding windows.</p>
              <p>• Edge mTLS limits before upstream routing.</p>
              <p>• Idempotency keys for safe client retries.</p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: ALGORITHMIC CORE */}
      {activeSubTab === "algorithmic" && (
        <div className="bento-card relative overflow-hidden p-6 space-y-5">
          <div className="neural-pathway-accent-line" />
          <div className="space-y-1">
            <span className="text-xs font-mono text-[var(--accent-ink)]">Interviewer patterns</span>
            <h3
              className="text-[var(--text-primary)] text-base font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Algorithmic Problem-Solving Reference
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-4">
            <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5">
              <Layers className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Sliding Window Pattern</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Used for arrays or substrings where you track a contiguous range, such as maximum subarray of size K.
              </p>
              <div className="text-xs font-mono text-[var(--text-muted)] pt-1">O(N) time · O(1) space</div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5">
              <Terminal className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Two Pointers Method</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Sort input first, then step index pointers from opposite ends toward the middle.
              </p>
              <div className="text-xs font-mono text-[var(--text-muted)] pt-1">O(N log N) time · O(1) space</div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5">
              <GitBranch className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Breadth-First Search</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Use a FIFO queue to traverse graph nodes level by level for shortest unweighted paths.
              </p>
              <div className="text-xs font-mono text-[var(--text-muted)] pt-1">O(V + E) time · O(V) space</div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: MY SAVED STORIES ANSWER BANK */}
      {activeSubTab === "behavioral_bank" && (
        <div className="space-y-4">
          {savedStarStories.length > 0 ? (
            savedStarStories.map((story) => (
              <div
                key={story.id}
                className="bento-card p-5 space-y-4"
              >
                <div className="flex justify-between items-start gap-4 border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <h4 className="text-sm font-medium text-[var(--text-primary)]">{story.role}</h4>
                    <span className="text-xs text-[var(--text-muted)] font-mono block mt-1">
                      Created: {formatDisplayDate(story.timestamp)} · Rating: {story.company}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadStoryIntoWorksheet(story)}
                      className="text-xs font-medium text-[var(--accent-ink)] hover:underline font-mono cursor-pointer"
                    >
                      Load into Worksheet
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStarStory(story.id)}
                      className="text-xs font-medium text-[var(--negative)] hover:underline font-mono cursor-pointer"
                    >
                      Delete Story
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs text-[var(--text-secondary)] leading-relaxed">
                  <div>
                    <strong className="text-[var(--accent-ink)] block font-mono font-medium mb-1">Situation</strong>
                    <p className="bg-[var(--bg-app)] p-3 rounded-lg border border-[var(--border-hairline)]">
                      {story.situation}
                    </p>
                  </div>
                  <div>
                    <strong className="text-[var(--positive)] block font-mono font-medium mb-1">Task</strong>
                    <p className="bg-[var(--bg-app)] p-3 rounded-lg border border-[var(--border-hairline)]">
                      {story.task}
                    </p>
                  </div>
                  <div>
                    <strong className="text-[var(--warning)] block font-mono font-medium mb-1">Action</strong>
                    <p className="bg-[var(--bg-app)] p-3 rounded-lg border border-[var(--border-hairline)]">
                      {story.action}
                    </p>
                  </div>
                  <div>
                    <strong className="text-[var(--text-primary)] block font-mono font-medium mb-1">Result</strong>
                    <p className="bg-[var(--bg-app)] p-3 rounded-lg border border-[var(--border-hairline)]">
                      {story.result}
                    </p>
                  </div>
                </div>

                {story.expertStory && (
                  <div className="pt-3 border-t border-[var(--border-hairline)]">
                    <strong className="text-xs text-[var(--text-muted)] font-mono font-medium block mb-1.5">
                      Refactored model answer
                    </strong>
                    <p className="bg-[var(--bg-app)] border border-[var(--border-strong)] p-3.5 rounded-lg font-mono text-xs text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                      {story.expertStory}
                    </p>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="p-8 text-center bento-card space-y-3 py-16">
              <div className="w-10 h-10 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] mx-auto flex items-center justify-center">
                <Archive className="h-5 w-5 text-[var(--accent-ink)]" strokeWidth={1.5} />
              </div>
              <h4
                className="text-sm font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Answer bank empty
              </h4>
              <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                Save formatted STAR stories from the STAR Worksheet tab to build your behavioral library.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
