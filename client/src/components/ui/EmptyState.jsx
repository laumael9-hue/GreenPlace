export default function EmptyState({ icon, title, description, action }) {
  return (
    <div className="text-center py-16 px-4">
      {icon && <div className="mb-4 flex justify-center text-primary-600">{icon}</div>}
      <h3 className="text-2xl font-semibold">{title}</h3>
      {description && <p className="mt-2 text-gray-600 max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
