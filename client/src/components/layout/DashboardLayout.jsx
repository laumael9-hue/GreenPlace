import { useState, useEffect, useRef } from 'react';
import PageTransition from './PageTransition';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import TabBar from './TabBar';
import ProductSearch from './ProductSearch';
import Logo from '../ui/Logo';
import MobileMenu from './MobileMenu';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import Avatar from '../ui/Avatar';
import NotificationBell from './NotificationBell';
import { Mail, Menu, ChevronDown, User, LayoutDashboard, LogOut, ShoppingBag } from '../../icons';
import { useCart } from '../../context/CartContext';
import { roleLabel } from '../../lib/roleLabel';

export default function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const { profile, fetchProfile, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // A product has its own buy bar and a chat its own writing box where the phone tabs go
  const noTabs = /^\/(marketplace\/.|dashboard\/messages)/.test(pathname);
  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  };
  const { unreadCount } = useMessages();
  const { itemCount, openCart } = useCart();
  const role = profile?.role || 'resident';
  const canMessage = role === 'resident' || role === 'business';

  // Pick up role changes (e.g. resident → business approval) when the tab regains focus
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchProfile();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchProfile]);

  // Close dropdown on outside click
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
    <div className="min-h-screen flex">
      <Sidebar role={role} />
      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-40 px-4 sm:px-6 lg:pl-4 lg:pr-8 bg-white/95 backdrop-blur-md">
          <div className="flex items-center justify-between h-16">
            {noTabs && (
              <button onClick={() => setMobileOpen(true)} aria-label="Menu" className="lg:hidden -ml-2.5 mr-1 p-2.5 rounded-full text-gray-800 hover:bg-gray-100">
                <Menu className="w-[22px] h-[22px]" />
              </button>
            )}
            <Link to="/" aria-label="GreenPlace home" className="lg:hidden"><Logo hideTextOnMobile /></Link>
            {/* The marketplace has its own search */}
            {pathname !== '/marketplace' && role !== 'admin' && <ProductSearch className="hidden md:block w-full max-w-md mx-4 lg:ml-0" />}

            <div className="flex items-center gap-1 sm:gap-2 ml-auto">
              {canMessage ? (
                <Link
                  to="/dashboard/messages"
                  aria-label="Messages"
                  className="relative p-2.5 text-gray-800 hover:text-gray-950 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <Mail className="w-[22px] h-[22px]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
              ) : null}
              <button
                onClick={openCart}
                aria-label="Cart"
                className="relative p-2.5 text-gray-800 hover:text-gray-950 hover:bg-gray-100 rounded-full transition-colors"
              >
                <ShoppingBag className="w-[22px] h-[22px]" />
                {itemCount > 0 && (
                  <span key={itemCount} className="animate-pop-in absolute top-0 right-0 min-w-[18px] h-[18px] px-1 bg-action text-onaction text-[10px] font-semibold rounded-full flex items-center justify-center">
                    {itemCount > 9 ? '9+' : itemCount}
                  </span>
                )}
              </button>
              <NotificationBell />

              {/* Avatar + profile dropdown */}
              <div ref={profileRef} className="relative flex items-center pl-1 sm:pl-2">
                <button
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex items-center gap-2.5 hover:bg-gray-100 rounded-full pl-1.5 pr-3 py-1 transition-colors"
                >
                  <Avatar
                    name={`${profile?.first_name} ${profile?.last_name}`}
                    src={profile?.avatar_url}
                    size="sm"
                  />
                  <div className="hidden lg:block text-left whitespace-nowrap">
                    <p className="text-sm font-medium text-gray-900 leading-tight">{profile?.first_name} {profile?.last_name}</p>
                    <p className="text-xs text-gray-500 capitalize leading-tight">{roleLabel(role)}</p>
                  </div>
                  <ChevronDown className={`hidden md:block w-4 h-4 text-gray-400 transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-gray-200/70 shadow-xl py-1.5 z-50 origin-top-right animate-menu-in">
                    <div className="px-4 py-2.5 border-b border-gray-100">
                      <p className="text-sm font-semibold text-gray-900">{profile?.first_name} {profile?.last_name}</p>
                      <p className="text-xs text-gray-500 capitalize">{roleLabel(role)}</p>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <User className="w-4 h-4 text-gray-400" /> View Profile
                    </Link>
                    <Link
                      to="/dashboard"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 text-gray-400" /> Dashboard
                    </Link>
                    <div className="border-t border-gray-100 my-1" />
                    <button
                      onClick={() => { handleLogout(); setProfileOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-700 hover:bg-red-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className={`flex-1 px-4 sm:px-6 lg:pl-4 lg:pr-8 pt-3 sm:pt-5 ${noTabs ? 'pb-4' : 'pb-28'} lg:pb-12`}><PageTransition><Outlet /></PageTransition></main>
        {!noTabs && <TabBar role={role} onMenu={() => setMobileOpen(true)} />}
      </div>
    </div>
  );
}
