export default function Card({ children, className = '', padding = true }) {
  return (
    <div className={`card ${padding ? 'p-5 sm:p-7' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`mb-5 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return <h3 className={`text-xl font-semibold ${className}`}>{children}</h3>;
}
