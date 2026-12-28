import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import PageTransition from './PageTransition';
import Navbar from './Navbar';
import MobileMenu from './MobileMenu';
import ContourArt from '../landing/ContourArt';
import { useAuth } from '../../context/AuthContext';

export default function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar onMenuToggle={() => setMenuOpen(!menuOpen)} menuOpen={menuOpen} />
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <PageTransition>
        <Outlet />
      </PageTransition>
      <Footer />
    </div>
  );
}

function Footer() {
  const { isAuthenticated } = useAuth();
  const links = [
    ['/marketplace', 'Marketplace'],
    ['/establishments', 'Establishments'],
    ['/forum', 'Forum'],
    ...(isAuthenticated
      ? [['/orders', 'My orders'], ['/dashboard', 'Dashboard']]
      : [['/login', 'Log in'], ['/register', 'Create an account']]),
  ];

  return (
    // The map lines draw themselves as the footer scrolls into view
    <footer className="scroll-draw relative overflow-hidden bg-primary-500 text-primary-950">
      <ContourArt className="absolute -right-[30rem] -bottom-72 sm:-right-64 sm:-bottom-64 w-[760px] h-[760px] opacity-60 pointer-events-none" />
      <div className="relative max-w-[84rem] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid sm:grid-cols-[1fr_auto] gap-12 sm:gap-24 lg:pr-[24rem]">
        <div>
          <p className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">GreenPlace</p>
          <p className="mt-3 text-lg max-w-sm">Waste management, recycling and local shopping for Metro Cebu.</p>
          <p className="mt-8 sm:mt-16 text-sm">&copy; {new Date().getFullYear()} GreenPlace</p>
        </div>
        <nav aria-label="Footer">
          <ul className="text-lg font-medium">
            {links.map(([to, label]) => (
              <li key={to}><Link to={to} className="inline-block py-1.5 hover:underline underline-offset-4 decoration-2">{label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
