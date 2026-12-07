import { getDatabase } from "../db/sqlite";
import { generateUUID } from "../db/repository";

export interface LocalRAGChunk {
  chunk_id: string;
  document_id: string;
  document_title: string;
  chunk_index: number;
  text: string;
  score: number;
  metadata: Record<string, any>;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "you", "are",
  "was", "were", "will", "have", "has", "had", "not", "but", "can", "all", "any",
  "use", "using", "used", "when", "what", "which", "how", "why", "who", "over"
]);

function tokenize(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .split(/[^a-z0-9_+#.-]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function chunkMarkdownText(content: string, chunkSize = 500, overlap = 100): string[] {
  const normalized = content.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const lines = normalized.split("\n");
  const chunks: string[] = [];
  let currentHeading = "";
  let buffer = "";

  const flush = () => {
    const clean = buffer.trim();
    if (!clean) return;
    chunks.push(currentHeading && !clean.startsWith("#") ? `${currentHeading}\n${clean}` : clean);
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,4}\s+/.test(trimmed)) {
      if (buffer.trim().length > 80) {
        flush();
        buffer = "";
      }
      currentHeading = trimmed;
    }

    if ((buffer.length + line.length + 1) > chunkSize && buffer.trim().length > 0) {
      flush();
      const tail = buffer.slice(Math.max(0, buffer.length - overlap));
      buffer = `${tail}\n${line}`;
    } else {
      buffer = buffer ? `${buffer}\n${line}` : line;
    }
  }
  flush();
  return chunks.length > 0 ? chunks : [normalized.slice(0, chunkSize)];
}

export function getLocalRAGStats(ownerId?: string) {
  const db = getDatabase();
  const docRow = ownerId
    ? (db
        .prepare(
          `SELECT COUNT(*) AS count FROM rag_documents
           WHERE owner_id = ? OR json_extract(metadata_json, '$.scope') = 'global'`
        )
        .get(ownerId) as { count: number })
    : (db.prepare("SELECT COUNT(*) AS count FROM rag_documents").get() as { count: number });
  const chunkRow = ownerId
    ? (db
        .prepare(
          `SELECT COUNT(*) AS count FROM rag_chunks c
           JOIN rag_documents d ON d.id = c.document_id
           WHERE c.owner_id = ? OR json_extract(d.metadata_json, '$.scope') = 'global'`
        )
        .get(ownerId) as { count: number })
    : (db.prepare("SELECT COUNT(*) AS count FROM rag_chunks").get() as { count: number });

  return {
    document_count: docRow?.count || 0,
    total_chunks: chunkRow?.count || 0,
    embedding_model: "sqlite-lexical-fallback",
    vector_store_ready: true
  };
}

