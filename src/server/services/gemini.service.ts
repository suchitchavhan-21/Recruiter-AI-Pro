import { GoogleGenAI } from "@google/genai";
import { ENV } from "../config/env";
import { callPythonRAGGenerateInterview } from "./pythonService";

let aiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = ENV.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is not configured. Please set GEMINI_API_KEY in environment or AI Studio Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return aiClient;
}

export class AIServiceUnavailableError extends Error {
  statusCode = 503;
  code = "AI_SERVICE_UNAVAILABLE";
  constructor(message: string) {
    super(message);
    this.name = "AIServiceUnavailableError";
  }
}

// Candidate models to rotate through on 503/429/404/high-demand spikes.
// Using verified active Gemini API model identifiers only.
const CANDIDATE_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite"
];

// Execute Gemini call with automatic fallback across supported model tiers
async function executeWithModelFallback<T>(
  actionName: string,
  caller: (client: GoogleGenAI, modelName: string) => Promise<T>
): Promise<T> {
  const client = getGeminiClient();
  let lastError: any = null;

  for (let i = 0; i < CANDIDATE_MODELS.length; i++) {
    const model = CANDIDATE_MODELS[i];
    try {
      return await caller(client, model);
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code || (err?.message?.includes("503") ? 503 : err?.message?.includes("404") ? 404 : 0);
      const isTransient =
        status === 503 ||
        status === 429 ||
        status === 404 ||
        err?.message?.includes("high demand") ||
        err?.message?.includes("UNAVAILABLE") ||
        err?.message?.includes("NOT_FOUND");

      if (isTransient && i < CANDIDATE_MODELS.length - 1) {
        console.warn(`[GEMINI RETRY] ${actionName} on model '${model}' encountered issue (${status || err?.message}). Switching to fallback model '${CANDIDATE_MODELS[i + 1]}'...`);
        await new Promise(res => setTimeout(res, 350 * (i + 1)));
        continue;
      }
      break;
    }
  }

  throw lastError;
}

// Safely parse JSON or repair common LLM markdown wrapper artifacts
function extractAndParseJSON<T>(rawText: string, fallback: T): T {
  if (!rawText || !rawText.trim()) return fallback;

  try {
    // 1. Direct parse attempt
    return JSON.parse(rawText.trim());
  } catch {
    // 2. Strip ```json ... ``` blocks
    const match = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1].trim());
      } catch (e) {
        console.warn("[GEMINI JSON REPAIR] Extracted block failed JSON.parse:", e);
      }
    }

    // 3. Find outermost JSON braces { ... }
    const firstBrace = rawText.indexOf("{");
    const lastBrace = rawText.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(rawText.substring(firstBrace, lastBrace + 1));
      } catch (e) {
        console.warn("[GEMINI JSON BRACE REPAIR] Substring failed JSON.parse:", e);
      }
    }

    console.warn("[GEMINI JSON ERROR] Could not repair or parse JSON output from model, using fallback structure.");
    return fallback;
  }
}

// ----------------------------------------------------
// 1. JOB DESCRIPTION ANALYSIS & QUESTION GENERATOR
// ----------------------------------------------------

export interface JDAnalysisResult {
  difficulty: "Entry" | "Mid" | "Senior" | "Expert";
  skills: string[];
  companyTrends: string;
  questions: Array<{
    id: number;
    text: string;
    type: "technical" | "behavioral";
    expectedFocus: string;
  }>;
}

