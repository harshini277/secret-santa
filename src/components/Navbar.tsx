import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Gift, LogOut, Menu, X, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, authMode, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-[#B91C2C]' : 'text-[#5F5456] hover:text-[#781D2D]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8E1D7]/80 bg-[#FFFFFF]/92 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to={user ? '/dashboard' : '/'}
          className="group flex items-center gap-2.5"
          onClick={() => setMenuOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1] shadow-sm transition group-hover:scale-105">
            <Gift className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base font-bold tracking-tight text-[#781D2D] sm:text-[17px]">
              SECRET SANTA, <span className="text-[#B91C2C]">SORTED</span>
            </span>
            {authMode === 'local' && (
              <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#245B45]">
                Local Dev Mode
              </span>
            )}
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex">
          {!user ? (
            <>
              <a href="/#home" className="text-sm font-medium text-[#5F5456] transition hover:text-[#781D2D]">
                Home
              </a>
              <a
                href="/#how-it-works"
                className="text-sm font-medium text-[#5F5456] transition hover:text-[#781D2D]"
              >
                How It Works
              </a>
              <a
                href="/#features"
                className="text-sm font-medium text-[#5F5456] transition hover:text-[#781D2D]"
              >
                Features
              </a>
              <Link
                to="/login"
                className="text-sm font-semibold text-[#781D2D] transition hover:text-[#B91C2C]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-full bg-[#B91C2C] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9F1624] hover:shadow-md"
              >
                Get Started
              </Link>
            </>
          ) : (
            <>
              <NavLink to="/dashboard" className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/events/new" className={navLinkClass}>
                Create Event
              </NavLink>
              <NavLink to="/events/join" className={navLinkClass}>
                Join Event
              </NavLink>
              <NavLink to="/wishlist" className={navLinkClass}>
                My Wishlist
              </NavLink>
              <div className="h-5 w-px bg-[#E8E1D7]" />
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 rounded-full border border-[#E8E1D7] bg-[#F8F6F3] px-3 py-1.5 text-sm font-medium text-[#1F1A1B] transition hover:border-[#D6B36A]"
              >
                <User className="h-3.5 w-3.5 text-[#781D2D]" />
                <span className="max-w-[120px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-[#5F5456] transition hover:bg-[#B91C2C]/8 hover:text-[#B91C2C]"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </>
          )}
        </nav>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle navigation menu"
          className="rounded-xl border border-[#E8E1D7] p-2 text-[#781D2D] md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="border-t border-[#E8E1D7] bg-white px-4 pb-5 pt-3 md:hidden">
          <div className="flex flex-col gap-3">
            {!user ? (
              <>
                <a
                  href="/#home"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Home
                </a>
                <a
                  href="/#how-it-works"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  How It Works
                </a>
                <a
                  href="/#features"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Features
                </a>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl border border-[#E8E1D7] px-4 py-2.5 text-center text-sm font-semibold text-[#781D2D]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-full bg-[#B91C2C] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Get Started
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Dashboard
                </Link>
                <Link
                  to="/events/new"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Create Event
                </Link>
                <Link
                  to="/events/join"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Join Event
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  My Wishlist
                </Link>
                <Link
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#1F1A1B] hover:bg-[#F8F6F3]"
                >
                  Profile ({user.name})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex items-center justify-center gap-2 rounded-full border border-[#B91C2C]/30 px-4 py-2.5 text-sm font-semibold text-[#B91C2C]"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
