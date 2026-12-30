import { useEffect, useState } from "react";
import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const DEMO_SOURCE = {
  sourceId: "d-VKYF4Zow0",
  title: "Build & Deploy a RAG Chatbot (Demo Video)",
  url: "https://youtu.be/d-VKYF4Zow0",
  chunkCount: null,
};

const STARTER_QUESTIONS = [
  "What is RAG?",
  "What tech stack is used in this course?",
  "How are vector embeddings used?",
];

function App() {
  const [demoSource, setDemoSource] = useState(DEMO_SOURCE);
  const [activeSource, setActiveSource] = useState(DEMO_SOURCE);
  const [tab, setTab] = useState("url"); // "url" | "transcript"

  useEffect(() => {
    axios
      .get(`${API_URL}/videos`)
      .then((res) => {
        const def = res.data?.defaultVideo;
        if (def) {
          setDemoSource(def);
          setActiveSource((prev) =>
            prev.sourceId === DEMO_SOURCE.sourceId ? def : prev
          );
        }
      })
      .catch(() => {
        // Backend may still be waking up on free tier
      });
  }, []);

  const [videoUrl, setVideoUrl] = useState(DEMO_SOURCE.url);
  const [customTitle, setCustomTitle] = useState("");
  const [customTranscript, setCustomTranscript] = useState("");
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [sourceMessage, setSourceMessage] = useState("");
  const [suggestPaste, setSuggestPaste] = useState(false);

  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);

  const handleLoadVideo = async (e) => {
    e.preventDefault();
    if (!videoUrl.trim()) return;

    setSourceLoading(true);
    setSourceError("");
    setSourceMessage("");
    setSuggestPaste(false);

    try {
      const res = await axios.post(`${API_URL}/load-video`, {
        url: videoUrl.trim(),
      });
      setActiveSource(res.data);
      setHistory([]);
      setError("");
      setSourceMessage(
        `Loaded "${res.data.title}" (${res.data.chunkCount} chunks indexed).`
      );
    } catch (err) {
      const data = err?.response?.data;
      setSourceError(
        data?.error ||
          "Could not load that YouTube video. Try the Paste Transcript tab."
      );
      if (
        data?.code === "YOUTUBE_BLOCKED" ||
        data?.code === "TRANSCRIPT_FETCH_FAILED" ||
        data?.code === "NO_TRANSCRIPT"
      ) {
        setSuggestPaste(true);
      }
    } finally {
      setSourceLoading(false);
    }
  };

  const handleLoadTranscript = async (e) => {
    e.preventDefault();
    if (!customTranscript.trim()) return;

    setSourceLoading(true);
    setSourceError("");
    setSourceMessage("");
    setSuggestPaste(false);

    try {
      const res = await axios.post(`${API_URL}/load-transcript`, {
        transcript: customTranscript.trim(),
        title: customTitle.trim() || undefined,
        url: videoUrl.trim() || undefined,
      });
      setActiveSource(res.data);
      setHistory([]);
      setError("");
      setCustomTranscript("");
      setSourceMessage(
        `Indexed "${res.data.title}" (${res.data.chunkCount} chunks ready).`
      );
    } catch (err) {
      setSourceError(
        err?.response?.data?.error || "Failed to index transcript."
      );
    } finally {
      setSourceLoading(false);
    }
  };

  const resetToDemo = () => {
    setActiveSource(demoSource);
    setVideoUrl(demoSource.url);
    setHistory([]);
    setError("");
    setSourceError("");
    setSuggestPaste(false);
    setSourceMessage("Switched back to the preloaded demo video.");
  };

  const submitQuestion = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError("");
    setQuestion("");

    try {
      const res = await axios.post(`${API_URL}/generate`, {
        question: trimmed,
        sourceId: activeSource.sourceId,
      });

      setHistory((prev) => [
        {
          id: Date.now(),
          question: trimmed,
          answer: res.data.answer,
          sources: res.data.sources || [],
        },
        ...prev,
      ]);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          "Could not get an answer from the server."
      );
      setQuestion(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>YouTube RAG Chatbot</h1>
          <p className="subtitle">
            Retrieval-Augmented Generation over YouTube video transcripts
          </p>
        </div>
        <a
          className="github-link"
          href="https://github.com/kkkr1484/YOU-TUBE-RAGCHATBOT"
          target="_blank"
          rel="noreferrer"
        >
          GitHub ↗
        </a>
      </header>

      <section className="card source-card">
        <div className="active-bar">
          <div>
            <span className="badge">Active Source</span>
            <strong className="source-title">
              {activeSource.url ? (
                <a href={activeSource.url} target="_blank" rel="noreferrer">
                  {activeSource.title}
                </a>
              ) : (
                activeSource.title
              )}
            </strong>
            {activeSource.chunkCount != null && (
              <span className="chunk-meta">
                {activeSource.chunkCount} chunks
              </span>
            )}
          </div>
          {activeSource.sourceId !== DEMO_SOURCE.sourceId && (
            <button type="button" className="btn-ghost" onClick={resetToDemo}>
              Use Demo Video
            </button>
          )}
        </div>

        <div className="tabs">
          <button
            type="button"
            className={`tab ${tab === "url" ? "active" : ""}`}
            onClick={() => {
              setTab("url");
              setSourceError("");
              setSuggestPaste(false);
            }}
          >
            YouTube URL
          </button>
          <button
            type="button"
            className={`tab ${tab === "transcript" ? "active" : ""}`}
            onClick={() => {
              setTab("transcript");
              setSourceError("");
              setSuggestPaste(false);
            }}
          >
            Paste Transcript
          </button>
        </div>

        {tab === "url" ? (
          <form className="row-form" onSubmit={handleLoadVideo}>
            <input
              type="url"
              placeholder="Paste any YouTube video URL (e.g. https://youtu.be/...)"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              disabled={sourceLoading}
            />
            <button
              type="submit"
              className="btn-secondary"
              disabled={sourceLoading || !videoUrl.trim()}
            >
              {sourceLoading ? "Loading..." : "Load Video"}
            </button>
          </form>
        ) : (
          <form className="stack-form" onSubmit={handleLoadTranscript}>
            <input
              type="text"
              placeholder="Video title (optional)"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              disabled={sourceLoading}
            />
            <textarea
              rows={5}
              placeholder="On YouTube: click More → Show transcript, copy the text, and paste it here..."
              value={customTranscript}
              onChange={(e) => setCustomTranscript(e.target.value)}
              disabled={sourceLoading}
            />
            <button
              type="submit"
              className="btn-secondary"
              disabled={sourceLoading || !customTranscript.trim()}
            >
              {sourceLoading ? "Indexing..." : "Index Transcript"}
            </button>
          </form>
        )}

        {sourceError && (
          <div className="alert error">
            <span>{sourceError}</span>
            {suggestPaste && (
              <button
                type="button"
                className="btn-inline"
                onClick={() => {
                  setTab("transcript");
                  setSuggestPaste(false);
                  setSourceError("");
                }}
              >
                Switch to Paste Transcript →
              </button>
            )}
          </div>
        )}
        {sourceMessage && <div className="alert success">{sourceMessage}</div>}
      </section>

      <section className="card chat-card">
        <form className="row-form" onSubmit={handleAsk}>
          <input
            type="text"
            placeholder="Ask a question about this video..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={loading || !question.trim()}
          >
            {loading ? "Thinking..." : "Ask"}
          </button>
        </form>

        {activeSource.sourceId === DEMO_SOURCE.sourceId &&
          history.length === 0 && (
            <div className="suggestions">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="chip"
                  disabled={loading}
                  onClick={() => submitQuestion(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          )}

        {loading && (
          <p className="status-text">
            Retrieving relevant chunks and generating answer...
          </p>
        )}
        {error && <div className="alert error">{error}</div>}

        <div className="history">
          {history.map((item) => (
            <article key={item.id} className="qa-item">
              <p className="qa-question">Q: {item.question}</p>
              <p className="qa-answer">{item.answer}</p>
              {item.sources.length > 0 && (
                <details className="sources">
                  <summary>
                    View retrieved context ({item.sources.length} chunks)
                  </summary>
                  <div className="source-list">
                    {item.sources.map((chunk, idx) => (
                      <p key={idx} className="source-chunk">
                        <strong>Chunk {idx + 1}:</strong> {chunk}
                      </p>
                    ))}
                  </div>
                </details>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export default App;
