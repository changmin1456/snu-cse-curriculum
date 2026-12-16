export function CreditProgress({ item, label }) {
  return (
    <progress max={item.required} value={item.current} aria-label={label} data-credit={item.id} />
  );
}