export async function analyzeJobDescription(params: {
  jd: string;
  role?: string;
  companyName?: string;
  style?: "technical" | "behavioral" | "hybrid";
  difficulty?: "Entry" | "Mid" | "Senior" | "Expert";
  persona?: string;
  interviewerCount?: number;
}): Promise<JDAnalysisResult> {
  // 1. Attempt RAG-grounded retrieval via Python AI Microservice
  try {
    const ragResult = await callPythonRAGGenerateInterview({
      jd: params.jd,
      role: params.role,
      companyName: params.companyName,
      persona: params.persona,
      interviewerCount: params.interviewerCount
    });

    if (ragResult && ragResult.questions && Array.isArray(ragResult.questions) && ragResult.questions.length >= 3) {
      console.log(`[RAG ENGINE] Successfully generated ${ragResult.questions.length} RAG-grounded questions with FAISS retrieval.`);
      return {
        difficulty: ragResult.difficulty || "Senior",
        skills: ragResult.skills || ["System Design", "Problem Solving"],
        companyTrends: ragResult.companyTrends || "Modern engineering focus on reliability.",
        questions: ragResult.questions.map((q: any, idx: number) => ({
          id: q.id || idx + 1,
          text: q.text,
          type: q.type || "technical",
          expectedFocus: q.expectedFocus || "Technical depth and concrete metrics"
        }))
      };
    }
  } catch (ragErr) {
    console.warn("[RAG CALL NOTE] Falling back to standard Gemini service pipeline:", ragErr);
  }

  const companyContext = params.companyName ? `at '${params.companyName}'` : "at a top technology firm";
  const roleContext = params.role ? `for the '${params.role}' role ` : "";
  const styleDirective =
    params.style === "technical"
      ? "Interview Focus: Emphasize deep technical, system design, and architecture questions."
      : params.style === "behavioral"
      ? "Interview Focus: Emphasize STAR behavioral, ownership, leadership, and cross-team conflict resolution questions."
      : "Interview Focus: Balance technical architecture depth with STAR behavioral ownership questions.";
  const difficultyDirective = params.difficulty
    ? `Calibrated Difficulty Target: ${params.difficulty}.`
    : "";
  const count = params.interviewerCount || 1;
  const personaKey = params.persona || "mentor";
  const personaDirective =
    personaKey === "architect"
      ? "Lead Interviewer Stance (Strict Principal Architect): Prioritize deep architectural trade-offs, distributed consistency, tail latency, concurrency locks, and failure modes over generic summaries."
      : personaKey === "product_leader"
      ? "Lead Interviewer Stance (Product / VP Engineering Leader): Prioritize product impact, prioritization frameworks, ambiguous cross-team trade-offs, ROI vs tech debt, and stakeholder ownership."
      : "Lead Interviewer Stance (Supportive Growth Mentor): Keep questions structured, encouraging, and focused on clear problem-solving fundamentals and concrete STAR examples.";

  let panelContext = "";
  if (count === 2) {
    panelContext = `
Panel Members:
- Sarah Jenkins (HR Director): Focus on behavioral, teamwork, and culture alignment.
- David Chen (Lead Architect): Focus on deep technical architecture, system design, and algorithms.
Questions 1, 3, 5 are asked by Sarah (behavioral); Questions 2, 4 are asked by David (technical).`;
  } else if (count === 3) {
    panelContext = `
Panel Members:
- Sarah Jenkins (HR Director): Behavioral and culture.
- David Chen (Lead Architect): Technical architecture, code quality, distributed systems.
- Marcus Brody (VP of Engineering): Leadership, product strategy, prioritization, and scale.
Question 1: Sarah, Question 2: David, Question 3: Marcus, Question 4: Sarah, Question 5: David.`;
  }

  const prompt = `
You are an Executive Technical Recruiter & Hiring Committee Lead analyzing this Job Description ${roleContext}${companyContext}.
${personaDirective}
${styleDirective}
${difficultyDirective}
${panelContext}

Instructions:
1. Identify the role difficulty level (Entry, Mid, Senior, Expert).
2. Extract the 5-10 most critical hard and soft skills.
3. Summarize current industry hiring trends and evaluation benchmarks ${companyContext}.
4. Generate exactly 5 challenging, highly realistic interview questions tailored to the specified panel and role.

CRITICAL: Return ONLY a valid JSON object matching this exact schema:
{
  "difficulty": "Entry" | "Mid" | "Senior" | "Expert",
  "skills": ["string"],
  "companyTrends": "string",
  "questions": [
    {
      "id": 1,
      "text": "string",
      "type": "technical" | "behavioral",
      "expectedFocus": "string"
    }
  ]
}

Job Description:
"""
${params.jd.substring(0, 15000)}
"""
`;

  try {
    const response = await executeWithModelFallback("analyzeJobDescription", async (client, model) => {
      return client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3
        }
      });
    });

    const parsed = extractAndParseJSON<JDAnalysisResult | null>(response.text || "", null);
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new AIServiceUnavailableError("AI job description analysis returned an invalid response. Please retry.");
    }

    return parsed;
  } catch (err: any) {
    if (err instanceof AIServiceUnavailableError) throw err;
    console.warn("[GEMINI WARN] analyzeJobDescription failed:", err?.message || err);
    throw new AIServiceUnavailableError("Job description analysis is temporarily unavailable. Please ensure GEMINI_API_KEY is configured and try again.");
  }
}

