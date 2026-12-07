import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import ScoreSelector from "../components/ScoreSelector";
import Skeleton from "../components/Skeleton";
import {
  RUBRIC,
  getSubmission,
  sendReview,
  type Decision,
  type RubricKey,
  type SubmissionDetail,
} from "../api/reviews";

export default function ReviewPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<SubmissionDetail | null>(null);
  const [scores, setScores] = useState<Partial<Record<RubricKey, number>>>({});
  const [decision, setDecision] = useState<Decision>("approved");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSubmission(id)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  const scored = RUBRIC.filter((r) => scores[r.key] !== undefined).length;
  const total = RUBRIC.reduce((sum, r) => sum + (scores[r.key] ?? 0), 0);

  function setScore(key: RubricKey, n: number) {
    setScores({ ...scores, [key]: n });
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    // the server checks all of this again, this just gives a quicker message
    const missing = RUBRIC.filter((r) => scores[r.key] === undefined);
    if (missing.length > 0) {
      setError(
        "Please give a score for: " + missing.map((m) => m.label).join(", "),
      );
      return;
    }
    if (feedback.trim().length < 10) {
      setError("Feedback must be at least 10 characters");
      return;
    }

    setSaving(true);
    try {
      await sendReview(id, {
        scores: scores as Record<RubricKey, number>,
        decision,
        feedback,
      });
      navigate("/review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  if (!data) {
    return error ? <p className="error">{error}</p> : <Skeleton lines={4} />;
  }

  const { submission, review } = data;

  return (
    <div>
      <p>
        <Link to="/review">Back to the queue</Link>
      </p>
      <h1>
        Week {submission.task.weekNumber}: {submission.task.title}
      </h1>

      <div className="card">
        <p>
          <strong>Intern:</strong> {submission.intern?.user?.name ?? "-"}
        </p>
        <p>
          <strong>Brief:</strong> {submission.task.brief}
        </p>
        <p>
          <strong>Note:</strong> {submission.note || "-"}
        </p>
        <ul>
          {submission.links.map((link) => (
            <li key={link}>
              <a href={link} target="_blank" rel="noreferrer noopener">
                {link}
              </a>
            </li>
          ))}
        </ul>
        {submission.late && <p className="warning">This was submitted late</p>}
      </div>

      {review ? (
        <p className="success">
          This submission has already been reviewed ({review.decision}).
        </p>
      ) : (
        <form className="card" onSubmit={handleSubmit} noValidate>
          <div className="row between">
            <h2>Your review</h2>
            <span className="chip">
              {scored === RUBRIC.length
                ? "Total " + total + " / " + RUBRIC.length * 5
                : scored + " of " + RUBRIC.length + " scored"}
            </span>
          </div>

          <div style={{ marginTop: 16 }}>
            {RUBRIC.map(({ key, label }) => (
              <ScoreSelector
                key={key}
                label={label}
                value={scores[key]}
                onChange={(n) => setScore(key, n)}
              />
            ))}
          </div>

          <label htmlFor="decision">Decision</label>
          <select
            id="decision"
            value={decision}
            onChange={(e) => setDecision(e.target.value as Decision)}
          >
            <option value="approved">Approved</option>
            <option value="changes_requested">Changes requested</option>
          </select>

          <label htmlFor="feedback" style={{ marginTop: 14 }}>
            Written feedback
          </label>
          <textarea
            id="feedback"
            rows={6}
            value={feedback}
            onChange={(e) => {
              setFeedback(e.target.value);
              setError("");
            }}
            aria-describedby="feedback-help"
          />
          <p id="feedback-help" className="muted">
            At least 10 characters. Say what was good and what to improve.
          </p>

          {error && (
            <motion.p
              key={error}
              className="error"
              role="alert"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 25 }}
            >
              {error}
            </motion.p>
          )}
          <button className="button" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Submit review"}
          </button>
        </form>
      )}
    </div>
  );
}
