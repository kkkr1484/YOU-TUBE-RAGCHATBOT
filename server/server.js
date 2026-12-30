import express from "express";
import cors from "cors";

import { askQuestion } from "./rag.js";

const app = express();

app.use(
  cors({
    origin: [
      "https://you-tube-ragchatbot.netlify.app",
      "https://rococo-dragon-7d7cf5.netlify.app",
      "http://localhost:5173",
      "http://localhost:3000"
    ],
    credentials: true,
  })
);
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    message: "RAG API Running",
  });
});

app.post("/generate", async (req, res) => {
  try {
    const { question } = req.body;

    if (!question) {
      return res.status(400).json({
        error: "Question is required",
      });
    }

    const answer = await askQuestion(question);

    res.json({
      answer,
    });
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
  console.log(`🚀 Server running on port ${PORT}`);
});