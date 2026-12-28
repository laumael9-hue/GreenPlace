import { useNavigate } from 'react-router-dom';
import { Search } from '../../icons';

// Product search box that opens the marketplace. `className` sizes the box; children sit at its right end.
export default function ProductSearch({ className = '', inputClassName = 'h-11 bg-gray-100', children }) {
  const navigate = useNavigate();
  const submit = (e) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('search').trim();
    navigate(q ? `/marketplace?search=${encodeURIComponent(q)}` : '/marketplace');
  };
  return (
    <form action="/marketplace" onSubmit={submit} role="search" className={`relative ${className}`}>
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
      <input
        name="search"
        type="search"
        aria-label="Search products"
        placeholder="Search products"
        className={`w-full pl-12 pr-4 rounded-full text-gray-900 placeholder-gray-600 outline-none focus:ring-2 focus:ring-primary-900 ${inputClassName}`}
      />
      {children}
    </form>
  );
}
