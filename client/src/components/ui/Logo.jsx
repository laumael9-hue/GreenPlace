// GreenPlace mark: a big leaf turning back over a small one, which together read as a G.
export function LogoMark({ className = 'w-9 h-9', light = false }) {
  return (
    <svg viewBox="5 5 38 38" className={`shrink-0 ${className}`} aria-hidden="true">
      <path className={light ? 'fill-brand' : 'fill-primary-900'} d="M42 6H27C14.8 6 6 14.5 6 26v2.5C6 37 13 42 21 42v-7c0-9 7-15 21-15Z" />
      <path className={light ? 'fill-white' : 'fill-primary-500'} d="M26 42h4.5C37.5 42 42 37 42 30.5V25C32 25 26 29 26 37Z" />
    </svg>
  );
}

const sizes = {
  md: { mark: 'w-8 h-8', text: 'text-xl' },
  lg: { mark: 'w-10 h-10', text: 'text-2xl' },
};

// tone="dark" for light backgrounds, tone="light" for the forest green ones.
// hideTextOnMobile keeps only the mark on very small screens.
export default function Logo({ tone = 'dark', size = 'md', hideTextOnMobile = false, className = '' }) {
  const s = sizes[size] || sizes.md;
  const light = tone === 'light';
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={s.mark} light={light} />
      <span className={`${s.text} font-display font-semibold tracking-tight ${hideTextOnMobile ? 'hidden sm:block' : ''} ${light ? 'text-white' : 'text-primary-900'}`}>
        GreenPlace
      </span>
    </span>
  );
}
