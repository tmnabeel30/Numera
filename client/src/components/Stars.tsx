export default function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(full)}
      <i>{'★'.repeat(5 - full)}</i>
    </span>
  );
}