// ----------------------------------------------------
// 2. INTERVIEW EVALUATION & SCORING RUBRIC
// ----------------------------------------------------

export interface InterviewEvaluationResult {
  overallRating: "Strong Hire" | "Lean Hire" | "No Hire";
  score: number;
  overallFeedback: string;
  strengths: string[];
  improvements: string[];
  mistakesMade?: string[];
  idealAnswers?: string[];
  hiringRecommendation?: string;
  practicePlan?: string[];
  questionBreakdown: Array<{
    questionText: string;
    critique: string;
    modelAnswer: string;
    score: number;
    feedback?: string;
  }>;
  panelFeedback?: {
    hr?: { score: number; feedback: string; strengths: string[]; weaknesses: string[] };
    technical?: { score: number; feedback: string; strengths: string[]; weaknesses: string[] };
    hiringManager?: { score: number; feedback: string; strengths: string[]; weaknesses: string[] };
  };
}

export async function evaluateInterviewSession(params: {
  role: string;
  company: string;
  difficulty: string;
  interviewerCount?: number;
  qaPairs: Array<{ questionId: number; questionText: string; type: string; answerText: string }>;
}): Promise<InterviewEvaluationResult> {
  const count = params.interviewerCount || 1;

  // Detect empty / skipped answers — used only to flag omissions, not to calculate scores.
  // Scoring is delegated entirely to Gemini; word count is NOT a quality proxy.
  const detectSkippedAnswer = (text?: string): boolean => {
    if (!text) return true;
    const clean = text.trim();
    return (
      clean.length === 0 ||
      clean.toLowerCase() === "skip" ||
      clean.toLowerCase() === "skipped" ||
      clean.toLowerCase() === "no answer" ||
      clean.toLowerCase() === "n/a" ||
      clean.toLowerCase().includes("(candidate gave no response)") ||
      clean.toLowerCase().includes("[skipped")
    );
  };

  const answerMetrics = params.qaPairs.map(qa => ({
    isEmpty: detectSkippedAnswer(qa.answerText)
  }));
  const answeredCount = answerMetrics.filter(m => !m.isEmpty).length;
  const totalQuestions = params.qaPairs.length || 1;

  const prompt = `
You are the Hiring Committee Chairperson evaluating a candidate's complete interview for the role of ${params.role} at ${params.company} (${params.difficulty} level).

Interview Transcript:
${params.qaPairs.map((qa, i) => `[Question ${i + 1}] (${qa.type}): ${qa.questionText}\n[Candidate Answer]: ${qa.answerText || "(Candidate gave no response)"}\n`).join("\n")}

Evaluation Guidelines:
1. Score each answer objectively from 0 to 100 based on technical depth, STAR structure, concrete metrics, and clarity. If an answer was skipped or empty, give it 0-10.
2. The overall score MUST be the arithmetic average of all individual question scores.
3. Hiring recommendation criteria:
   - "Strong Hire": overall score >= 85
   - "Lean Hire": overall score >= 70 and < 85
   - "No Hire": overall score < 70
4. Provide targeted strengths and actionable improvements.
${count > 1 ? "5. Provide individual panel member scores (0-100) and consensus reviews for HR, Technical, and Hiring Manager." : ""}

Return ONLY valid JSON matching this schema:
{
  "overallRating": "Strong Hire" | "Lean Hire" | "No Hire",
  "score": number,
  "overallFeedback": "string",
  "strengths": ["string"],
  "improvements": ["string"],
  "mistakesMade": ["string"],
  "idealAnswers": ["string"],
  "hiringRecommendation": "string",
  "practicePlan": ["string"],
  "questionBreakdown": [
    {
      "questionText": "string",
      "critique": "string",
      "modelAnswer": "string",
      "score": number,
      "feedback": "string"
    }
  ],
  "panelFeedback": {
    "hr": { "score": number, "feedback": "string", "strengths": ["string"], "weaknesses": ["string"] },
    "technical": { "score": number, "feedback": "string", "strengths": ["string"], "weaknesses": ["string"] },
    "hiringManager": { "score": number, "feedback": "string", "strengths": ["string"], "weaknesses": ["string"] }
  }
}
`;

  try {
    const response = await executeWithModelFallback("evaluateInterviewSession", async (client, model) => {
      return client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2
        }
      });
    });

    const parsed = extractAndParseJSON<InterviewEvaluationResult | null>(response.text || "", null);
    if (!parsed || !Array.isArray(parsed.questionBreakdown) || parsed.questionBreakdown.length === 0) {
      throw new AIServiceUnavailableError("Interview evaluation returned an incomplete AI response. Please retry submitting.");
    }

    // Validate and sanitize questionBreakdown — trust Gemini's scores, cap skipped answers at 10
    const questionBreakdown = parsed.questionBreakdown.map((q, i) => {
      const metric = answerMetrics[i] || { isEmpty: false };
      let qScore = Number(q.score);
      if (isNaN(qScore)) qScore = metric.isEmpty ? 0 : 50;
      if (metric.isEmpty) qScore = Math.min(qScore, 10);
      return {
        ...q,
        questionText: q.questionText || params.qaPairs[i]?.questionText || `Question ${i + 1}`,
        score: Math.max(0, Math.min(100, Math.round(qScore)))
      };
    });

    // Overall score = arithmetic average of Gemini's question scores (or Gemini's own overall score if breakdown is complete)
    const sumQScores = questionBreakdown.reduce((sum, q) => sum + q.score, 0);
    const avgQScore = Math.round(sumQScores / Math.max(1, questionBreakdown.length));
    const geminiOverall = typeof parsed?.score === "number" && Number.isFinite(parsed.score) ? Math.round(parsed.score) : null;
    const finalScore = Math.max(0, Math.min(100, geminiOverall ?? avgQScore));
    const finalRating: "Strong Hire" | "Lean Hire" | "No Hire" =
      finalScore >= 85 ? "Strong Hire" : finalScore >= 70 ? "Lean Hire" : "No Hire";

    // Panel feedback — use Gemini's values directly; compute averages only as a last resort
    const technicalQuestions = questionBreakdown.filter((_, idx) => params.qaPairs[idx]?.type === "technical");
    const behavioralQuestions = questionBreakdown.filter((_, idx) => params.qaPairs[idx]?.type === "behavioral");
    const techAvg = technicalQuestions.length > 0
      ? Math.round(technicalQuestions.reduce((a, b) => a + b.score, 0) / technicalQuestions.length)
      : finalScore;
    const behavAvg = behavioralQuestions.length > 0
      ? Math.round(behavioralQuestions.reduce((a, b) => a + b.score, 0) / behavioralQuestions.length)
      : finalScore;

    const panelFeedback = {
      hr: {
        score: Math.max(0, Math.min(100, parsed?.panelFeedback?.hr?.score ?? behavAvg)),
        feedback: parsed?.panelFeedback?.hr?.feedback || (answeredCount > 0 ? "Demonstrated clear communication and team alignment." : "No behavioral answers recorded."),
        strengths: parsed?.panelFeedback?.hr?.strengths || (answeredCount > 0 ? ["Clear communication", "Structured narrative"] : []),
        weaknesses: parsed?.panelFeedback?.hr?.weaknesses || (answeredCount > 0 ? ["Elaborate on cross-team conflict resolution"] : ["No answers provided"])
      },
      technical: {
        score: Math.max(0, Math.min(100, parsed?.panelFeedback?.technical?.score ?? techAvg)),
        feedback: parsed?.panelFeedback?.technical?.feedback || (answeredCount > 0 ? "Demonstrated domain knowledge with architecture awareness." : "No technical responses provided."),
        strengths: parsed?.panelFeedback?.technical?.strengths || (answeredCount > 0 ? ["Domain terminology", "System design concepts"] : []),
        weaknesses: parsed?.panelFeedback?.technical?.weaknesses || (answeredCount > 0 ? ["Quantify scalability bottlenecks deeper"] : ["No answers provided"])
      },
      hiringManager: {
        score: Math.max(0, Math.min(100, parsed?.panelFeedback?.hiringManager?.score ?? finalScore)),
        feedback: parsed?.panelFeedback?.hiringManager?.feedback || (answeredCount > 0 ? `Overall consensus supports candidate trajectory for ${params.role}.` : "Incomplete interview session."),
        strengths: parsed?.panelFeedback?.hiringManager?.strengths || (answeredCount > 0 ? ["Ownership mindset", "Problem solving"] : []),
        weaknesses: parsed?.panelFeedback?.hiringManager?.weaknesses || (answeredCount > 0 ? ["Provide concrete impact metrics"] : ["Session was not completed"])
      }
    };

    return {
      overallRating: finalRating,
      score: finalScore,
      overallFeedback: parsed?.overallFeedback || (answeredCount === 0
        ? "No responses were provided during this interview simulation. All questions were skipped or left blank."
        : `Candidate completed ${answeredCount} of ${totalQuestions} questions with an overall assessment score of ${finalScore}%.`),
      strengths: parsed?.strengths?.length ? parsed.strengths : (answeredCount > 0 ? ["Clear articulation of key concepts", "Structured response approach"] : []),
      improvements: parsed?.improvements?.length ? parsed.improvements : ["Elaborate on edge case trade-offs", "Add concrete metrics and business impact to your answers"],
      mistakesMade: parsed?.mistakesMade || (answeredCount === 0 ? ["Questions skipped without response"] : []),
      idealAnswers: parsed?.idealAnswers || [],
      hiringRecommendation: parsed?.hiringRecommendation || (finalScore >= 85 ? `Strongly recommend hire for ${params.role}.` : finalScore >= 70 ? `Recommend lean hire with follow-up on system design.` : `Recommend further preparation before re-interviewing.`),
      practicePlan: parsed?.practicePlan || ["Practice STAR structured storytelling", "Refine behavioral elevator pitch"],
      questionBreakdown,
      panelFeedback
    };
  } catch (err: any) {
    if (err instanceof AIServiceUnavailableError) throw err;
    console.warn("[GEMINI WARN] evaluateInterviewSession failed:", err?.message || err);
    throw new AIServiceUnavailableError("Interview evaluation service is temporarily unavailable. Your answers have not been lost — please try submitting again.");
  }
}

