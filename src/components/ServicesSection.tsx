import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  EDITORIAL_HIGHLIGHTS,
  SALON_SERVICES,
  SERVICE_CATEGORIES,
  SalonService,
  ServiceCategory,
} from '../data/salonData';
import { SalonImage } from './SalonImage';

interface ServicesSectionProps {
  onSelectServiceForBooking: (service: SalonService) => void;
}

export function ServicesSection({ onSelectServiceForBooking }: ServicesSectionProps) {
  const [activeCategory, setActiveCategory] = useState<'All' | ServiceCategory>('All');

  const filteredServices =
    activeCategory === 'All'
      ? SALON_SERVICES
      : SALON_SERVICES.filter((srv) => srv.category === activeCategory);

  return (
    <>
      {/* Editorial Atelier Showcase (3-column visual lookbook) */}
      <section id="atelier" className="py-16 md:py-24 border-b border-zinc-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-3">
                The Atelier
              </p>
              <h2
                className="font-display text-3xl md:text-4xl font-normal text-zinc-900 tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Signature Disciplines
              </h2>
            </div>
            <p className="text-sm text-zinc-600 max-w-md leading-relaxed">
              Every appointment begins with a quiet one-on-one diagnostic so your cut, color, or skin treatment adapts to how you actually live.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {EDITORIAL_HIGHLIGHTS.map((item) => (
              <article
                key={item.id}
                className="group flex flex-col justify-between bg-[#FAFAFA] border border-zinc-200/80 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100 border-b border-zinc-200/80">
                    <SalonImage
                      src={item.image}
                      alt={item.imageAlt}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                      fallbackLabel={item.title}
                    />
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2.5 tabular-nums">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.durationRange}</span>
                      <span aria-hidden="true">·</span>
                      <span>From ${item.startingPrice}</span>
                    </div>
                    <h3 className="font-display text-2xl font-normal text-zinc-900 mb-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-zinc-600 leading-relaxed">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const matched = SALON_SERVICES.find((s) => s.category === item.category);
                      if (matched) onSelectServiceForBooking(matched);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-zinc-900 hover:text-[#8C6D46] transition-colors duration-150 cursor-pointer"
                  >
                    <span>Book {item.category}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Complete Treatment Menu */}
      <section id="services" className="py-16 md:py-24 border-b border-zinc-200 bg-[#FAFAFA]">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-3">
                Service Menu
              </p>
              <h2
                className="font-display text-3xl md:text-4xl font-normal text-zinc-900 tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Transparent Treatments &amp; Pricing
              </h2>
            </div>

            {/* Interactive category filter controls */}
            <div
              role="tablist"
              aria-label="Filter treatments by category"
              className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-200/70 w-fit"
            >
              {(['All', ...SERVICE_CATEGORIES] as const).map((cat) => {
                const isSelected = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {cat === 'All' ? 'All Treatments' : cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-zinc-200 divide-y divide-zinc-200">
            {filteredServices.map((service, index) => {
              const numLabel = String(index + 1).padStart(2, '0');
              return (
                <div
                  key={service.id}
                  className="p-6 md:px-8 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-8 hover:bg-zinc-50/70 transition-colors duration-150"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1.5 tabular-nums">
                      <span>{numLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{service.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{service.specialistRole}</span>
                    </div>
                    <h3 className="text-base md:text-lg font-medium text-zinc-900 mb-1">
                      {service.name}
                    </h3>
                    <p className="text-sm text-zinc-600 leading-relaxed max-w-2xl">
                      {service.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-6 shrink-0 pt-2 md:pt-0">
                    <div className="text-left md:text-right tabular-nums">
                      <p className="text-base font-semibold text-zinc-900">${service.price}</p>
                      <p className="text-xs text-zinc-500">{service.durationMin} min</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectServiceForBooking(service)}
                      className="px-4 py-2.5 text-xs font-medium text-zinc-900 border border-zinc-300 bg-white hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                    >
                      Select &amp; Book
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
