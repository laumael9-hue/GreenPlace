import Card from './Card';

export default function StatCard({ label, value, change, changeType = 'neutral' }) {
  const changeColors = {
    up: 'text-primary-700',
    down: 'text-red-700',
    neutral: 'text-gray-600',
  };

  return (
    <Card className="!p-4 sm:!p-5">
      <p className="font-medium text-gray-600">{label}</p>
      <p className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums">{value}</p>
      {change !== undefined && <p className={`mt-1 text-sm ${changeColors[changeType]}`}>{change}</p>}
    </Card>
  );
}
