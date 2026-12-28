// Green title band at the top of the shop pages, lined up with the menu above it.
export default function PageHeader({ title, note, children }) {
  return (
    <div className="max-w-[84rem] mx-auto px-3 sm:px-6 lg:px-8">
      <div className="bg-primary-500 text-primary-950 rounded-3xl px-5 sm:px-8 py-5 sm:py-8 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-x-10 gap-y-4">
        <div>
          <h1 className="text-4xl sm:text-6xl font-semibold leading-none tracking-[-0.03em]">{title}</h1>
          {note && <p className="mt-2 sm:mt-3 text-lg">{note}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
