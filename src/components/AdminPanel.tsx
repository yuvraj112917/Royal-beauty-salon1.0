import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import {
  BookedSlotRecord,
  BookingRecord,
  BookingStatus,
  ClientReview,
  INITIAL_REVIEWS,
  SALON_SERVICES,
  SPECIALISTS,
  ServiceCategory,
} from '../data/salonData';
import { SalonImage } from './SalonImage';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const ADMIN_EMAIL = 'yuvrajmaurya1129@gmail.com';

type AdminStatusMode = 'loading' | 'unclaimed' | 'claimed' | 'env';
type AdminSection =
  | 'all'
  | 'overview'
  | 'appointments'
  | 'clients'
  | 'slots'
  | 'reviews'
  | 'catalog';

interface ClientSummaryRow {
  key: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  totalBookings: number;
  pendingCount: number;
  approvedCount: number;
  closedCount: number;
  approvedSpend: number;
  latestDateISO: string;
  latestService: string;
}

interface AdminReviewRow extends ClientReview {
  source: 'Live Client' | 'Studio Archive';
}

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminPanel({ isOpen, onClose }: AdminPanelProps) {
  const {
    user,
    authReady,
    authBusy,
    signInWithGoogle,
    sendVerificationEmail,
    refreshUser,
    signOutUser,
  } = useFirebaseAuth();

  const [statusMode, setStatusMode] = useState<AdminStatusMode>('loading');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AdminSection>('all');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookedSlots, setBookedSlots] = useState<BookedSlotRecord[]>([]);
  const [cloudReviews, setCloudReviews] = useState<ClientReview[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [previewReview, setPreviewReview] = useState<AdminReviewRow | null>(null);

  const isAuthorizedAdminAccount = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );
  const isUnverifiedAdminEmail = Boolean(
    user && !user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );

  // Check server passcode status whenever AdminPanel opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const res = await fetch('/api/admin/status');
        if (!res.ok) throw new Error('Unable to reach admin verification service.');
        const data = (await res.json()) as { mode?: AdminStatusMode };
        if (!cancelled) {
          setStatusMode(data.mode || 'claimed');
        }
      } catch (err) {
        if (!cancelled) {
          setGateError(err instanceof Error ? err.message : 'Unable to check admin status.');
          setStatusMode('claimed');
        }
      }
    };

    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Pre-fill admin email if already signed into that account
  useEffect(() => {
    if (isOpen && user?.email?.toLowerCase() === ADMIN_EMAIL && adminEmailInput === '') {
      setAdminEmailInput(user.email);
    }
  }, [isOpen, user, adminEmailInput]);

  // Verify existing in-memory token if panel re-opens
  useEffect(() => {
    if (!isOpen || !adminToken) return;
    let cancelled = false;
    const verify = async () => {
      try {
        const res = await fetch('/api/admin/verify', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (!res.ok && !cancelled) {
          setAdminToken(null);
        }
      } catch {
        if (!cancelled) setAdminToken(null);
      }
    };
    void verify();
    return () => {
      cancelled = true;
    };
  }, [isOpen, adminToken]);

  // Subscribe to bookings, bookedSlots, and reviews once verified
  useEffect(() => {
    if (!isOpen || !adminToken || !authReady || !isAuthorizedAdminAccount) {
      setBookings([]);
      setBookedSlots([]);
      setCloudReviews([]);
      return;
    }

    setLoadingBookings(true);
    const bookingsPath = 'bookings';
    const unsubBookings = onSnapshot(
      query(collection(db, bookingsPath)),
      (snapshot) => {
        const items: BookingRecord[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const createdAtMs =
              data.createdAt && typeof data.createdAt.toMillis === 'function'
                ? data.createdAt.toMillis()
                : 0;
            return {
              id: docSnap.id,
              userId: String(data.userId || ''),
              slotId: String(data.slotId || ''),
              reference: String(data.reference || ''),
              serviceId: String(data.serviceId || ''),
              serviceName: String(data.serviceName || ''),
              category: data.category as ServiceCategory,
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
          .sort((a, b) => {
            if (a.status === 'pending' && b.status !== 'pending') return -1;
            if (a.status !== 'pending' && b.status === 'pending') return 1;
            return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
          });

        setBookings(items);
        setLoadingBookings(false);
      },
      (error) => {
        setLoadingBookings(false);
        handleFirestoreError(error, OperationType.LIST, bookingsPath);
      }
    );

    setLoadingSlots(true);
    const slotsPath = 'bookedSlots';
    const unsubSlots = onSnapshot(
      query(collection(db, slotsPath), where('isBooked', '==', true)),
      (snapshot) => {
        const slots: BookedSlotRecord[] = snapshot.docs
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
          .sort((a, b) => `${a.dateISO} ${a.timeSlot}`.localeCompare(`${b.dateISO} ${b.timeSlot}`));
        setBookedSlots(slots);
        setLoadingSlots(false);
      },
      (error) => {
        setLoadingSlots(false);
        handleFirestoreError(error, OperationType.LIST, slotsPath);
      }
    );

    setLoadingReviews(true);
    const reviewsPath = 'reviews';
    const unsubReviews = onSnapshot(
      query(collection(db, reviewsPath), where('verified', '==', true)),
      (snapshot) => {
        const revs: ClientReview[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const createdAtMs =
              data.createdAt && typeof data.createdAt.toMillis === 'function'
                ? data.createdAt.toMillis()
                : 0;
            return {
              id: docSnap.id,
              authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
              author: String(data.author || ''),
              serviceName: String(data.serviceName || ''),
              category: data.category as ServiceCategory,
              stylistName: String(data.stylistName || ''),
              rating: Number(data.rating || 5),
              dateLabel: String(data.dateLabel || ''),
              comment: String(data.comment || ''),
              photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
              photoAlt: typeof data.photoAlt === 'string' ? data.photoAlt : undefined,
              verified: Boolean(data.verified),
              createdAtMs,
            };
          })
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setCloudReviews(revs);
        setLoadingReviews(false);
      },
      (error) => {
        setLoadingReviews(false);
        handleFirestoreError(error, OperationType.LIST, reviewsPath);
      }
    );

    return () => {
      unsubBookings();
      unsubSlots();
      unsubReviews();
    };
  }, [isOpen, adminToken, authReady, isAuthorizedAdminAccount]);

  const stats = useMemo(() => {
    const pending = bookings.filter((b) => b.status === 'pending').length;
    const approved = bookings.filter((b) => b.status === 'approved').length;
    const declined = bookings.filter((b) => b.status === 'declined').length;
    const cancelled = bookings.filter((b) => b.status === 'cancelled').length;
    const revenue = bookings
      .filter((b) => b.status === 'approved')
      .reduce((acc, b) => acc + b.price, 0);
    const pendingRevenue = bookings
      .filter((b) => b.status === 'pending')
      .reduce((acc, b) => acc + b.price, 0);
    return { pending, approved, declined, cancelled, revenue, pendingRevenue };
  }, [bookings]);

  const allReviews = useMemo<AdminReviewRow[]>(() => {
    const live: AdminReviewRow[] = cloudReviews.map((r) => ({ ...r, source: 'Live Client' }));
    const archive: AdminReviewRow[] = INITIAL_REVIEWS.map((r) => ({ ...r, source: 'Studio Archive' }));
    return [...live, ...archive];
  }, [cloudReviews]);

  const averageRating = useMemo(() => {
    if (allReviews.length === 0) return '5.0';
    const sum = allReviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / allReviews.length).toFixed(1);
  }, [allReviews]);

  const clientsDirectory = useMemo<ClientSummaryRow[]>(() => {
    const map = new Map<string, ClientSummaryRow>();
    for (const b of bookings) {
      const key = (b.clientEmail || b.userId || b.clientName).toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          clientName: b.clientName,
          clientEmail: b.clientEmail,
          clientPhone: b.clientPhone,
          totalBookings: 1,
          pendingCount: b.status === 'pending' ? 1 : 0,
          approvedCount: b.status === 'approved' ? 1 : 0,
          closedCount: b.status === 'declined' || b.status === 'cancelled' ? 1 : 0,
          approvedSpend: b.status === 'approved' ? b.price : 0,
          latestDateISO: b.dateISO,
          latestService: b.serviceName,
        });
      } else {
        existing.totalBookings += 1;
        if (b.status === 'pending') existing.pendingCount += 1;
        else if (b.status === 'approved') {
          existing.approvedCount += 1;
          existing.approvedSpend += b.price;
        } else {
          existing.closedCount += 1;
        }
        if (b.dateISO > existing.latestDateISO) {
          existing.latestDateISO = b.dateISO;
          existing.latestService = b.serviceName;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.latestDateISO.localeCompare(a.latestDateISO)
    );
  }, [bookings]);

  const normalizedTerm = searchQuery.trim().toLowerCase();

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!normalizedTerm) return true;
      return (
        b.reference.toLowerCase().includes(normalizedTerm) ||
        b.clientName.toLowerCase().includes(normalizedTerm) ||
        b.clientEmail.toLowerCase().includes(normalizedTerm) ||
        b.clientPhone.toLowerCase().includes(normalizedTerm) ||
        b.serviceName.toLowerCase().includes(normalizedTerm) ||
        b.category.toLowerCase().includes(normalizedTerm) ||
        b.specialistName.toLowerCase().includes(normalizedTerm) ||
        b.dateISO.includes(normalizedTerm) ||
        (b.notes || '').toLowerCase().includes(normalizedTerm)
      );
    });
  }, [bookings, statusFilter, normalizedTerm]);

  const filteredClients = useMemo(() => {
    if (!normalizedTerm) return clientsDirectory;
    return clientsDirectory.filter(
      (c) =>
        c.clientName.toLowerCase().includes(normalizedTerm) ||
        c.clientEmail.toLowerCase().includes(normalizedTerm) ||
        c.clientPhone.toLowerCase().includes(normalizedTerm) ||
        c.latestService.toLowerCase().includes(normalizedTerm)
    );
  }, [clientsDirectory, normalizedTerm]);

  const filteredSlots = useMemo(() => {
    if (!normalizedTerm) return bookedSlots;
    return bookedSlots.filter((s) => {
      const specialist = SPECIALISTS.find((sp) => sp.id === s.specialistId)?.name || s.specialistId;
      const linked = bookings.find((b) => b.id === s.bookingId);
      return (
        s.id.toLowerCase().includes(normalizedTerm) ||
        s.dateISO.includes(normalizedTerm) ||
        s.timeSlot.includes(normalizedTerm) ||
        specialist.toLowerCase().includes(normalizedTerm) ||
        (linked?.reference || '').toLowerCase().includes(normalizedTerm) ||
        (linked?.clientName || '').toLowerCase().includes(normalizedTerm)
      );
    });
  }, [bookedSlots, bookings, normalizedTerm]);

  const filteredReviews = useMemo(() => {
    if (!normalizedTerm) return allReviews;
    return allReviews.filter(
      (r) =>
        r.author.toLowerCase().includes(normalizedTerm) ||
        r.serviceName.toLowerCase().includes(normalizedTerm) ||
        r.category.toLowerCase().includes(normalizedTerm) ||
        r.stylistName.toLowerCase().includes(normalizedTerm) ||
        r.comment.toLowerCase().includes(normalizedTerm)
    );
  }, [allReviews, normalizedTerm]);

  const filteredServices = useMemo(() => {
    if (!normalizedTerm) return SALON_SERVICES;
    return SALON_SERVICES.filter(
      (srv) =>
        srv.id.toLowerCase().includes(normalizedTerm) ||
        srv.name.toLowerCase().includes(normalizedTerm) ||
        srv.category.toLowerCase().includes(normalizedTerm) ||
        srv.specialistRole.toLowerCase().includes(normalizedTerm) ||
        srv.description.toLowerCase().includes(normalizedTerm)
    );
  }, [normalizedTerm]);

  const filteredSpecialists = useMemo(() => {
    if (!normalizedTerm) return SPECIALISTS;
    return SPECIALISTS.filter(
      (sp) =>
        sp.id.toLowerCase().includes(normalizedTerm) ||
        sp.name.toLowerCase().includes(normalizedTerm) ||
        sp.role.toLowerCase().includes(normalizedTerm) ||
        sp.specialty.toLowerCase().includes(normalizedTerm) ||
        sp.categories.some((c) => c.toLowerCase().includes(normalizedTerm))
    );
  }, [normalizedTerm]);

  if (!isOpen) return null;

  const handleAdminGateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGateError(null);
    const trimmedEmail = adminEmailInput.trim().toLowerCase();
    const trimmedPass = passcodeInput.trim();

    if (trimmedEmail !== ADMIN_EMAIL) {
      setGateError(`Admin panel is restricted exclusively to ${ADMIN_EMAIL}.`);
      return;
    }

    if (trimmedPass.length < 4) {
      setGateError('Passcode must be at least 4 characters.');
      return;
    }

    if (statusMode === 'unclaimed' && trimmedPass !== confirmPasscodeInput.trim()) {
      setGateError('Passcodes do not match.');
      return;
    }

    setGateBusy(true);
    try {
      const endpoint = statusMode === 'unclaimed' ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, passcode: trimmedPass }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setGateError(data.error || 'Authentication failed.');
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      if (statusMode === 'unclaimed') setStatusMode('claimed');
    } catch {
      setGateError('Unable to verify admin credentials with server.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleLockAndClose = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Ignore logout network error
      }
    }
    setAdminToken(null);
    setPasscodeInput('');
    setConfirmPasscodeInput('');
    setGateError(null);
    onClose();
  };

  const verifyServerSessionBeforeWrite = async (): Promise<boolean> => {
    if (!adminToken) return false;
    try {
      const res = await fetch('/api/admin/verify', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setAdminToken(null);
        setGateError('Your admin session expired. Please re-enter your email and passcode.');
        return false;
      }
      return true;
    } catch {
      setGateError('Unable to verify admin session.');
      return false;
    }
  };

  const handleApproveBooking = async (booking: BookingRecord) => {
    if (!(await verifyServerSessionBeforeWrite())) return;
    setBusyId(booking.id);
    setActionFeedback(null);
    const path = `bookings/${booking.id}`;
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setActionFeedback(`Approved reservation ${booking.reference} for ${booking.clientName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineBooking = async (booking: BookingRecord) => {
    if (!(await verifyServerSessionBeforeWrite())) return;
    setBusyId(booking.id);
    setActionFeedback(null);
    const path = `bookings/${booking.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', booking.id), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
      if (booking.slotId) {
        batch.delete(doc(db, 'bookedSlots', booking.slotId));
      }
      await batch.commit();
      setActionFeedback(
        `Declined reservation ${booking.reference} and reopened ${booking.timeSlot} on ${booking.dateISO}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setBusyId(null);
    }
  };

  const handleReleaseSlot = async (slot: BookedSlotRecord) => {
    if (!(await verifyServerSessionBeforeWrite())) return;
    setBusyId(slot.id);
    setActionFeedback(null);
    const path = `bookedSlots/${slot.id}`;
    try {
      await deleteDoc(doc(db, 'bookedSlots', slot.id));
      setActionFeedback(`Released slot lock ${slot.dateISO} at ${slot.timeSlot}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReview = async (review: AdminReviewRow) => {
    if (review.source !== 'Live Client') return;
    if (!(await verifyServerSessionBeforeWrite())) return;
    setBusyId(review.id);
    setActionFeedback(null);
    const path = `reviews/${review.id}`;
    try {
      await deleteDoc(doc(db, 'reviews', review.id));
      setActionFeedback(`Removed client review by ${review.author}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportBookingsCsv = () => {
    const headers = [
      'Reference',
      'Date',
      'Time',
      'Client Name',
      'Client Email',
      'Client Phone',
      'Treatment',
      'Category',
      'Specialist',
      'Duration (min)',
      'Fee (USD)',
      'Status',
      'Notes',
    ];
    const rows = filteredBookings.map((b) =>
      [
        escapeCsvCell(b.reference),
        escapeCsvCell(b.dateISO),
        escapeCsvCell(b.timeSlot),
        escapeCsvCell(b.clientName),
        escapeCsvCell(b.clientEmail),
        escapeCsvCell(b.clientPhone),
        escapeCsvCell(b.serviceName),
        escapeCsvCell(b.category),
        escapeCsvCell(b.specialistName),
        escapeCsvCell(b.durationMin),
        escapeCsvCell(b.price),
        escapeCsvCell(b.status),
        escapeCsvCell(b.notes || ''),
      ].join(',')
    );
    const csv = [headers.map((h) => escapeCsvCell(h)).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `royal-beauty-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderStatusLabel = (status: BookingStatus) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Approved</span>
        </span>
      );
    }
    if (status === 'declined') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Declined</span>
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 whitespace-nowrap">
          <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Pending</span>
      </span>
    );
  };

  const showSection = (section: Exclude<AdminSection, 'all'>) =>
    activeSection === 'all' || activeSection === section;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Royal Beauty Salon Admin Console"
      className="fixed inset-0 z-50 bg-[#FAFAFA] overflow-y-auto"
    >
      {/* Console Top Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-zinc-200">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 text-sm min-w-0">
            <span className="font-display text-xl font-semibold text-zinc-900 whitespace-nowrap shrink-0">
              Royal Beauty Salon
            </span>
            <span className="text-zinc-300" aria-hidden="true">/</span>
            <span className="text-xs font-medium text-zinc-600 truncate">
              Admin Console
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {adminToken && isAuthorizedAdminAccount && (
              <button
                type="button"
                onClick={handleExportBookingsCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-800 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            )}

            {adminToken ? (
              <button
                type="button"
                onClick={() => void handleLockAndClose()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lock &amp; Exit</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Return to Salon</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-6 py-8 md:py-12">
        {!adminToken ? (
          <div className="max-w-md mx-auto bg-white border border-zinc-200 p-8 mt-6">
            <div className="flex items-center gap-2.5 text-[#8C6D46] mb-3">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium tracking-widest uppercase">
                Restricted Admin Access
              </span>
            </div>

            <h1 className="font-display text-3xl text-zinc-900 mb-2">
              {statusMode === 'unclaimed' ? 'Claim Studio Admin' : 'Admin Sign In'}
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed mb-6">
              {statusMode === 'unclaimed'
                ? 'First-time setup: enter the authorized admin email and set the studio passcode on the server.'
                : 'Enter the authorized admin email and passcode to review and approve studio appointments.'}
            </p>

            <form onSubmit={handleAdminGateSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="admin-email-input" className="block text-xs text-zinc-600 mb-1.5">
                  Admin Email Address
                </label>
                <input
                  id="admin-email-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={adminEmailInput}
                  onChange={(e) => setAdminEmailInput(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-passcode-input" className="block text-xs text-zinc-600 mb-1.5">
                  {statusMode === 'unclaimed' ? 'New Admin Passcode' : 'Admin Passcode'}
                </label>
                <input
                  id="admin-passcode-input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter passcode"
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              {statusMode === 'unclaimed' && (
                <div>
                  <label htmlFor="admin-passcode-confirm" className="block text-xs text-zinc-600 mb-1.5">
                    Confirm Passcode
                  </label>
                  <input
                    id="admin-passcode-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPasscodeInput}
                    onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}

              {gateError && (
                <div role="alert" className="p-3 text-xs text-red-900 bg-red-50 border border-red-200">
                  Error: {gateError}
                </div>
              )}

              <button
                type="submit"
                disabled={gateBusy || statusMode === 'loading'}
                className="w-full py-3 px-4 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                {gateBusy
                  ? 'Verifying...'
                  : statusMode === 'unclaimed'
                    ? 'Save & Unlock Console'
                    : 'Unlock Admin Console'}
              </button>
            </form>
          </div>
        ) : !isAuthorizedAdminAccount ? (
          <div className="max-w-lg mx-auto bg-white border border-zinc-200 p-8 mt-6">
            <div className="flex items-center gap-2.5 text-[#8C6D46] mb-3">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium tracking-widest uppercase">
                Database Identity Verification
              </span>
            </div>

            <h1 className="font-display text-3xl text-zinc-900 mb-3">
              Verify Studio Admin Account
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed mb-6">
              Email and passcode verified. Sign in with a verified <strong>{ADMIN_EMAIL}</strong> account to read and approve client reservations in Firestore.
            </p>

            {user && !isAuthorizedAdminAccount && (
              <div role="alert" className="mb-5 p-3.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Currently signed in as <strong>{user.email}</strong>
                  {!user.emailVerified ? ' (email verification pending)' : ''}.
                  {isUnverifiedAdminEmail
                    ? ' Click the verification link in your inbox, then click Refresh Status.'
                    : ` Please sign in with the verified ${ADMIN_EMAIL} account.`}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {isUnverifiedAdminEmail ? (
                <>
                  <button
                    type="button"
                    onClick={() => void sendVerificationEmail()}
                    disabled={authBusy}
                    className="px-4 py-3 text-xs font-medium text-zinc-800 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Resend Verification Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshUser()}
                    disabled={authBusy}
                    className="inline-flex items-center gap-1.5 px-5 py-3 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Refresh Status</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={authBusy}
                  className="px-5 py-3 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {authBusy ? 'Connecting...' : 'Sign In with Google'}
                </button>
              )}

              {user && (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Workspace Navigation & Global Search */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-zinc-200 pb-6">
              <div
                role="tablist"
                aria-label="Admin table views"
                className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 w-fit"
              >
                {(
                  [
                    { id: 'all', label: 'All Tables' },
                    { id: 'overview', label: 'Overview' },
                    { id: 'appointments', label: `Appointments (${bookings.length})` },
                    { id: 'clients', label: `Clients (${clientsDirectory.length})` },
                    { id: 'slots', label: `Slot Locks (${bookedSlots.length})` },
                    { id: 'reviews', label: `Reviews (${allReviews.length})` },
                    { id: 'catalog', label: 'Services & Team' },
                  ] as const
                ).map((tab) => {
                  const active = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveSection(tab.id)}
                      className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full xl:w-80">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search all tables (client, ref, slot, service)..."
                  aria-label="Search all admin tables"
                  className="w-full pl-10 pr-4 py-2.5 text-xs text-zinc-900 bg-white border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            {actionFeedback && (
              <div
                role="status"
                className="p-4 bg-white border border-zinc-300 text-xs text-zinc-800 flex items-center justify-between gap-4"
              >
                <span>{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  aria-label="Dismiss notification"
                  className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 1. Studio Overview Table */}
            {showSection('overview') && (
              <section aria-labelledby="admin-overview-heading">
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h2 id="admin-overview-heading" className="font-display text-2xl text-zinc-900">
                    Studio Operations Summary
                  </h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    Admin: {ADMIN_EMAIL}
                  </span>
                </div>

                <div className="bg-white border border-zinc-200 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        <th className="py-3 px-5">Information Group</th>
                        <th className="py-3 px-5 text-right">Count / Value</th>
                        <th className="py-3 px-5">Breakdown</th>
                        <th className="py-3 px-5 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-xs">
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Pending Approval</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {stats.pending}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          ${stats.pendingRevenue.toLocaleString()} estimated pending fees
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('pending');
                              setActiveSection('appointments');
                            }}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Pending
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Approved Appointments</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {stats.approved}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          ${stats.revenue.toLocaleString()} confirmed studio fee total
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('approved');
                              setActiveSection('appointments');
                            }}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Approved
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Declined &amp; Cancelled</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {stats.declined + stats.cancelled}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          {stats.declined} declined · {stats.cancelled} client-cancelled
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('declined');
                              setActiveSection('appointments');
                            }}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Declined
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Unique Clients</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {clientsDirectory.length}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          Across {bookings.length} total reservations
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveSection('clients')}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Clients
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Active Slot Locks</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {bookedSlots.length}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          Reserved specialist calendar slots preventing double booking
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveSection('slots')}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Slots
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Verified Client Reviews</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {allReviews.length}
                        </td>
                        <td className="py-3 px-5 text-zinc-600 tabular-nums">
                          {averageRating} / 5.0 average · {cloudReviews.length} live client submissions
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveSection('reviews')}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Reviews
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-zinc-900">Services &amp; Specialists</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-zinc-900">
                          {SALON_SERVICES.length} / {SPECIALISTS.length}
                        </td>
                        <td className="py-3 px-5 text-zinc-600">
                          {SALON_SERVICES.length} studio treatments · {SPECIALISTS.length} specialists
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveSection('catalog')}
                            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-[#8C6D46] cursor-pointer whitespace-nowrap"
                          >
                            View Menu &amp; Team
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 2. Appointments Full Table */}
            {showSection('appointments') && (
              <section aria-labelledby="admin-appointments-heading">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-3">
                  <div>
                    <h2 id="admin-appointments-heading" className="font-display text-2xl text-zinc-900">
                      Appointments &amp; Reservations
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                      Showing {filteredBookings.length} of {bookings.length} reservations
                    </p>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Filter appointments by status"
                    className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 w-fit"
                  >
                    {(['all', 'pending', 'approved', 'declined', 'cancelled'] as const).map((tab) => {
                      const active = statusFilter === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setStatusFilter(tab)}
                          className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {tab === 'all' ? `All (${bookings.length})` : tab}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white border border-zinc-200 overflow-x-auto">
                  {loadingBookings ? (
                    <div className="divide-y divide-zinc-200">
                      {[1, 2, 3].map((row) => (
                        <div key={row} className="p-5 flex items-center justify-between gap-4 animate-pulse">
                          <div className="h-4 w-48 bg-zinc-100" />
                          <div className="h-4 w-32 bg-zinc-100" />
                          <div className="h-4 w-24 bg-zinc-100" />
                        </div>
                      ))}
                    </div>
                  ) : filteredBookings.length === 0 ? (
                    <div className="p-10 text-center">
                      <p className="font-display text-2xl text-zinc-900 mb-2">
                        No appointments match this filter
                      </p>
                      <p className="text-xs text-zinc-500 mb-5">
                        Client reservations submitted from the studio booking section appear here in real time.
                      </p>
                      {(statusFilter !== 'all' || searchQuery !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter('all');
                            setSearchQuery('');
                          }}
                          className="px-4 py-2 text-xs font-medium text-zinc-800 border border-zinc-300 bg-[#FAFAFA] hover:border-zinc-900 transition-colors cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Reference</th>
                          <th className="py-3 px-4 whitespace-nowrap">Date</th>
                          <th className="py-3 px-4 whitespace-nowrap">Time</th>
                          <th className="py-3 px-4 whitespace-nowrap">Client Name</th>
                          <th className="py-3 px-4 whitespace-nowrap">Email</th>
                          <th className="py-3 px-4 whitespace-nowrap">Phone</th>
                          <th className="py-3 px-4 whitespace-nowrap">Treatment</th>
                          <th className="py-3 px-4 whitespace-nowrap">Category</th>
                          <th className="py-3 px-4 whitespace-nowrap">Specialist</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Duration</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Fee</th>
                          <th className="py-3 px-4 whitespace-nowrap">Notes</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredBookings.map((booking) => {
                          const isBusy = busyId === booking.id;
                          return (
                            <tr key={booking.id} className="hover:bg-zinc-50/70 transition-colors">
                              <td className="py-3 px-4 font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                                {booking.reference}
                              </td>
                              <td className="py-3 px-4 font-mono text-zinc-800 tabular-nums whitespace-nowrap">
                                {booking.dateISO}
                              </td>
                              <td className="py-3 px-4 font-mono text-zinc-700 tabular-nums whitespace-nowrap">
                                {booking.timeSlot}
                              </td>
                              <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                                {booking.clientName}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                                {booking.clientEmail}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 tabular-nums whitespace-nowrap">
                                {booking.clientPhone}
                              </td>
                              <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                                {booking.serviceName}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                                {booking.category}
                              </td>
                              <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                                {booking.specialistName}
                              </td>
                              <td className="py-3 px-4 text-right text-zinc-600 tabular-nums whitespace-nowrap">
                                {booking.durationMin} min
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-medium text-zinc-900 tabular-nums whitespace-nowrap">
                                ${booking.price}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 max-w-[220px] truncate" title={booking.notes || ''}>
                                {booking.notes || '—'}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {renderStatusLabel(booking.status)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  {booking.status === 'pending' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleApproveBooking(booking)}
                                      className="px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                                    >
                                      {isBusy ? 'Saving...' : 'Approve'}
                                    </button>
                                  )}
                                  {(booking.status === 'pending' || booking.status === 'approved') && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleDeclineBooking(booking)}
                                      className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-red-400 hover:text-red-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                                    >
                                      Decline
                                    </button>
                                  )}
                                  {(booking.status === 'declined' || booking.status === 'cancelled') && (
                                    <span className="text-zinc-400">—</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {/* 3. Clients Directory Table */}
            {showSection('clients') && (
              <section aria-labelledby="admin-clients-heading">
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h2 id="admin-clients-heading" className="font-display text-2xl text-zinc-900">
                    Client Directory
                  </h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {filteredClients.length} clients
                  </span>
                </div>

                <div className="bg-white border border-zinc-200 overflow-x-auto">
                  {loadingBookings ? (
                    <div className="p-6 text-xs text-zinc-500">Loading client directory...</div>
                  ) : filteredClients.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-500">
                      No client records found yet. Clients appear automatically once bookings are created.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Client Name</th>
                          <th className="py-3 px-4 whitespace-nowrap">Email Address</th>
                          <th className="py-3 px-4 whitespace-nowrap">Phone Number</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Visits</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Pending</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Approved</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Approved Spend</th>
                          <th className="py-3 px-4 whitespace-nowrap">Latest Date</th>
                          <th className="py-3 px-4 whitespace-nowrap">Latest Treatment</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredClients.map((client) => (
                          <tr key={client.key} className="hover:bg-zinc-50/70 transition-colors">
                            <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                              {client.clientName}
                            </td>
                            <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                              {client.clientEmail}
                            </td>
                            <td className="py-3 px-4 text-zinc-600 tabular-nums whitespace-nowrap">
                              {client.clientPhone}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-900">
                              {client.totalBookings}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                              {client.pendingCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                              {client.approvedCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-zinc-900">
                              ${client.approvedSpend.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                              {client.latestDateISO}
                            </td>
                            <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                              {client.latestService}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {/* 4. Booked Slot Locks Table */}
            {showSection('slots') && (
              <section aria-labelledby="admin-slots-heading">
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h2 id="admin-slots-heading" className="font-display text-2xl text-zinc-900">
                    Active Specialist Slot Locks
                  </h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {filteredSlots.length} reserved slots
                  </span>
                </div>

                <div className="bg-white border border-zinc-200 overflow-x-auto">
                  {loadingSlots ? (
                    <div className="p-6 text-xs text-zinc-500">Loading active slot locks...</div>
                  ) : filteredSlots.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-500">
                      No active specialist slot locks in the calendar.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Slot ID</th>
                          <th className="py-3 px-4 whitespace-nowrap">Date</th>
                          <th className="py-3 px-4 whitespace-nowrap">Time</th>
                          <th className="py-3 px-4 whitespace-nowrap">Specialist</th>
                          <th className="py-3 px-4 whitespace-nowrap">Linked Ref</th>
                          <th className="py-3 px-4 whitespace-nowrap">Client</th>
                          <th className="py-3 px-4 whitespace-nowrap">Booking Status</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredSlots.map((slot) => {
                          const specialistName =
                            SPECIALISTS.find((sp) => sp.id === slot.specialistId)?.name ||
                            slot.specialistId;
                          const linkedBooking = bookings.find((b) => b.id === slot.bookingId);
                          const isBusy = busyId === slot.id;
                          return (
                            <tr key={slot.id} className="hover:bg-zinc-50/70 transition-colors">
                              <td className="py-3 px-4 font-mono text-zinc-700 whitespace-nowrap">
                                {slot.id}
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums text-zinc-900 whitespace-nowrap">
                                {slot.dateISO}
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums text-zinc-900 whitespace-nowrap">
                                {slot.timeSlot}
                              </td>
                              <td className="py-3 px-4 text-zinc-800 whitespace-nowrap">
                                {specialistName}
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums text-zinc-800 whitespace-nowrap">
                                {linkedBooking?.reference || '—'}
                              </td>
                              <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                                {linkedBooking?.clientName || '—'}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {linkedBooking ? (
                                  renderStatusLabel(linkedBooking.status)
                                ) : (
                                  <span className="text-zinc-500">Reserved</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReleaseSlot(slot)}
                                  className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-red-400 hover:text-red-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                                >
                                  {isBusy ? 'Releasing...' : 'Release Slot'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {/* 5. Client Reviews Table */}
            {showSection('reviews') && (
              <section aria-labelledby="admin-reviews-heading">
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h2 id="admin-reviews-heading" className="font-display text-2xl text-zinc-900">
                    Client Photo Reviews
                  </h2>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {filteredReviews.length} reviews · {averageRating} / 5.0 average
                  </span>
                </div>

                <div className="bg-white border border-zinc-200 overflow-x-auto">
                  {loadingReviews ? (
                    <div className="p-6 text-xs text-zinc-500">Loading verified reviews...</div>
                  ) : filteredReviews.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-500">
                      No reviews match your current search.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Client</th>
                          <th className="py-3 px-4 whitespace-nowrap">Treatment</th>
                          <th className="py-3 px-4 whitespace-nowrap">Category</th>
                          <th className="py-3 px-4 whitespace-nowrap">Specialist</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Rating</th>
                          <th className="py-3 px-4 whitespace-nowrap">Date</th>
                          <th className="py-3 px-4 whitespace-nowrap">Photo</th>
                          <th className="py-3 px-4 whitespace-nowrap">Comment</th>
                          <th className="py-3 px-4 whitespace-nowrap">Source</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredReviews.map((review) => {
                          const isBusy = busyId === review.id;
                          return (
                            <tr key={review.id} className="hover:bg-zinc-50/70 transition-colors">
                              <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                                {review.author}
                              </td>
                              <td className="py-3 px-4 text-zinc-800 whitespace-nowrap">
                                {review.serviceName}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                                {review.category}
                              </td>
                              <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                                {review.stylistName}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-900 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 justify-end">
                                  <Star className="w-3.5 h-3.5 fill-[#8C6D46] text-[#8C6D46]" aria-hidden="true" />
                                  <span>{review.rating.toFixed(1)}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-zinc-600 tabular-nums whitespace-nowrap">
                                {review.dateLabel}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {review.photoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewReview(review)}
                                    className="inline-flex items-center gap-2 text-zinc-800 hover:text-[#8C6D46] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                                  >
                                    View Photo
                                  </button>
                                ) : (
                                  <span className="text-zinc-400">None</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 max-w-xs truncate" title={review.comment}>
                                {review.comment}
                              </td>
                              <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                                {review.source}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {review.source === 'Live Client' ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDeleteReview(review)}
                                    aria-label={`Remove review by ${review.author}`}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:border-red-400 hover:text-red-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{isBusy ? 'Removing...' : 'Remove'}</span>
                                  </button>
                                ) : (
                                  <span className="text-zinc-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {/* 6. Services Menu & Specialists Roster Tables */}
            {showSection('catalog') && (
              <section aria-labelledby="admin-catalog-heading" className="space-y-8">
                <div>
                  <div className="flex items-baseline justify-between gap-4 mb-3">
                    <h2 id="admin-catalog-heading" className="font-display text-2xl text-zinc-900">
                      Studio Services Menu
                    </h2>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {filteredServices.length} treatments
                    </span>
                  </div>

                  <div className="bg-white border border-zinc-200 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Service ID</th>
                          <th className="py-3 px-4 whitespace-nowrap">Treatment Name</th>
                          <th className="py-3 px-4 whitespace-nowrap">Category</th>
                          <th className="py-3 px-4 whitespace-nowrap">Specialist Role</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Duration</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Fee</th>
                          <th className="py-3 px-4 whitespace-nowrap">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredServices.map((srv) => (
                          <tr key={srv.id} className="hover:bg-zinc-50/70 transition-colors">
                            <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap">
                              {srv.id}
                            </td>
                            <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                              {srv.name}
                            </td>
                            <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                              {srv.category}
                            </td>
                            <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                              {srv.specialistRole}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                              {srv.durationMin} min
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-zinc-900 whitespace-nowrap">
                              ${srv.price}
                            </td>
                            <td className="py-3 px-4 text-zinc-600 max-w-md truncate" title={srv.description}>
                              {srv.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-4 mb-3">
                    <h2 className="font-display text-2xl text-zinc-900">
                      Studio Specialists Roster
                    </h2>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {filteredSpecialists.length} specialists
                    </span>
                  </div>

                  <div className="bg-white border border-zinc-200 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-[#FAFAFA] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 whitespace-nowrap">Specialist ID</th>
                          <th className="py-3 px-4 whitespace-nowrap">Name</th>
                          <th className="py-3 px-4 whitespace-nowrap">Role</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Experience</th>
                          <th className="py-3 px-4 whitespace-nowrap">Disciplines</th>
                          <th className="py-3 px-4 whitespace-nowrap">Specialty Focus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 text-xs">
                        {filteredSpecialists.map((sp) => (
                          <tr key={sp.id} className="hover:bg-zinc-50/70 transition-colors">
                            <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap">
                              {sp.id}
                            </td>
                            <td className="py-3 px-4 font-medium text-zinc-900 whitespace-nowrap">
                              {sp.name}
                            </td>
                            <td className="py-3 px-4 text-zinc-700 whitespace-nowrap">
                              {sp.role}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                              {sp.experienceYears} yrs
                            </td>
                            <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                              {sp.categories.join(' · ')}
                            </td>
                            <td className="py-3 px-4 text-zinc-600">
                              {sp.specialty}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Review Photo Lightbox Inside Admin Console */}
      {previewReview && previewReview.photoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo preview for ${previewReview.author}`}
          className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
          onClick={() => setPreviewReview(null)}
        >
          <div
            className="bg-white border border-zinc-200 max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
              <div>
                <p className="text-sm font-medium text-zinc-900">{previewReview.author}</p>
                <p className="text-xs text-zinc-500">
                  {previewReview.serviceName} · {previewReview.stylistName} · {previewReview.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReview(null)}
                aria-label="Close photo preview"
                className="w-9 h-9 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[4/3] w-full bg-zinc-100">
              <SalonImage
                src={previewReview.photoUrl}
                alt={previewReview.photoAlt || previewReview.serviceName}
                className="w-full h-full object-cover"
                fallbackLabel={previewReview.serviceName}
              />
            </div>
            <div className="p-5 text-xs text-zinc-700 leading-relaxed">
              “{previewReview.comment}”
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
