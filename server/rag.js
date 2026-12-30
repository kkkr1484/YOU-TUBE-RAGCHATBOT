import "dotenv/config";
import OpenAI from "openai";

import { vectorStore, videoId } from "./embeddings.js";

const client = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

const MODELS = [
  process.env.OPENROUTER_MODEL,
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
].filter(Boolean);

export async function askQuestion(question) {
  const retrievedDocs = await vectorStore.similaritySearch(
    question,
    3,
    (doc) => doc.metadata.video_id === videoId
  );

  const context = retrievedDocs.map((doc) => doc.pageContent).join("\n\n");

  const prompt = `Context:
${context}

Question:
${question}

Answer only using the provided context. If the answer is not in the context, say you couldn't find it in the video transcript.`;

  let lastError;
  for (const model of MODELS) {
    try {
      const response = await client.chat.completions.create({
        model,
        messages: [{ role: "user", content: prompt }],
      });

      const content = response?.choices?.[0]?.message?.content;
      if (content) return content;
      lastError = new Error(`Empty response from model ${model}`);
    } catch (err) {
      lastError = err;
      console.error(`Model ${model} failed:`, err?.status, err?.message);
    }
  }

  throw lastError || new Error("All configured OpenRouter models failed.");
}
