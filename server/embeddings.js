import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const transcriptPath = path.join(__dirname, "transcript.txt");

export const DEFAULT_VIDEO_ID = "d-VKYF4Zow0";
export const DEFAULT_VIDEO_TITLE =
  "Build & Deploy a RAG Chatbot (Demo Video)";
export const DEFAULT_VIDEO_URL = `https://youtu.be/${DEFAULT_VIDEO_ID}`;
export const MAX_CUSTOM_INDEXES = 8;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from",
  "has", "have", "he", "in", "is", "it", "its", "of", "on", "that", "the",
  "to", "was", "were", "will", "with", "this", "what", "how", "why", "who",
  "where", "when", "can", "could", "should", "would", "do", "does", "did",
  "i", "me", "my", "you", "your", "we", "our", "they", "them", "their",
  "or", "so", "if", "not", "about", "into", "more", "some", "up", "out",
]);

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(
    (w) => w.length > 1 && !STOP_WORDS.has(w)
  );
}

export function extractVideoId(input = "") {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const match = u.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    return null;
  }
  return null;
}

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

// Lightweight in-memory BM25 index (fits easily in Render Free Tier's 512 MB RAM)
export async function createBM25Index(text, sourceId, title = sourceId, url = null) {
  const cleanText = text.replace(/\s+/g, " ").trim();
  if (!cleanText) {
    throw new Error("Transcript text is empty.");
  }

  const docs = [
    new Document({
      pageContent: cleanText,
      metadata: { video_id: sourceId },
    }),
  ];

  const chunks = await splitter.splitDocuments(docs);
  chunks.forEach((chunk) => {
    chunk.metadata.video_id = sourceId;
  });

  const tokenizedChunks = chunks.map((chunk) => {
    const tokens = tokenize(chunk.pageContent);
    const freqs = new Map();
    for (const t of tokens) {
      freqs.set(t, (freqs.get(t) || 0) + 1);
    }
    return { doc: chunk, length: tokens.length, freqs };
  });

  const N = tokenizedChunks.length;
  const avgLen =
    tokenizedChunks.reduce((sum, item) => sum + item.length, 0) / (N || 1);

  const docFreq = new Map();
  for (const item of tokenizedChunks) {
    for (const term of item.freqs.keys()) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  return {
    sourceId,
    title,
    url,
    chunkCount: N,
    async similaritySearch(query, k = 3, filter = null) {
      const queryTerms = tokenize(query);
      const candidates = filter
        ? tokenizedChunks.filter((item) => filter(item.doc))
        : tokenizedChunks;

      const scored = candidates.map((item) => {
        let score = 0;
        for (const term of queryTerms) {
          const tf = item.freqs.get(term) || 0;
          if (tf === 0) continue;
          const df = docFreq.get(term) || 0;
          const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
          const denom =
            tf + k1 * (1 - b + (b * item.length) / (avgLen || 1));
          score += idf * ((tf * (k1 + 1)) / denom);
        }
        return { doc: item.doc, score };
      });

      scored.sort((x, y) => y.score - x.score);
      return scored.slice(0, k).map((item) => item.doc);
    },
  };
}

if (!fs.existsSync(transcriptPath)) {
  throw new Error(
    `Missing transcript file at ${transcriptPath}. Paste the video transcript into server/transcript.txt.`
  );
}

const fullTranscript = fs.readFileSync(transcriptPath, "utf8").trim();

if (!fullTranscript) {
  throw new Error(
    "server/transcript.txt is empty. Paste the transcript for video d-VKYF4Zow0 before starting the server."
  );
}

const defaultIndex = await createBM25Index(
  fullTranscript,
  DEFAULT_VIDEO_ID,
  DEFAULT_VIDEO_TITLE,
  DEFAULT_VIDEO_URL
);

const indexes = new Map([[DEFAULT_VIDEO_ID, defaultIndex]]);
const customOrder = [];

export function saveIndex(index) {
  indexes.set(index.sourceId, index);
  if (index.sourceId !== DEFAULT_VIDEO_ID) {
    const existingPos = customOrder.indexOf(index.sourceId);
    if (existingPos !== -1) customOrder.splice(existingPos, 1);
    customOrder.push(index.sourceId);

    while (customOrder.length > MAX_CUSTOM_INDEXES) {
      const oldest = customOrder.shift();
      indexes.delete(oldest);
    }
  }
  return index;
}

export function getIndex(sourceId) {
  if (sourceId && indexes.has(sourceId)) {
    return indexes.get(sourceId);
  }
  return defaultIndex;
}

export { defaultIndex, defaultIndex as vectorStore, DEFAULT_VIDEO_ID as videoId };
