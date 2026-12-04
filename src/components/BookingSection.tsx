import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Clock, LogOut, Trash2, User } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import {
  BLUEPRINT_CONSTRAINTS,
  BookedSlotRecord,
  BookingRecord,
  buildSlotId,
  SALON_SERVICES,
  SPECIALISTS,
  SalonService,
  TIME_SLOTS,
} from '../data/salonData';

interface BookingSectionProps {
  selectedServiceId: string;
  onSelectServiceId: (serviceId: string) => void;
  onOpenAuthModal: () => void;
}

interface DayOption {
  iso: string;
  weekdayShort: string;
  dayNum: string;
  monthShort: string;
  fullLabel: string;
}

function getUpcomingOpenDays(count = 10): DayOption[] {
  const days: DayOption[] = [];
  const cursor = new Date();
  cursor.setDate(cursor.getDate() + 1);

  while (days.length < count) {
    if (cursor.getDay() !== 1) {
      const iso = cursor.toISOString().split('T')[0];
      days.push({
        iso,
        weekdayShort: cursor.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: cursor.toLocaleDateString('en-US', { day: '2-digit' }),
        monthShort: cursor.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: cursor.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        }),
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function BookingSection({
  selectedServiceId,
  onSelectServiceId,
  onOpenAuthModal,
}: BookingSectionProps) {
  const { user, authReady, authBusy, authError, refreshUser, signOutUser } = useFirebaseAuth();
  const openDays = useMemo(() => getUpcomingOpenDays(10), []);

  const selectedService: SalonService = useMemo(
    () => SALON_SERVICES.find((s) => s.id === selectedServiceId) ?? SALON_SERVICES[0],
    [selectedServiceId]
  );

  const eligibleSpecialists = useMemo(
    () => SPECIALISTS.filter((sp) => sp.categories.includes(selectedService.category)),
    [selectedService.category]
  );

  const [selectedSpecialistId, setSelectedSpecialistId] = useState<string>(
    eligibleSpecialists[0]?.id ?? SPECIALISTS[0].id
  );
  const [selectedDateISO, setSelectedDateISO] = useState<string>(openDays[0].iso);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('11:00');

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [showManageList, setShowManageList] = useState(false);

  const [bookedSlots, setBookedSlots] = useState<BookedSlotRecord[]>([]);
  const [userBookings, setUserBookings] = useState<BookingRecord[]>([]);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Sync guest name & email defaults from signed-in Google profile without clobbering user input
  useEffect(() => {
    if (user) {
      setClientName((prev) => (prev.trim() === '' && user.displayName ? user.displayName : prev));
      setClientEmail((prev) => (prev.trim() === '' && user.email ? user.email : prev));
    }
  }, [user]);

  // Listen to public non-PII bookedSlots availability
  useEffect(() => {
    const slotsPath = 'bookedSlots';
    const minDateISO = openDays[0].iso;
    const q = query(collection(db, slotsPath), where('isBooked', '==', true));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: BookedSlotRecord[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              bookingId: String(data.bookingId || ''),
              userId: String(data.userId || ''),
              specialistId: String(data.specialistId || ''),
              dateISO: String(data.dateISO || ''),
              timeSlot: String(data.timeSlot || ''),
            };
          })
          .filter((slot) => slot.dateISO >= minDateISO);
        setBookedSlots(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, slotsPath);
      }
    );
    return () => unsubscribe();
  }, [openDays]);

  // Listen to signed-in user's private bookings strictly gated by userId
  useEffect(() => {
    if (!authReady || !user) {
      setUserBookings([]);
      return;
    }

    const bookingsPath = 'bookings';
    const q = query(collection(db, bookingsPath), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: BookingRecord[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const createdAtMs =
              data.createdAt && typeof data.createdAt.toMillis === 'function'
                ? data.createdAt.toMillis()
                : Date.now();
            return {
              id: docSnap.id,
              userId: String(data.userId || ''),
              slotId: String(data.slotId || ''),
              reference: String(data.reference || ''),
              serviceId: String(data.serviceId || ''),
              serviceName: String(data.serviceName || ''),
              category: data.category,
              price: Number(data.price || 0),
              durationMin: Number(data.durationMin || 60),
              specialistId: String(data.specialistId || ''),
              specialistName: String(data.specialistName || ''),
              dateISO: String(data.dateISO || ''),
              dateLabel: String(data.dateLabel || ''),
              timeSlot: String(data.timeSlot || ''),
              clientName: String(data.clientName || ''),
              clientEmail: String(data.clientEmail || ''),
              clientPhone: String(data.clientPhone || ''),
              notes: typeof data.notes === 'string' ? data.notes : undefined,
              status:
                data.status === 'approved' ||
                data.status === 'declined' ||
                data.status === 'cancelled'
                  ? data.status
                  : 'pending',
              createdAtMs,
            } as BookingRecord;
          })
          .filter((b) => b.status === 'pending' || b.status === 'approved')
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));

        setUserBookings(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, bookingsPath);
      }
    );
    return () => unsubscribe();
  }, [authReady, user]);

  useEffect(() => {
    const isStillEligible = eligibleSpecialists.some((sp) => sp.id === selectedSpecialistId);
    if (!isStillEligible && eligibleSpecialists.length > 0) {
      setSelectedSpecialistId(eligibleSpecialists[0].id);
    }
  }, [eligibleSpecialists, selectedSpecialistId]);

  const activeSpecialist =
    eligibleSpecialists.find((sp) => sp.id === selectedSpecialistId) ??
    eligibleSpecialists[0] ??
    SPECIALISTS[0];

  const activeDay = openDays.find((d) => d.iso === selectedDateISO) ?? openDays[0];

  const takenSlotsForDay = useMemo(() => {
    return new Set(
      bookedSlots
        .filter((s) => s.specialistId === activeSpecialist.id && s.dateISO === activeDay.iso)
        .map((s) => s.timeSlot)
    );
  }, [bookedSlots, activeSpecialist.id, activeDay.iso]);

  useEffect(() => {
    if (takenSlotsForDay.has(selectedTimeSlot)) {
      const nextAvailable = TIME_SLOTS.find((slot) => !takenSlotsForDay.has(slot));
      if (nextAvailable) setSelectedTimeSlot(nextAvailable);
    }
  }, [takenSlotsForDay, selectedTimeSlot]);

  const handleCancelBooking = async (booking: BookingRecord) => {
    if (!user) return;
    setCancellingId(booking.id);
    const batchPath = `bookings/${booking.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', booking.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      if (booking.slotId) {
        batch.delete(doc(db, 'bookedSlots', booking.slotId));
      }
      await batch.commit();
      if (confirmedBooking?.id === booking.id) {
        setConfirmedBooking(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, batchPath);
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = clientName.trim();
    const trimmedEmail = clientEmail.trim();
    const trimmedPhone = clientPhone.trim();
    const trimmedNotes = notes.trim();

    if (
      trimmedName.length < BLUEPRINT_CONSTRAINTS.clientNameMinLength ||
      trimmedName.length > BLUEPRINT_CONSTRAINTS.clientNameMaxLength
    ) {
      setFormError(
        `Please enter your full name (${BLUEPRINT_CONSTRAINTS.clientNameMinLength}–${BLUEPRINT_CONSTRAINTS.clientNameMaxLength} characters).`
      );
      return;
    }
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) ||
      trimmedEmail.length > BLUEPRINT_CONSTRAINTS.clientEmailMaxLength
    ) {
      setFormError('Please enter a valid email address for your confirmation receipt.');
      return;
    }
    if (
      trimmedPhone.length < BLUEPRINT_CONSTRAINTS.clientPhoneMinLength ||
      trimmedPhone.length > BLUEPRINT_CONSTRAINTS.clientPhoneMaxLength ||
      trimmedPhone.replace(/\D/g, '').length < 7
    ) {
      setFormError('Please enter a valid phone number so your stylist can reach you if needed.');
      return;
    }
    if (trimmedNotes.length > BLUEPRINT_CONSTRAINTS.notesMaxLength) {
      setFormError(
        `Consultation notes must be ${BLUEPRINT_CONSTRAINTS.notesMaxLength} characters or fewer.`
      );
      return;
    }
    if (takenSlotsForDay.has(selectedTimeSlot)) {
      setFormError('That time slot was just reserved. Please choose another available time.');
      return;
    }

    if (!user) {
      onOpenAuthModal();
      setFormError('Please log in or create an account to confirm your reservation.');
      return;
    }

    setSubmitting(true);
    let bookingId = '';
    try {
      const activeUser = auth.currentUser ?? user;
      await activeUser.reload();
      await activeUser.getIdToken(true);

      if (!activeUser.emailVerified) {
        await refreshUser();
        setSubmitting(false);
        onOpenAuthModal();
        setFormError('Please verify your email address before confirming your reservation.');
        return;
      }

      const slotId = buildSlotId(activeSpecialist.id, activeDay.iso, selectedTimeSlot);
      const slotSnapshot = await getDoc(doc(db, 'bookedSlots', slotId));
      if (slotSnapshot.exists()) {
        setSubmitting(false);
        setFormError('That time slot was just reserved. Please choose another available time.');
        return;
      }

      bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const reference = `RBS-${Math.floor(1000 + Math.random() * 9000)}`;

      const bookingDocPayload: Record<string, unknown> = {
        userId: activeUser.uid,
        slotId,
        reference,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        category: selectedService.category,
        price: selectedService.price,
        durationMin: selectedService.durationMin,
        specialistId: activeSpecialist.id,
        specialistName: activeSpecialist.name,
        dateISO: activeDay.iso,
        dateLabel: activeDay.fullLabel,
        timeSlot: selectedTimeSlot,
        clientName: trimmedName,
        clientEmail: trimmedEmail,
        clientPhone: trimmedPhone,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (trimmedNotes.length > 0) {
        bookingDocPayload.notes = trimmedNotes;
      }

      const slotDocPayload = {
        bookingId,
        userId: activeUser.uid,
        specialistId: activeSpecialist.id,
        dateISO: activeDay.iso,
        timeSlot: selectedTimeSlot,
        isBooked: true,
        createdAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'bookings', bookingId), bookingDocPayload);
      batch.set(doc(db, 'bookedSlots', slotId), slotDocPayload);
      await batch.commit();

      const localConfirmed: BookingRecord = {
        id: bookingId,
        userId: activeUser.uid,
        slotId,
        reference,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        category: selectedService.category,
        price: selectedService.price,
        durationMin: selectedService.durationMin,
        specialistId: activeSpecialist.id,
        specialistName: activeSpecialist.name,
        dateISO: activeDay.iso,
        dateLabel: activeDay.fullLabel,
        timeSlot: selectedTimeSlot,
        clientName: trimmedName,
        clientEmail: trimmedEmail,
        clientPhone: trimmedPhone,
        notes: trimmedNotes || undefined,
        status: 'pending',
      };

      setConfirmedBooking(localConfirmed);
      setNotes('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        bookingId ? `bookings/${bookingId}` : 'bookings'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="booking" className="py-16 md:py-24 border-b border-zinc-200 bg-white">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-3">
              Online Booking
            </p>
            <h2
              className="font-display text-3xl md:text-4xl font-normal text-zinc-900 tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Reserve Your Appointment
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user ? (
              <>
                {userBookings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowManageList((prev) => !prev)}
                    className="text-xs font-medium text-zinc-800 hover:text-zinc-950 border border-zinc-300 px-4 py-2.5 bg-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                  >
                    {showManageList
                      ? 'Hide Upcoming Visits'
                      : `Upcoming Visits (${userBookings.length})`}
                  </button>
                )}
                <div className="flex items-center gap-3 text-xs text-zinc-600 border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2">
                  <span className="truncate max-w-[180px]">
                    {user.displayName || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 text-zinc-800 hover:text-zinc-950 font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                disabled={authBusy || !authReady}
                className="text-xs font-medium text-zinc-800 hover:text-zinc-950 border border-zinc-300 px-4 py-2.5 bg-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In / Create Account
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div role="alert" className="mb-8 p-4 text-xs text-red-900 bg-red-50 border border-red-200">
            Error: {authError}
          </div>
        )}

        {/* Upcoming Visits Drawer Panel */}
        {showManageList && userBookings.length > 0 && (
          <div className="mb-10 bg-[#FAFAFA] border border-zinc-200 p-6 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h3 className="font-display text-2xl text-zinc-900">Your Scheduled Appointments</h3>
              <span className="text-xs text-zinc-500 tabular-nums">
                {userBookings.length} active {userBookings.length === 1 ? 'reservation' : 'reservations'}
              </span>
            </div>
            <div className="divide-y divide-zinc-200 border-t border-zinc-200">
              {userBookings.map((b) => (
                <div
                  key={b.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mb-1 tabular-nums">
                      <span className="font-medium text-zinc-800">{b.reference}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.timeSlot}</span>
                      <span aria-hidden="true">·</span>
                      <span className={b.status === 'approved' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                        {b.status === 'approved' ? 'Approved' : 'Pending Approval'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-zinc-900">
                      {b.serviceName} with {b.specialistName}
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5 tabular-nums">
                      Guest: {b.clientName} · {b.durationMin} min · ${b.price}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={cancellingId === b.id}
                    onClick={() => void handleCancelBooking(b)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-red-700 border border-zinc-300 hover:border-red-300 px-3.5 py-2 bg-white transition-colors self-start sm:self-center cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{cancellingId === b.id ? 'Cancelling...' : 'Cancel Visit'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {confirmedBooking ? (
          <div className="bg-[#FAFAFA] border border-zinc-200 p-8 md:p-12 max-w-3xl">
            <div className="flex items-center gap-3 text-zinc-900 mb-4">
              <span className="inline-flex items-center justify-center w-8 h-8 bg-zinc-900 text-white">
                <Check className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-medium tracking-widest uppercase text-[#8C6D46]">
                Request Received · Pending Approval
              </span>
            </div>

            <h3 className="font-display text-3xl text-zinc-900 mb-3">
              Thank you, {confirmedBooking.clientName}.
            </h3>
            <p className="text-sm text-zinc-600 mb-8 leading-relaxed">
              Your reservation request{' '}
              <strong className="font-semibold text-zinc-900 tabular-nums">
                {confirmedBooking.reference}
              </strong>{' '}
              has been submitted for {confirmedBooking.clientEmail}. Our studio team will approve it shortly.
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-y border-zinc-200 mb-8 text-sm">
              <div>
                <dt className="text-xs text-zinc-500 mb-1">Treatment</dt>
                <dd className="font-medium text-zinc-900">{confirmedBooking.serviceName}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500 mb-1">Specialist</dt>
                <dd className="font-medium text-zinc-900">{confirmedBooking.specialistName}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500 mb-1">Date &amp; Arrival Time</dt>
                <dd className="font-medium text-zinc-900 tabular-nums">
                  {confirmedBooking.dateLabel} at {confirmedBooking.timeSlot}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500 mb-1">Duration &amp; Total</dt>
                <dd className="font-medium text-zinc-900 tabular-nums">
                  {confirmedBooking.durationMin} min · ${confirmedBooking.price}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setConfirmedBooking(null)}
                className="px-6 py-3 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Book Another Appointment
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedBooking(null);
                  setShowManageList(true);
                }}
                className="px-6 py-3 text-xs font-medium text-zinc-800 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer"
              >
                View Upcoming Visits
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Selection Steps */}
            <div className="lg:col-span-7 space-y-10">
              {/* Step 01: Select Treatment */}
              <div>
                <div className="flex items-baseline justify-between mb-4">
                  <label htmlFor="booking-service-select" className="text-base font-medium text-zinc-900">
                    01. Select Treatment
                  </label>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {SALON_SERVICES.length} treatments
                  </span>
                </div>
                <select
                  id="booking-service-select"
                  value={selectedService.id}
                  onChange={(e) => onSelectServiceId(e.target.value)}
                  className="w-full px-4 py-3.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none transition-colors"
                >
                  {SALON_SERVICES.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.category} — {srv.name} ({srv.durationMin} min · ${srv.price})
                    </option>
                  ))}
                </select>
                <p className="mt-2.5 text-xs text-zinc-600 leading-relaxed">
                  {selectedService.description}
                </p>
              </div>

              {/* Step 02: Specialist */}
              <div className="pt-8 border-t border-zinc-200">
                <p className="text-base font-medium text-zinc-900 mb-4">02. Choose Specialist</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {eligibleSpecialists.map((specialist) => {
                    const isSelected = specialist.id === activeSpecialist.id;
                    return (
                      <button
                        key={specialist.id}
                        type="button"
                        onClick={() => setSelectedSpecialistId(specialist.id)}
                        className={`text-left p-4 border transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'border-zinc-900 bg-[#FAFAFA]'
                            : 'border-zinc-200 bg-white hover:border-zinc-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm font-medium text-zinc-900">
                            {specialist.name}
                          </span>
                          <span className="text-xs text-zinc-500 tabular-nums">
                            {specialist.experienceYears} yrs exp.
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600">{specialist.role}</p>
                        <p className="text-xs text-zinc-500 mt-1">{specialist.specialty}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 03: Date & Time */}
              <div className="pt-8 border-t border-zinc-200">
                <p className="text-base font-medium text-zinc-900 mb-4">03. Date &amp; Time</p>

                <div className="grid grid-cols-5 sm:grid-cols-5 gap-2 mb-6">
                  {openDays.map((day) => {
                    const isSelected = day.iso === activeDay.iso;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => setSelectedDateISO(day.iso)}
                        className={`py-2.5 px-2 text-center border transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        <span className={`block text-[11px] ${isSelected ? 'text-zinc-300' : 'text-zinc-500'}`}>
                          {day.weekdayShort}
                        </span>
                        <span className="block text-sm font-medium tabular-nums mt-0.5">
                          {day.monthShort} {day.dayNum}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  {TIME_SLOTS.map((slot) => {
                    const isBooked = takenSlotsForDay.has(slot);
                    const isSelected = slot === selectedTimeSlot && !isBooked;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isBooked}
                        onClick={() => setSelectedTimeSlot(slot)}
                        className={`px-4 py-2.5 text-xs font-medium border tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 ${
                          isBooked
                            ? 'bg-zinc-100 text-zinc-400 border-zinc-200 cursor-not-allowed line-through'
                            : isSelected
                              ? 'bg-zinc-900 text-white border-zinc-900 cursor-pointer'
                              : 'bg-white text-zinc-800 border-zinc-200 hover:border-zinc-500 cursor-pointer'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 04: Guest Details */}
              <div className="pt-8 border-t border-zinc-200">
                <p className="text-base font-medium text-zinc-900 mb-4">04. Guest Information</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label htmlFor="guest-name" className="block text-xs text-zinc-600 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="guest-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.clientNameMaxLength}
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Clara Beaumont"
                      className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="guest-phone" className="block text-xs text-zinc-600 mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      id="guest-phone"
                      type="tel"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.clientPhoneMaxLength}
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="(212) 555-0194"
                      className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label htmlFor="guest-email" className="block text-xs text-zinc-600 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="guest-email"
                    type="email"
                    required
                    maxLength={BLUEPRINT_CONSTRAINTS.clientEmailMaxLength}
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="clara@example.com"
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="guest-notes" className="block text-xs text-zinc-600 mb-1.5">
                    Consultation Notes (Optional)
                  </label>
                  <textarea
                    id="guest-notes"
                    rows={2}
                    maxLength={BLUEPRINT_CONSTRAINTS.notesMaxLength}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Hair texture goals, skin sensitivities, or beverage preference..."
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Right Sticky Summary */}
            <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-[#FAFAFA] border border-zinc-200 p-6 md:p-8">
              <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-2">
                Booking Summary
              </p>
              <h3 className="font-display text-2xl text-zinc-900 mb-6">
                {selectedService.name}
              </h3>

              <div className="space-y-4 py-5 border-y border-zinc-200 text-sm">
                <div className="flex items-start gap-3">
                  <User className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-zinc-500">Specialist</p>
                    <p className="font-medium text-zinc-900">
                      {activeSpecialist.name} · {activeSpecialist.role}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-zinc-500">Date &amp; Time</p>
                    <p className="font-medium text-zinc-900 tabular-nums">
                      {activeDay.fullLabel} at {selectedTimeSlot}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-zinc-500">Estimated Session</p>
                    <p className="font-medium text-zinc-900 tabular-nums">
                      {selectedService.durationMin} minutes
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-baseline justify-between py-5">
                <span className="text-sm text-zinc-600">Total Studio Fee</span>
                <span className="font-display text-3xl text-zinc-900 tabular-nums">
                  ${selectedService.price}
                </span>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-4 p-3.5 text-xs text-red-900 bg-red-50 border border-red-200"
                >
                  Error: {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || authBusy}
                className="w-full py-3.5 px-6 text-sm font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                {submitting
                  ? 'Saving Reservation...'
                  : user
                    ? 'Confirm Appointment'
                    : 'Sign In or Create Account to Book'}
              </button>

              <p className="mt-4 text-xs text-zinc-500 leading-relaxed">
                Pay in studio after your service. Complimentary rescheduling or cancellation up to 24 hours before arrival.
              </p>
            </aside>
          </form>
        )}
      </div>
    </section>
  );
}
