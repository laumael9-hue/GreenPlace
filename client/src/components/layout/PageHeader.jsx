// Page title for the shop pages, lined up with the content below it.
export default function PageHeader({ title, note, children }) {
  return (
    <div className="max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 pb-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-x-10 gap-y-4">
      <div>
        <h1 className="text-[2.75rem] sm:text-6xl font-semibold leading-none tracking-[-0.035em]">{title}</h1>
        {note && <p className="mt-2 sm:mt-3 text-lg text-gray-600">{note}</p>}
      </div>
      {children}
    </div>
  );
}
