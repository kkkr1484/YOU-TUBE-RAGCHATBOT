import { useState } from "react";
import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";
const VIDEO_URL = "https://youtu.be/d-VKYF4Zow0";

function App() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const askQuestion = async (e) => {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;

    setLoading(true);
    setError("");
    setAnswer("");

    try {
      const response = await axios.post(`${API_URL}/generate`, {
        question: trimmed,
      });

      setAnswer(response.data.answer);
    } catch (err) {
      console.error(err);
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        "Could not get an answer from the server.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: "720px", margin: "0 auto", padding: "40px 20px" }}>
      <h1>YouTube RAG Chatbot</h1>
      <p style={{ opacity: 0.8, marginBottom: "24px" }}>
        Ask questions about the indexed video:{" "}
        <a href={VIDEO_URL} target="_blank" rel="noreferrer">
          Build &amp; Deploy a RAG Chatbot (YouTube)
        </a>
      </p>

      <form onSubmit={askQuestion} style={{ display: "flex", gap: "10px" }}>
        <input
          type="text"
          placeholder="Ask a question..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={loading}
          style={{
            flex: 1,
            padding: "10px 12px",
            fontSize: "16px",
          }}
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
          style={{
            padding: "10px 20px",
            fontSize: "16px",
            cursor: loading ? "wait" : "pointer",
          }}
        >
          {loading ? "Thinking..." : "Ask"}
        </button>
      </form>

      <h2 style={{ marginTop: "28px" }}>Answer:</h2>

      {loading && <p style={{ opacity: 0.7 }}>Generating answer...</p>}
      {error && (
        <p style={{ color: "#ff6b6b", whiteSpace: "pre-wrap" }}>
          Error: {error}
        </p>
      )}
      {answer && (
        <p style={{ lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{answer}</p>
      )}
    </div>
  );
}

export default App;
