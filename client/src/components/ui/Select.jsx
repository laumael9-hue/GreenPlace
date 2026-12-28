import { useId } from 'react';

export default function Select({ label, options = [], error, id, className = '', ...props }) {
  const autoId = useId();
  const selectId = id || autoId;
  return (
    <div className={className}>
      {label && <label htmlFor={selectId} className="block font-medium mb-1.5">{label}</label>}
      <select id={selectId} aria-invalid={error ? true : undefined} className="field w-full" {...props}>
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <p className="mt-1.5 text-sm text-red-700">{error}</p>}
    </div>
  );
}
