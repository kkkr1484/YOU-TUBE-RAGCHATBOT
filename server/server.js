import crypto from "crypto";
import express from "express";
import cors from "cors";
import { YoutubeTranscript } from "youtube-transcript";

import { askQuestion } from "./rag.js";
import {
  DEFAULT_VIDEO_ID,
  DEFAULT_VIDEO_TITLE,
  DEFAULT_VIDEO_URL,
  createBM25Index,
  defaultIndex,
  extractVideoId,
  getIndex,
  saveIndex,
} from "./embeddings.js";

const app = express();

app.use(
  cors({
    origin: [
      "https://you-tube-ragchatbot.netlify.app",
      "https://rococo-dragon-7d7cf5.netlify.app",
      "http://localhost:5173",
      "http://localhost:3000",
    ],
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
  res.json({
    message: "RAG API Running",
  });
});

app.get("/videos", (req, res) => {
  res.json({
    defaultVideo: {
      sourceId: DEFAULT_VIDEO_ID,
      title: DEFAULT_VIDEO_TITLE,
      url: DEFAULT_VIDEO_URL,
      chunkCount: defaultIndex.chunkCount,
    },
  });
});

app.post("/load-video", async (req, res) => {
  try {
    const { url, title } = req.body || {};
    const videoId = extractVideoId(url || "");

    if (!videoId) {
      return res.status(400).json({
        error: "Please enter a valid YouTube video URL.",
      });
    }

    const existing = getIndex(videoId);
    if (existing.sourceId === videoId) {
      return res.json({
        sourceId: existing.sourceId,
        title: existing.title,
        url: existing.url || `https://youtu.be/${videoId}`,
        chunkCount: existing.chunkCount,
        cached: true,
      });
    }

    let transcriptItems;
    try {
      transcriptItems = await YoutubeTranscript.fetchTranscript(
        `https://youtu.be/${videoId}`,
        { lang: "en" }
      );
    } catch {
      transcriptItems = await YoutubeTranscript.fetchTranscript(
        `https://youtu.be/${videoId}`
      );
    }
    const fullText = transcriptItems
      .map((item) => item.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (!fullText) {
      return res.status(422).json({
        error:
          "No transcript text was found for this video. Try pasting the transcript manually.",
        code: "NO_TRANSCRIPT",
      });
    }

    const label = title?.trim() || `YouTube Video (${videoId})`;
    const canonicalUrl = `https://youtu.be/${videoId}`;
    const index = await createBM25Index(fullText, videoId, label, canonicalUrl);
    saveIndex(index);

    res.json({
      sourceId: index.sourceId,
      title: index.title,
      url: canonicalUrl,
      chunkCount: index.chunkCount,
    });
  } catch (error) {
    console.error("Error in /load-video:", error?.name, error?.message);
    const msg = String(error?.message || "");
    const isBlocked =
      error?.name === "YoutubeTranscriptTooManyRequestsError" ||
      /too many requests|captcha/i.test(msg);

    if (isBlocked) {
      return res.status(429).json({
        error:
          "YouTube blocked this cloud server from fetching that transcript automatically. Open the video on YouTube (More → Show transcript), copy it, and paste it in the Paste Transcript tab.",
        code: "YOUTUBE_BLOCKED",
      });
    }

    res.status(422).json({
      error:
        "Could not fetch that transcript from this cloud server (YouTube may restrict datacenter IPs or captions may be unavailable). Copy it from YouTube (More → Show transcript) and paste it in the Paste Transcript tab.",
      code: "TRANSCRIPT_FETCH_FAILED",
    });
  }
});

app.post("/load-transcript", async (req, res) => {
  try {
    const { transcript, title, url } = req.body || {};
    const clean = typeof transcript === "string" ? transcript.trim() : "";

    if (!clean) {
      return res.status(400).json({
        error: "Please paste a transcript before indexing.",
      });
    }

    if (clean.length > 500000) {
      return res.status(413).json({
        error: "Transcript is too large (max 500,000 characters).",
      });
    }

    const sourceId = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const extractedId = url ? extractVideoId(url) : null;
    const label =
      title?.trim() ||
      (extractedId ? `YouTube Video (${extractedId})` : "Custom Transcript");
    const canonicalUrl = extractedId ? `https://youtu.be/${extractedId}` : null;

    const index = await createBM25Index(clean, sourceId, label, canonicalUrl);
    saveIndex(index);

    res.json({
      sourceId: index.sourceId,
      title: index.title,
      url: canonicalUrl,
      chunkCount: index.chunkCount,
    });
  } catch (error) {
    console.error("Error in /load-transcript:", error?.message || error);
    res.status(500).json({
      error: "Failed to index transcript.",
    });
  }
});

app.post("/generate", async (req, res) => {
  try {
    const { question, sourceId } = req.body || {};

    if (!question || !String(question).trim()) {
      return res.status(400).json({
        error: "Question is required",
      });
    }

    const result = await askQuestion(String(question).trim(), sourceId);

    res.json(result);
  } catch (error) {
    console.error("Error in /generate:", error?.status, error?.message || error);

    const status =
      error?.status === 401 || error?.status === 402 || error?.status === 429
        ? error.status
        : 500;

    res.status(status).json({
      error: error?.message || "Something went wrong",
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