// ----------------------------------------------------
// 3. DRAFT ANSWER GENERATOR
// ----------------------------------------------------

export async function generateDraftAnswer(params: {
  questionText: string;
  questionType?: string;
  role?: string;
  company?: string;
}): Promise<string> {
  const targetRole = params.role || "Senior Software Engineer";
  const targetCompany = params.company || "a Tier-1 technology firm";

  const prompt = `
You are a Principal Engineering Director and Master Interview Coach.
Generate a concise, elite model answer using the STAR method (or clear technical system architecture structure) for the following question for a ${targetRole} position at ${targetCompany}:

Question: "${params.questionText}"
Type: ${params.questionType || "technical"}

Provide a high-impact, direct 3-paragraph answer with clear context, specific architecture/technical decisions, and quantified business metrics.
`;

  try {
    const response = await executeWithModelFallback("generateDraftAnswer", async (client, model) => {
      return client.models.generateContent({
        model,
        contents: prompt,
        config: { temperature: 0.3 }
      });
    });

    if (!response.text || !response.text.trim()) {
      throw new AIServiceUnavailableError("AI draft answer generation returned an empty response. Please retry.");
    }
    return response.text;
  } catch (err: any) {
    if (err instanceof AIServiceUnavailableError) throw err;
    console.warn("[GEMINI WARN] generateDraftAnswer failed:", err?.message || err);
    throw new AIServiceUnavailableError("The AI coaching service is temporarily unavailable. Please retry in a moment.");
  }
}

