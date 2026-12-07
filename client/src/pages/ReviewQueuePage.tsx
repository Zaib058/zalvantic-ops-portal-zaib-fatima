import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getQueue, type QueueItem } from "../api/reviews";
import Skeleton from "../components/Skeleton";

export default function ReviewQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getQueue()
      .then((data) => setItems(data.items))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1>Pending reviews</h1>
      {error && <p className="error">{error}</p>}
      {loading && <Skeleton lines={3} />}
      {!loading && !error && items.length === 0 && (
        <p>Nothing is waiting for a review.</p>
      )}
      {items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Intern</th>
              <th>Task</th>
              <th>Submitted</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item._id}>
                <td>{item.intern?.user?.name ?? "-"}</td>
                <td>
                  Week {item.task.weekNumber}: {item.task.title}
                </td>
                <td>
                  {new Date(item.submittedAt).toLocaleString()}
                  {item.late ? " (late)" : ""}
                </td>
                <td>
                  <Link to={"/review/" + item._id}>Review</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
