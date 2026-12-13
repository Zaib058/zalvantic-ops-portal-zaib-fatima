// grey shimmering bars that show while a page is loading
export default function Skeleton({ lines = 3 }: { lines?: number }) {
  const widths = ["40%", "92%", "68%", "80%"];

  return (
    <div className="card" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="skeleton"
          style={{ width: widths[i % widths.length] }}
        />
      ))}
    </div>
  );
}