// ----------------------------------------------------
// 4. STAR STORY EVALUATOR & REFACTORER
// ----------------------------------------------------

export interface STAREvaluationResult {
  overallRating: string;
  critiqueSituation: string;
  critiqueTask: string;
  critiqueAction: string;
  critiqueResult: string;
  expertModelStory: string;
}

export async function evaluateSTARStory(params: {
  role?: string;
  company?: string;
  situation: string;
  task: string;
  action: string;
  result: string;
}): Promise<STAREvaluationResult> {
  const prompt = `
You are a Principal Executive Coach evaluating a candidate's STAR story for a ${params.role || "Senior"} role at ${params.company || "a Tier-1 tech company"}.

Candidate Coordinates:
- Situation: ${params.situation}
- Task: ${params.task}
- Action: ${params.action}
- Result: ${params.result}

Evaluate each coordinate for impact, specificity, and quantified results. Then rewrite the entire narrative into an expert, executive-level STAR story.

Return ONLY valid JSON matching this schema:
{
  "overallRating": "string (e.g. 94/100 - Strong Hire)",
  "critiqueSituation": "string",
  "critiqueTask": "string",
  "critiqueAction": "string",
  "critiqueResult": "string",
  "expertModelStory": "string (formatted with **Situation**, **Task**, **Action**, **Result** bullet points)"
}
`;

  try {
    const response = await executeWithModelFallback("evaluateSTARStory", async (client, model) => {
      return client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3
        }
      });
    });

    const parsed = extractAndParseJSON<STAREvaluationResult | null>(response.text || "", null);
    if (!parsed || !parsed.overallRating || !parsed.expertModelStory) {
      throw new AIServiceUnavailableError("AI STAR evaluation returned an invalid response. Please retry.");
    }
    return parsed;
  } catch (err: any) {
    if (err instanceof AIServiceUnavailableError) throw err;
    console.warn("[GEMINI WARN] evaluateSTARStory failed:", err?.message || err);
    throw new AIServiceUnavailableError("The STAR evaluation service is temporarily unavailable. Please try again.");
  }
}

