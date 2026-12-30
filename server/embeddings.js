import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const transcriptPath = path.join(__dirname, "transcript.txt");
const videoId = "d-VKYF4Zow0";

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

const docs = [
  new Document({
    pageContent: fullTranscript,
    metadata: { video_id: videoId },
  }),
];

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

const chunks = await splitter.splitDocuments(docs);
chunks.forEach((chunk) => {
  chunk.metadata.video_id = videoId;
});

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

// Lightweight in-memory BM25 index (fits easily in Render Free Tier's 512 MB RAM)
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

const vectorStore = {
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

export { vectorStore, videoId };
