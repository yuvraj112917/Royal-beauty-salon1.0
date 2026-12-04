import { ArrowRight } from 'lucide-react';
import { SALON_IMAGES } from '../data/salonData';
import { SalonImage } from './SalonImage';

interface HeroSectionProps {
  reviewCount: number;
  averageRating: string;
  onBookClick: () => void;
}

export function HeroSection({ reviewCount, averageRating, onBookClick }: HeroSectionProps) {
  return (
    <section id="top" className="border-b border-zinc-200 bg-[#FAFAFA]">
      <div className="max-w-[1200px] mx-auto px-6 pt-12 pb-10 md:pt-16 md:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left editorial column */}
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-5">
                SoHo, New York · Est. 2019
              </p>
              <h1
                className="font-display font-normal text-zinc-900 leading-[1.05] tracking-tight mb-6"
                style={{ fontSize: 'clamp(2.5rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Quiet luxury for hair, skin, and timeless rituals.
              </h1>
              <p className="text-base text-zinc-600 leading-relaxed max-w-md mb-8">
                Royal Beauty Salon pairs architectural precision cutting, ammonia-free botanical color, and restorative dermal care inside a serene sunlit studio.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <button
                type="button"
                onClick={onBookClick}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                <span>Reserve Your Visit</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <a
                href="#services"
                className="text-sm font-medium text-zinc-800 hover:text-zinc-950 border-b border-zinc-300 hover:border-zinc-900 py-1 transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                View Service Menu
              </a>
            </div>
          </div>

          {/* Right focal salon photography */}
          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[280px] lg:min-h-[440px] overflow-hidden bg-zinc-100 border border-zinc-200/80">
              <SalonImage
                src={SALON_IMAGES.hero}
                alt="Minimalist sunlit interior of Royal Beauty Salon with arched mirrors and travertine stone stations"
                className="w-full h-full lg:h-full object-cover object-center"
                fallbackLabel="Royal Beauty Salon Interior"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column studio essentials strip */}
        <div className="mt-10 pt-8 border-t border-zinc-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-zinc-500 mb-1">Studio Location</p>
            <p className="text-sm font-medium text-zinc-900">44 Mercer Row, SoHo</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Opening Hours</p>
            <p className="text-sm font-medium text-zinc-900 tabular-nums">Tue–Sun · 09:30–20:00</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Client Satisfaction</p>
            <p className="text-sm font-medium text-zinc-900 tabular-nums">
              {averageRating} / 5.0 · {reviewCount} Photo Reviews
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Formulation Standard</p>
            <p className="text-sm font-medium text-zinc-900">Botanical · Ammonia-Free</p>
          </div>
        </div>
      </div>
    </section>
  );
}
