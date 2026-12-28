import { useEffect, useState } from "react";
import { motion } from "motion/react";
import Skeleton from "../components/Skeleton";
import {
  getAudit,
  getAuditActions,
  type AuditEntry,
  type AuditList,
} from "../api/audit";

// the colour of the chip tells what kind of event it is
function toneOf(action: string) {
  if (action.endsWith(".failed")) return "overdue"; // red
  if (action.startsWith("auth.")) return "changes_requested"; // blue
  if (action.startsWith("review.") || action.startsWith("certificate."))
    return "approved"; // green
  if (action.startsWith("task.") || action.startsWith("import."))
    return "submitted"; // amber
  return "not_submitted"; // grey
}

function detailsText(details: Record<string, unknown>) {
  return Object.entries(details)
    .map(([key, value]) => key + ": " + String(value))
    .join(", ");
}

function Row({ entry, index }: { entry: AuditEntry; index: number }) {
  return (
    <motion.tr
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02, duration: 0.25 }}
    >
      <td>{new Date(entry.createdAt).toLocaleString()}</td>
      <td>
        {entry.actor ? (
          <>
            {entry.actor.name}{" "}
            <span className="muted">({entry.actor.role})</span>
          </>
        ) : (
          <span className="muted">System</span>
        )}
      </td>
      <td>
        <span className={"chip " + toneOf(entry.action)}>{entry.action}</span>
      </td>
      <td className="muted">
        {entry.targetType}
        {entry.targetId ? " " + entry.targetId.slice(-6) : ""}
      </td>
      <td className="muted">{detailsText(entry.details ?? {})}</td>
      <td className="muted">{entry.ip}</td>
    </motion.tr>
  );
}

export default function AuditPage() {
  const [action, setAction] = useState("");
  const [actions, setActions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<AuditList | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAuditActions()
      .then((d) => setActions(d.actions))
      .catch(() => {});
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getAudit({ page, action })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, action, refresh]);

  function changeAction(value: string) {
    setAction(value);
    setPage(1);
  }

  return (
    <div>
      <div className="row between">
        <h1>Audit log</h1>
        <button
          className="button secondary"
          onClick={() => setRefresh((n) => n + 1)}
        >
          Refresh
        </button>
      </div>
      <p className="muted">
        Every important thing that happens, newest first. Entries can't be
        changed or deleted.
      </p>

      <div className="filters" style={{ gridTemplateColumns: "1fr" }}>
        <select
          value={action}
          onChange={(e) => changeAction(e.target.value)}
          aria-label="Filter by action"
        >
          <option value="">All actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && !data && <Skeleton lines={4} />}

      {data && data.items.length === 0 && (
        <p>Nothing has been logged for this filter.</p>
      )}

      {data && data.items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Action</th>
              <th>On</th>
              <th>Details</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((entry, i) => (
              <Row key={entry.id} entry={entry} index={i} />
            ))}
          </tbody>
        </table>
      )}

      {data && (
        <div className="pager">
          <button
            className="button secondary"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span className="muted">
            Page {data.page} of {data.pages} ({data.total} entries)
          </span>
          <button
            className="button secondary"
            disabled={page >= data.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
