interface FooterProps {
  onOpenAdmin: () => void;
}

export function Footer({ onOpenAdmin }: FooterProps) {
  return (
    <footer className="bg-white py-14 md:py-16">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-zinc-200">
          <div className="md:col-span-5">
            <a href="#top" className="font-display text-2xl font-semibold text-zinc-900">
              Royal Beauty Salon
            </a>
            <p className="mt-3 text-sm text-zinc-600 leading-relaxed max-w-sm">
              Minimalist hair, skin, bridal, and nail atelier dedicated to calm hospitality and healthy, low-maintenance craftsmanship.
            </p>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-medium tracking-widest uppercase text-zinc-500 mb-3">
              Navigation
            </p>
            <ul className="space-y-2 text-sm text-zinc-700">
              <li>
                <a href="#atelier" className="hover:text-zinc-950 transition-colors">
                  Atelier Disciplines
                </a>
              </li>
              <li>
                <a href="#services" className="hover:text-zinc-950 transition-colors">
                  Service Menu
                </a>
              </li>
              <li>
                <a href="#reviews" className="hover:text-zinc-950 transition-colors">
                  Client Photo Reviews
                </a>
              </li>
              <li>
                <a href="#booking" className="hover:text-zinc-950 transition-colors">
                  Online Booking
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="hover:text-zinc-950 transition-colors cursor-pointer"
                >
                  Admin Portal
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <p className="text-xs font-medium tracking-widest uppercase text-zinc-500 mb-3">
              Studio &amp; Hours
            </p>
            <address className="not-italic text-sm text-zinc-700 space-y-1.5 tabular-nums">
              <p>44 Mercer Row, SoHo, New York, NY 10013</p>
              <p>Tuesday – Sunday · 09:30 – 20:00</p>
              <p>Closed Mondays</p>
              <p className="pt-1 text-zinc-900 font-medium">
                concierge@royalbeautysalon.studio · (212) 555-0182
              </p>
            </address>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} Royal Beauty Salon. All rights reserved.</p>
          <p>44 Mercer Row · New York</p>
        </div>
      </div>
    </footer>
  );
}
