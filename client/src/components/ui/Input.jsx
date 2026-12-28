import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function Input({ label, error, hint, id, type, className = '', ...props }) {
  const autoId = useId();
  const inputId = id || autoId;
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className="block font-medium mb-1.5">{label}</label>}
      <div className="relative">
        <input
          id={inputId}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${inputId}-note` : undefined}
          className={`field w-full ${isPassword ? 'pr-12' : ''}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 w-12 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-950 transition-colors"
          >
            {shown ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        )}
      </div>
      {(error || hint) && <p id={`${inputId}-note`} className={`mt-1.5 text-sm ${error ? 'text-red-700' : 'text-gray-600'}`}>{error || hint}</p>}
    </div>
  );
}
