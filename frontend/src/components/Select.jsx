export function Select({ options, ...props }) {
  return (
    <select {...props}>
      {options.map(([value, label]) => (
        <option key={value} value={value}>{label}</option>
      ))}
    </select>
  );
}