export function ingestLocalRAGDocument(params: {
  ownerId: string;
  title: string;
  content: string;
  metadata?: Record<string, any>;
  scope?: "private" | "global";
}) {
  const db = getDatabase();
  const docId = generateUUID();
  const now = new Date().toISOString();
  const chunks = chunkMarkdownText(params.content);
  const metadata = {
    ...(params.metadata || {}),
    scope: params.scope === "global" ? "global" : "private",
    owner_id: params.ownerId
  };

  db.prepare(
    `INSERT INTO rag_documents (id, owner_id, title, character_count, chunk_count, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(docId, params.ownerId, params.title, params.content.length, chunks.length, JSON.stringify(metadata), now);

  const insertChunk = db.prepare(
    `INSERT INTO rag_chunks (id, document_id, owner_id, chunk_index, text_content, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  chunks.forEach((chunkText, idx) => {
    insertChunk.run(generateUUID(), docId, params.ownerId, idx, chunkText, JSON.stringify(metadata), now);
  });

  return {
    success: true,
    document_id: docId,
    title: params.title,
    chunks_created: chunks.length,
    message: `Indexed ${chunks.length} chunk(s) into local SQLite knowledge store.`,
    storage_backend: "sqlite-fallback"
  };
}

export function listLocalRAGDocuments(ownerId?: string) {
  if (!ownerId) return { success: true, documents: [] };
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT id, title, character_count, chunk_count, metadata_json, created_at
       FROM rag_documents
       WHERE owner_id = ? OR json_extract(metadata_json, '$.scope') = 'global'
       ORDER BY created_at DESC`
    )
    .all(ownerId) as Array<Record<string, any>>;

  return {
    success: true,
    documents: rows.map((r) => ({
      document_id: r.id,
      title: r.title,
      character_count: r.character_count,
      chunk_count: r.chunk_count,
      created_at: r.created_at,
      metadata: (() => {
        try {
          return JSON.parse(r.metadata_json || "{}");
        } catch {
          return {};
        }
      })()
    }))
  };
}

export function searchLocalRAG(query: string, topK = 4, ownerId?: string) {
  const startedAt = Date.now();
  if (!ownerId) {
    return { success: true, query, results: [], latency_ms: 0 };
  }

  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT c.id AS chunk_id, c.document_id, d.title AS document_title, c.chunk_index, c.text_content, c.metadata_json
       FROM rag_chunks c
       JOIN rag_documents d ON d.id = c.document_id
       WHERE c.owner_id = ? OR json_extract(d.metadata_json, '$.scope') = 'global'`
    )
    .all(ownerId) as Array<Record<string, any>>;

  const queryTokens = Array.from(new Set(tokenize(query)));
  const scored: LocalRAGChunk[] = rows
    .map((r) => {
      const chunkTokens = tokenize(`${r.document_title} ${r.text_content}`);
      if (queryTokens.length === 0 || chunkTokens.length === 0) {
        return null;
      }
      const chunkSet = new Set(chunkTokens);
      let hits = 0;
      for (const qt of queryTokens) {
        if (chunkSet.has(qt)) hits++;
      }
      const phraseBonus = String(r.text_content).toLowerCase().includes(query.trim().toLowerCase()) ? 0.25 : 0;
      const overlapScore = hits / queryTokens.length;
      const densityScore = hits / Math.sqrt(chunkTokens.length + 4);
      const score = Math.min(0.99, Number((overlapScore * 0.72 + densityScore * 0.28 + phraseBonus).toFixed(4)));
      if (score <= 0) return null;

      return {
        chunk_id: r.chunk_id,
        document_id: r.document_id,
        document_title: r.document_title,
        chunk_index: r.chunk_index,
        text: r.text_content,
        score,
        metadata: (() => {
          try {
            return JSON.parse(r.metadata_json || "{}");
          } catch {
            return {};
          }
        })()
      };
    })
    .filter((item): item is LocalRAGChunk => item !== null && item.score > 0.1)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, topK)));

  return {
    success: true,
    query,
    results: scored,
    latency_ms: Math.max(1, Date.now() - startedAt),
    storage_backend: "sqlite-fallback"
  };
}

export function deleteLocalRAGDocument(docId: string, ownerId?: string): { status: 200 | 403 | 404; message: string } {
  const db = getDatabase();
  const existing = db
    .prepare("SELECT id, owner_id, json_extract(metadata_json, '$.scope') AS scope FROM rag_documents WHERE id = ?")
    .get(docId) as { id: string; owner_id: string; scope?: string } | undefined;
  if (!existing) {
    return { status: 404, message: "Document not found." };
  }
  if (existing.scope === "global" || !ownerId || existing.owner_id !== ownerId) {
    return { status: 403, message: "Cannot delete another user's private document or global curriculum." };
  }
  db.prepare("DELETE FROM rag_documents WHERE id = ? AND owner_id = ?").run(docId, ownerId);
  return { status: 200, message: "Document removed from local SQLite knowledge store." };
}

export function deleteLocalRAGDocumentAdmin(docId: string): { status: 200 | 404; message: string } {
  const db = getDatabase();
  const res = db.prepare("DELETE FROM rag_documents WHERE id = ?").run(docId);
  if (res.changes === 0) {
    return { status: 404, message: "Document not found." };
  }
  return { status: 200, message: "Document removed from local SQLite knowledge store." };
}
