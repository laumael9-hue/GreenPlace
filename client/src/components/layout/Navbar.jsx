import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Search, ShoppingBag, ChevronDown, User, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import Avatar from '../ui/Avatar';
import { roleLabel } from '../../lib/roleLabel';
import Logo from '../ui/Logo';

export default function Navbar({ onMenuToggle, menuOpen }) {
  const { isAuthenticated, profile, logout } = useAuth();
  const { itemCount, openCart } = useCart();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('search').trim();
    navigate(q ? `/marketplace?search=${encodeURIComponent(q)}` : '/marketplace');
  };

  const pill = (to) => {
    const active = to === '/' ? pathname === '/' : pathname.startsWith(to);
    return `text-[15px] font-medium px-4 py-2 rounded-full transition-colors ${
      active ? 'is-active bg-primary-500 text-primary-950' : 'text-gray-600 hover:text-gray-900'
    }`;
  };

  const dashboardLink = profile?.role === 'admin' ? '/admin' : '/dashboard';

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-3">
      <div className="flex items-center justify-between h-16 px-4 sm:px-6 mx-auto rounded-full max-w-7xl bg-white/90 backdrop-blur-md border border-gray-200/80 shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={onMenuToggle}
            aria-label="Menu"
            className="lg:hidden p-2 rounded-full text-gray-600 hover:bg-gray-100"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link to="/" className="flex items-center gap-2">
            <Logo hideTextOnMobile />
          </Link>
        </div>

        <nav className={`glide hidden ${isAuthenticated ? 'md:flex' : 'lg:flex'} items-center gap-1`}>
          {!isAuthenticated && <Link to="/" className={pill("/")}>Home</Link>}
          <Link to="/establishments" className={pill("/establishments")}>Establishments</Link>
          <Link to="/marketplace" className={pill("/marketplace")}>Marketplace</Link>
          {!isAuthenticated && (
            <Link to="/forum" className={pill("/forum")}>Forum</Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {/* The marketplace has its own search; the space stays so the menu does not shift */}
          <form action="/marketplace" onSubmit={handleSearch} role="search" className={`relative hidden xl:block ${pathname === '/marketplace' ? 'invisible' : ''}`}>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
            <input
              name="search"
              type="search"
              aria-label="Search products"
              placeholder="Search products"
              className="w-56 h-11 pl-10 pr-4 rounded-full bg-gray-100 text-[15px] placeholder-gray-500 outline-none focus:ring-2 focus:ring-primary-500"
            />
          </form>
          {isAuthenticated ? (
            <>
              <button
                onClick={openCart}
                aria-label="Cart"
                className="relative p-2 text-gray-600 hover:text-primary-600 transition-colors"
              >
                <ShoppingBag className="w-5 h-5" />
                {itemCount > 0 && (
                  <span key={itemCount} className="animate-pop-in absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary-500 text-primary-950 text-[10px] rounded-full flex items-center justify-center font-medium">
                    {itemCount > 9 ? '9+' : itemCount}
                  </span>
                )}
              </button>

              <div ref={profileRef} className="relative hidden sm:block">
                <button
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex items-center gap-2 hover:bg-gray-100 rounded-full pl-1.5 pr-3 py-1 transition-colors"
                >
                  <Avatar name={`${profile?.first_name} ${profile?.last_name}`} size="sm" src={profile?.avatar_url} />
                  <span className="hidden md:inline text-sm text-gray-700 font-medium">{profile?.first_name}</span>
                  <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-gray-200/70 shadow-xl py-1.5 z-50 origin-top-right animate-menu-in">
                    <div className="px-4 py-2.5 border-b border-gray-100">
                      <p className="text-sm font-semibold text-gray-900">{profile?.first_name} {profile?.last_name}</p>
                      <p className="text-xs text-gray-500 capitalize">{roleLabel(profile?.role)}</p>
                    </div>
                    <Link
                      to={dashboardLink}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 text-gray-400" /> Dashboard
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <User className="w-4 h-4 text-gray-400" /> View Profile
                    </Link>
                    <div className="border-t border-gray-100 my-1" />
                    <button
                      onClick={() => { handleLogout(); setProfileOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login" className="inline-flex items-center h-11 whitespace-nowrap text-[15px] font-medium text-gray-700 hover:text-gray-950 px-2 sm:px-3 transition-colors">Log in</Link>
              <Link to="/register" className="text-sm font-semibold bg-primary-500 text-primary-950 inline-flex items-center h-11 whitespace-nowrap px-4 sm:px-5 rounded-full hover:bg-primary-400 transition-colors">Sign up</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
