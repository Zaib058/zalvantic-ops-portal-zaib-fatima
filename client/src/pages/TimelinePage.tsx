import { useEffect, useState } from "react";
import { motion } from "motion/react";
import Skeleton from "../components/Skeleton";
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

// the cards come in one after the other
const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: "easeOut" as const },
  },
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
      {loading && (
        <>
          <Skeleton lines={3} />
          <Skeleton lines={3} />
        </>
      )}
      {!loading && !error && items.length === 0 && (
        <p>No tasks have been released for you yet.</p>
      )}

      {!loading && (
        <motion.div variants={container} initial="hidden" animate="show">
          {items.map(({ task, status, submission, review }) => (
            <motion.div className="card lift" key={task._id} variants={item}>
              <div className="row between">
                <div>
                  <h2>
                    Week {task.weekNumber}: {task.title}
                  </h2>
                  <span className="muted">
                    Due {new Date(task.dueAt).toLocaleString()}
                  </span>
                </div>
                <span className={"chip " + status}>{LABELS[status]}</span>
              </div>

              {submission && (
                <p className="muted">
                  Submitted {new Date(submission.submittedAt).toLocaleString()}
                </p>
              )}

              {review && (
                <div>
                  <div className="scores">
                    {RUBRIC.map((r, i) => (
                      <div key={r.key}>
                        <div className="meter-label">
                          <span>{r.label}</span>
                          <span>{review.scores[r.key]} / 5</span>
                        </div>
                        <div className="meter">
                          <motion.div
                            className="meter-fill"
                            initial={{ width: 0 }}
                            animate={{
                              width: (review.scores[r.key] / 5) * 100 + "%",
                            }}
                            transition={{
                              duration: 0.7,
                              delay: 0.3 + i * 0.1,
                              ease: "easeOut",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="feedback">{review.feedback}</p>
                  <p className="muted">
                    Reviewed by {review.reviewerName ?? "a reviewer"} on{" "}
                    {new Date(review.reviewedAt).toLocaleDateString()}
                  </p>
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}
