import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/hf_transformers";
import { MemoryVectorStore } from "langchain/vectorstores/memory";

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
    metadata: {
      video_id: videoId,
    },
  }),
];

const splitter =
  new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

const chunks =
  await splitter.splitDocuments(docs);

chunks.forEach(chunk => {
  chunk.metadata.video_id = videoId;
});

const embeddings =
  new HuggingFaceTransformersEmbeddings({
    model: "Xenova/all-MiniLM-L6-v2",
  });

const vectorStore =
  new MemoryVectorStore(embeddings);

await vectorStore.addDocuments(chunks);

export {
  vectorStore,
  videoId,
};