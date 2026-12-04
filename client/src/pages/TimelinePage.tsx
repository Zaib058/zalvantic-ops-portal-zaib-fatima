import { useEffect, useState } from "react";
import {
  RUBRIC,
  getTimeline,
  type TimelineItem,
  type TimelineStatus,
} from "../api/reviews";

const LABELS: Record<TimelineStatus, string> = {
  not_submitted: "Not submitted",
  overdue: "Overdue",
  submitted: "Waiting for review",
  approved: "Approved",
  changes_requested: "Changes requested",
};

export default function TimelinePage() {
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTimeline()
      .then((data) => setItems(data.items))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1>My timeline</h1>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && !error && items.length === 0 && (
        <p>No tasks have been released for you yet.</p>
      )}

      {items.map(({ task, status, submission, review }) => (
        <div className="card" key={task._id}>
          <div className="row between">
            <div>
              <h2>
                Week {task.weekNumber}: {task.title}
              </h2>
              <span className="muted">
                Due {new Date(task.dueAt).toLocaleString()}
              </span>
            </div>
            <span className="chip">{LABELS[status]}</span>
          </div>

          {submission && (
            <p className="muted">
              Submitted {new Date(submission.submittedAt).toLocaleString()}
            </p>
          )}

          {review && (
            <div>
              <ul>
                {RUBRIC.map((r) => (
                  <li key={r.key}>
                    {r.label}: {review.scores[r.key]} / 5
                  </li>
                ))}
              </ul>
              <p>{review.feedback}</p>
              <p className="muted">
                Reviewed by {review.reviewerName ?? "a reviewer"} on{" "}
                {new Date(review.reviewedAt).toLocaleDateString()}
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
