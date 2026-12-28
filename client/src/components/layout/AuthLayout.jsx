import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle } from '../../icons';
import Logo from '../ui/Logo';

// Shared frame for log in, sign up and the two password pages: photo beside the form on
// larger screens, form alone on phones.
export default function AuthLayout({ title, note, error, success, onSubmit, children, footer }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[11fr_10fr]">
      <div className="hidden lg:block sticky top-0 h-screen p-4">
        <div className="relative h-full rounded-3xl overflow-hidden bg-brand text-onbrand">
          <img src="/images/recyclables.webp" alt="" className="absolute bottom-[7%] left-1/2 -translate-x-1/2 w-[94%]" />
          <p className="absolute inset-x-10 top-10 font-display text-5xl xl:text-7xl font-semibold leading-[0.95] tracking-[-0.035em]">
            Drop off waste.<br />Shop recycled.
          </p>
        </div>
      </div>

      <div className="min-h-screen flex flex-col px-5 sm:px-10 py-6">
        <Link to="/" aria-label="GreenPlace home" className="self-start py-2"><Logo /></Link>
        <main className="flex-1 flex flex-col justify-center w-full max-w-md mx-auto py-10">
          <h1 className="text-4xl sm:text-5xl font-semibold leading-[1.05]">{title}</h1>
          {note && <p className="mt-3 text-lg text-gray-600">{note}</p>}
          <form className="mt-8 space-y-5" onSubmit={onSubmit}>
            {error && (
              <p role="alert" className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 text-red-800">
                <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" /> {error}
              </p>
            )}
            {success && (
              <p role="status" className="flex items-start gap-2.5 p-4 rounded-xl bg-primary-100 text-primary-950">
                <CheckCircle className="w-5 h-5 mt-0.5 shrink-0" /> {success}
              </p>
            )}
            {children}
          </form>
          {footer && <p className="mt-8 text-gray-600">{footer}</p>}
        </main>
      </div>
    </div>
  );
}
