/** Placeholder cards while the catalogue loads. */
export default function CardSkeletons({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="piece" aria-hidden="true">
          <div className="piece-frame skeleton" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
    </>
  );
}