// ----------------------------------------------------
// 5. RESUME ATS SCANNER & OPTIMIZER
// ----------------------------------------------------

export interface ResumeScanResult {
  atsScore: number;
  atsMatch: number;
  targetRole: string;
  summary: string;
  sections: {
    skills: { score: number; found: string[]; missing: string[] };
    experience: { score: number; feedback: string };
    education: { score: number; feedback: string };
    projects: { score: number; feedback: string };
    formatting: { score: number; feedback: string };
  };
  suggestions: Array<{
    id: string;
    title: string;
    short: string;
    before: string;
    after: string;
    points: number;
  }>;
}

export async function scanResumeContent(params: {
  resumeText: string;
  targetRole?: string;
}): Promise<ResumeScanResult> {
  const role = params.targetRole || "Senior Full-Stack Software Engineer";

  const prompt = `
You are an Enterprise ATS Resume Auditor and Lead Technical Recruiter evaluating this resume for the target role: "${role}".

Audit the candidate's resume across all 17 critical recruitment dimensions:
1. ATS Keyword density & hard skills
2. Experience quantification (metrics, dollar impact, latency reduction)
3. Action verb strength (Architected, Spearheaded, Optimized)
4. Formatting, contact info, and education clarity
5. Project architectural depth

Provide an ATS Score (0-100), section scores, and 4-6 high-impact actionable bullet revisions with before/after comparisons and point gains.

Return ONLY valid JSON matching this schema:
{
  "atsScore": number,
  "atsMatch": number,
  "targetRole": "string",
  "summary": "string",
  "sections": {
    "skills": { "score": number, "found": ["string"], "missing": ["string"] },
    "experience": { "score": number, "feedback": "string" },
    "education": { "score": number, "feedback": "string" },
    "projects": { "score": number, "feedback": "string" },
    "formatting": { "score": number, "feedback": "string" }
  },
  "suggestions": [
    {
      "id": "string",
      "title": "string",
      "short": "string",
      "before": "string",
      "after": "string",
      "points": number
    }
  ]
}

Resume Text:
"""
${params.resumeText.substring(0, 25000)}
"""
`;

  try {
    const response = await executeWithModelFallback("scanResumeContent", async (client, model) => {
      return client.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3
        }
      });
    });

    const parsed = extractAndParseJSON<ResumeScanResult | null>(response.text || "", null);
    if (!parsed || typeof parsed.atsScore !== "number") {
      throw new AIServiceUnavailableError("Resume scanning returned an invalid AI response. Please retry.");
    }

    parsed.atsScore = Math.max(0, Math.min(100, Math.round(parsed.atsScore)));
    parsed.atsMatch = Math.max(0, Math.min(100, Math.round(parsed.atsMatch ?? parsed.atsScore)));
    return parsed;
  } catch (err: any) {
    if (err instanceof AIServiceUnavailableError) throw err;
    console.warn("[GEMINI WARN] scanResumeContent failed:", err?.message || err);
    throw new AIServiceUnavailableError("The AI resume scanner is temporarily unavailable. Please try again in a moment.");
  }
}
