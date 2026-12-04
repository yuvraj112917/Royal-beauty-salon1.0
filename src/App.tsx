/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { INITIAL_REVIEWS, SALON_SERVICES, SalonService } from './data/salonData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider } from './components/FirebaseProvider';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ServicesSection } from './components/ServicesSection';
import { ReviewsSection } from './components/ReviewsSection';
import { BookingSection } from './components/BookingSection';
import { AuthModal } from './components/AuthModal';
import { AdminPanel } from './components/AdminPanel';
import { Footer } from './components/Footer';

export default function App() {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(SALON_SERVICES[0].id);
  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.hash === '#admin'
  );
  const [reviewStats, setReviewStats] = useState<{ count: number; average: string }>({
    count: INITIAL_REVIEWS.length,
    average: '5.0',
  });

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#admin') {
        setAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const scrollToBooking = () => {
    const target = document.getElementById('booking');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectServiceForBooking = (service: SalonService) => {
    setSelectedServiceId(service.id);
    scrollToBooking();
  };

  const handleReviewsStatsChange = useCallback(
    (stats: { count: number; average: string }) => {
      setReviewStats(stats);
    },
    []
  );

  const openAdminPanel = () => {
    setAdminOpen(true);
    if (window.location.hash !== '#admin') {
      window.history.replaceState(null, '', '#admin');
    }
  };

  const closeAdminPanel = () => {
    setAdminOpen(false);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', '#top');
    }
  };

  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-zinc-900">
          <Navbar
            onBookClick={scrollToBooking}
            onAccountClick={() => setAuthOpen(true)}
          />

          <main className="flex-1">
            <HeroSection
              reviewCount={reviewStats.count}
              averageRating={reviewStats.average}
              onBookClick={scrollToBooking}
            />

            <ServicesSection onSelectServiceForBooking={handleSelectServiceForBooking} />

            <ReviewsSection
              onReviewsStatsChange={handleReviewsStatsChange}
              onOpenAuthModal={() => setAuthOpen(true)}
            />

            <BookingSection
              selectedServiceId={selectedServiceId}
              onSelectServiceId={setSelectedServiceId}
              onOpenAuthModal={() => setAuthOpen(true)}
            />
          </main>

          <Footer onOpenAdmin={openAdminPanel} />

          <AuthModal
            isOpen={authOpen}
            onClose={() => setAuthOpen(false)}
            onOpenAdmin={openAdminPanel}
          />

          <AdminPanel isOpen={adminOpen} onClose={closeAdminPanel} />
        </div>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
