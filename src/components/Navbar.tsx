import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Mail, Menu, User, X } from 'lucide-react';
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
    `rounded-full px-3 py-1.5 text-sm font-semibold transition ${
      isActive
        ? 'bg-[#0F2E28] text-[#FAF6EC]'
        : 'text-[#31443F] hover:bg-[#E4D5BA]/45 hover:text-[#0F2E28]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#0F2E28]/15 bg-[#FAF6EC]/94 backdrop-blur-md">
      {/* Subtle Nordic airmail postal edge */}
      <div className="airmail-trim h-1.5 w-full opacity-90" />

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to={user ? '/dashboard' : '/'}
          className="group flex items-center gap-3"
          onClick={() => setMenuOpen(false)}
        >
          <span className="wax-seal flex h-10 w-10 items-center justify-center text-[#FAF6EC] transition group-hover:-rotate-6">
            <Mail className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base font-extrabold tracking-tight text-[#0F2E28] sm:text-[17px]">
              Secret Santa,{' '}
              <span className="font-editorial text-xl font-normal italic text-[#B1202F]">
                Sorted
              </span>
            </span>
            <span className="mt-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#50605B]">
              {authMode === 'local' ? 'LOCAL POST · DEMO MODE' : 'NORTH POLE EXPRESS'}
            </span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-2 md:flex">
          {!user ? (
            <>
              <a
                href="/#how-it-works"
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#31443F] transition hover:bg-[#E4D5BA]/45 hover:text-[#0F2E28]"
              >
                How It Works
              </a>
              <a
                href="/#features"
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#31443F] transition hover:bg-[#E4D5BA]/45 hover:text-[#0F2E28]"
              >
                Crafted Features
              </a>
              <Link
                to="/login"
                className="ml-2 rounded-full border border-[#0F2E28]/20 px-4 py-2 text-sm font-semibold text-[#0F2E28] transition hover:border-[#0F2E28] hover:bg-white"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-full border border-[#821420] bg-[#B1202F] px-5 py-2 text-sm font-bold text-[#FAF6EC] shadow-[2px_3px_0_#0F2E28] transition hover:-translate-y-0.5 hover:shadow-[3px_4px_0_#0F2E28]"
              >
                Open Post Box
              </Link>
            </>
          ) : (
            <>
              <NavLink to="/dashboard" className={navLinkClass}>
                Post Office
              </NavLink>
              <NavLink to="/events/new" className={navLinkClass}>
                New Exchange
              </NavLink>
              <NavLink to="/events/join" className={navLinkClass}>
                Join Code
              </NavLink>
              <NavLink to="/wishlist" className={navLinkClass}>
                Wishlist
              </NavLink>
              <div className="mx-1.5 h-5 w-px bg-[#0F2E28]/15" />
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 rounded-full border border-[#0F2E28]/20 bg-[#F5EFE2] px-3 py-1.5 text-xs font-bold text-[#0F2E28] transition hover:border-[#B1202F]"
              >
                <User className="h-3.5 w-3.5 text-[#B1202F]" />
                <span className="max-w-[115px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#50605B] transition hover:bg-[#B1202F]/10 hover:text-[#B1202F]"
              >
                <LogOut className="h-3.5 w-3.5" />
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
          className="rounded-xl border border-[#0F2E28]/20 bg-[#F5EFE2] p-2 text-[#0F2E28] md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {menuOpen && (
        <div className="border-t border-[#0F2E28]/12 bg-[#FAF6EC] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {!user ? (
              <>
                <a
                  href="/#how-it-works"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-semibold text-[#0F2E28] hover:bg-[#E4D5BA]/40"
                >
                  How It Works
                </a>
                <a
                  href="/#features"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-semibold text-[#0F2E28] hover:bg-[#E4D5BA]/40"
                >
                  Crafted Features
                </a>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl border border-[#0F2E28]/20 px-4 py-2.5 text-center text-sm font-semibold text-[#0F2E28]"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl bg-[#B1202F] px-4 py-2.5 text-center text-sm font-bold text-white shadow-[2px_3px_0_#0F2E28]"
                >
                  Open Post Box
                </Link>
              </>
            ) : (
              <>
                <NavLink to="/dashboard" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  Post Office
                </NavLink>
                <NavLink to="/events/new" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  New Exchange
                </NavLink>
                <NavLink to="/events/join" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  Join Code
                </NavLink>
                <NavLink to="/wishlist" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  Wishlist
                </NavLink>
                <NavLink to="/profile" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                  Profile ({user.name})
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 rounded-xl border border-[#B1202F]/30 px-4 py-2 text-sm font-semibold text-[#B1202F]"
                >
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
