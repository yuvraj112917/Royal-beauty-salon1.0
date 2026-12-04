import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useFirebaseAuth } from './FirebaseProvider';

interface NavbarProps {
  onBookClick: () => void;
  onAccountClick: () => void;
}

export function Navbar({ onBookClick, onAccountClick }: NavbarProps) {
  const { user } = useFirebaseAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'Services', href: '#services' },
    { label: 'Atelier', href: '#atelier' },
    { label: 'Reviews', href: '#reviews' },
    { label: 'Booking', href: '#booking' },
  ];

  const accountLabel = user
    ? (user.displayName?.split(' ')[0] || 'Account')
    : 'Account';

  return (
    <header className="sticky top-0 z-40 bg-[#FAFAFA]/95 backdrop-blur-sm border-b border-zinc-200/80">
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="font-display text-xl md:text-2xl font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
        >
          Royal Beauty Salon
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-zinc-900 transition-colors duration-150 py-1 border-b border-transparent hover:border-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onAccountClick}
            className="hover:text-zinc-900 transition-colors duration-150 py-1 border-b border-transparent hover:border-zinc-900 whitespace-nowrap shrink-0 max-w-[110px] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
          >
            {accountLabel}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBookClick}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium tracking-wide text-white bg-zinc-900 hover:bg-zinc-800 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            Book Appointment
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-zinc-800 hover:text-zinc-900 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-zinc-200 bg-[#FAFAFA] px-6 py-4 space-y-3">
          <nav aria-label="Mobile" className="flex flex-col space-y-2">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="py-2 text-sm font-medium text-zinc-700 hover:text-zinc-900 transition-colors"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onAccountClick();
              }}
              className="py-2 text-left text-sm font-medium text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
            >
              {user ? `Account (${accountLabel})` : 'Sign In / Create Account'}
            </button>
          </nav>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onBookClick();
            }}
            className="w-full py-3 px-4 text-sm font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Book Appointment
          </button>
        </div>
      )}
    </header>
  );
}
