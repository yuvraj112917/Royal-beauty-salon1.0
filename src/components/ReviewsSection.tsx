import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { Camera, Star, Trash2, X } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import {
  BLUEPRINT_CONSTRAINTS,
  ClientReview,
  INITIAL_REVIEWS,
  SALON_SERVICES,
  SERVICE_CATEGORIES,
  SPECIALISTS,
  ServiceCategory,
} from '../data/salonData';
import { SalonImage } from './SalonImage';

interface ReviewsSectionProps {
  onReviewsStatsChange?: (stats: { count: number; average: string }) => void;
  onOpenAuthModal: () => void;
}

async function compressImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected file.'));
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format.'));
    image.src = dataUrl;
  });

  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let compressed = canvas.toDataURL('image/jpeg', 0.78);
  if (compressed.length > BLUEPRINT_CONSTRAINTS.photoUrlMaxLength - 5000) {
    compressed = canvas.toDataURL('image/jpeg', 0.55);
  }
  return compressed;
}

export function ReviewsSection({
  onReviewsStatsChange,
  onOpenAuthModal,
}: ReviewsSectionProps) {
  const { user, authBusy, refreshUser } = useFirebaseAuth();
  const [cloudReviews, setCloudReviews] = useState<ClientReview[]>([]);
  const [filterCategory, setFilterCategory] = useState<'All' | ServiceCategory>('All');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [lightboxReview, setLightboxReview] = useState<ClientReview | null>(null);

  const [author, setAuthor] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState(SALON_SERVICES[0].id);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoFileName, setPhotoFileName] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (user && author.trim() === '' && user.displayName) {
      setAuthor(user.displayName);
    }
  }, [user, author]);

  useEffect(() => {
    const reviewsPath = 'reviews';
    const q = query(collection(db, reviewsPath), where('verified', '==', true));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ClientReview[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const createdAtMs =
              data.createdAt && typeof data.createdAt.toMillis === 'function'
                ? data.createdAt.toMillis()
                : Date.now();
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
        setCloudReviews(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, reviewsPath);
      }
    );
    return () => unsubscribe();
  }, []);

  const allReviews = useMemo(() => [...cloudReviews, ...INITIAL_REVIEWS], [cloudReviews]);

  const filteredReviews = useMemo(() => {
    if (filterCategory === 'All') return allReviews;
    return allReviews.filter((r) => r.category === filterCategory);
  }, [allReviews, filterCategory]);

  const averageScore = useMemo(() => {
    if (allReviews.length === 0) return '5.0';
    const total = allReviews.reduce((acc, item) => acc + item.rating, 0);
    return (total / allReviews.length).toFixed(1);
  }, [allReviews]);

  useEffect(() => {
    onReviewsStatsChange?.({ count: allReviews.length, average: averageScore });
  }, [allReviews.length, averageScore, onReviewsStatsChange]);

  const photoCount = useMemo(
    () => allReviews.filter((r) => Boolean(r.photoUrl)).length,
    [allReviews]
  );

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSubmitError('Please select a valid JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setSubmitError('Please choose an image smaller than 8 MB.');
      return;
    }
    setSubmitError(null);
    setPhotoFileName(file.name);
    try {
      const compressed = await compressImageFile(file);
      if (compressed.length > BLUEPRINT_CONSTRAINTS.photoUrlMaxLength) {
        setSubmitError('Compressed image is still too large. Please try a smaller photo.');
        return;
      }
      setPhotoDataUrl(compressed);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedAuthor = author.trim();
    const trimmedComment = comment.trim();

    if (
      trimmedAuthor.length < BLUEPRINT_CONSTRAINTS.authorMinLength ||
      trimmedAuthor.length > BLUEPRINT_CONSTRAINTS.authorMaxLength
    ) {
      setSubmitError(
        `Please enter your name (${BLUEPRINT_CONSTRAINTS.authorMinLength}–${BLUEPRINT_CONSTRAINTS.authorMaxLength} characters).`
      );
      return;
    }
    if (
      trimmedComment.length < BLUEPRINT_CONSTRAINTS.commentMinLength ||
      trimmedComment.length > BLUEPRINT_CONSTRAINTS.commentMaxLength
    ) {
      setSubmitError(
        `Please write a brief review (${BLUEPRINT_CONSTRAINTS.commentMinLength}–${BLUEPRINT_CONSTRAINTS.commentMaxLength} characters).`
      );
      return;
    }

    if (!user) {
      onOpenAuthModal();
      setSubmitError('Please log in or create an account to publish a verified review.');
      return;
    }

    setPublishing(true);
    const reviewId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      const currentUser = auth.currentUser ?? user;
      await currentUser.reload();
      await currentUser.getIdToken(true);

      if (!currentUser.emailVerified) {
        await refreshUser();
        setPublishing(false);
        onOpenAuthModal();
        setSubmitError('Please verify your email address before publishing a review.');
        return;
      }

      const service = SALON_SERVICES.find((s) => s.id === selectedServiceId) ?? SALON_SERVICES[0];
      const stylist =
        SPECIALISTS.find((sp) => sp.categories.includes(service.category)) ?? SPECIALISTS[0];

      const dateLabel = new Date().toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });

      const payload: Record<string, unknown> = {
        authorId: currentUser.uid,
        author: trimmedAuthor,
        serviceName: service.name,
        category: service.category,
        stylistName: stylist.name,
        rating: Math.round(rating),
        dateLabel,
        comment: trimmedComment,
        verified: true,
        createdAt: serverTimestamp(),
      };

      if (photoDataUrl) {
        payload.photoUrl = photoDataUrl;
        payload.photoAlt = `Client result photo uploaded by ${trimmedAuthor} for ${service.name}`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.photoAltMaxLength
        );
      }

      await setDoc(doc(db, 'reviews', reviewId), payload);
      setComment('');
      setRating(5);
      setPhotoDataUrl(undefined);
      setPhotoFileName('');
      setShowReviewForm(false);
      setSubmitSuccess(true);
      setFilterCategory('All');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!user) return;
    setDeletingId(reviewId);
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section id="reviews" className="py-16 md:py-24 border-b border-zinc-200 bg-[#FAFAFA]">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-3">
              Client Stories &amp; Results
            </p>
            <h2
              className="font-display text-3xl md:text-4xl font-normal text-zinc-900 tracking-tight mb-3"
              style={{ textWrap: 'balance' }}
            >
              Verified Reviews with Pictures
            </h2>
            <p className="text-sm text-zinc-600 tabular-nums">
              {averageScore} average rating across {allReviews.length} client reviews · {photoCount} studio result photographs
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setShowReviewForm((prev) => !prev);
                setSubmitSuccess(false);
              }}
              className="px-5 py-2.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {showReviewForm ? 'Close Review Form' : 'Write a Photo Review'}
            </button>
          </div>
        </div>

        {submitSuccess && (
          <div
            role="status"
            className="mb-8 p-4 bg-white border border-zinc-300 text-sm text-zinc-800 flex items-center justify-between gap-4"
          >
            <span>Thank you for sharing your experience at Royal Beauty Salon. Your review is now live below.</span>
            <button
              type="button"
              onClick={() => setSubmitSuccess(false)}
              aria-label="Dismiss confirmation"
              className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Expandable Review Submission Form */}
        {showReviewForm && (
          <form
            onSubmit={handleReviewSubmit}
            noValidate
            className="mb-12 bg-white border border-zinc-200 p-6 md:p-8"
          >
            <h3 className="font-display text-2xl text-zinc-900 mb-6">
              Share Your Salon Result
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-5">
              <div>
                <label htmlFor="review-author" className="block text-xs text-zinc-600 mb-1.5">
                  Your Name
                </label>
                <input
                  id="review-author"
                  type="text"
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.authorMaxLength}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Evelyn Hart"
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="review-service" className="block text-xs text-zinc-600 mb-1.5">
                  Treatment Received
                </label>
                <select
                  id="review-service"
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                >
                  {SALON_SERVICES.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs text-zinc-600 mb-1.5">Rating</span>
                <div className="flex items-center gap-1.5 h-[42px]">
                  {[1, 2, 3, 4, 5].map((starValue) => (
                    <button
                      key={starValue}
                      type="button"
                      onClick={() => setRating(starValue)}
                      aria-label={`Rate ${starValue} out of 5 stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          starValue <= rating
                            ? 'fill-[#8C6D46] text-[#8C6D46]'
                            : 'text-zinc-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs text-zinc-600 tabular-nums">{rating}.0 / 5.0</span>
                </div>
              </div>
            </div>

            <div className="mb-5">
              <label htmlFor="review-comment" className="block text-xs text-zinc-600 mb-1.5">
                Your Review
              </label>
              <textarea
                id="review-comment"
                rows={3}
                required
                maxLength={BLUEPRINT_CONSTRAINTS.commentMaxLength}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Describe the consultation, atmosphere, and how your hair, skin, or nails felt after your visit..."
                className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none resize-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-zinc-800 border border-zinc-300 bg-[#FAFAFA] hover:border-zinc-900 transition-colors cursor-pointer">
                  <Camera className="w-4 h-4 text-zinc-600" aria-hidden="true" />
                  <span>{photoFileName ? 'Change Photo' : 'Attach Result Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="sr-only"
                  />
                </label>
                {photoDataUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={photoDataUrl}
                      alt="Uploaded review preview"
                      className="w-10 h-10 object-cover border border-zinc-200"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl(undefined);
                        setPhotoFileName('');
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={publishing || authBusy}
                className="px-6 py-3 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {publishing
                  ? 'Publishing...'
                  : user
                    ? 'Publish Review'
                    : 'Sign In or Create Account to Publish'}
              </button>
            </div>

            {submitError && (
              <p role="alert" className="mt-3 text-xs text-red-700">
                Error: {submitError}
              </p>
            )}
          </form>
        )}

        {/* Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter reviews by service category"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-200/70 w-fit mb-10"
        >
          {(['All', ...SERVICE_CATEGORIES] as const).map((cat) => {
            const isSelected = filterCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFilterCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {cat === 'All' ? 'All Reviews' : cat}
              </button>
            );
          })}
        </div>

        {/* Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredReviews.map((review) => {
            const isOwnReview = Boolean(user && review.authorId === user.uid);
            return (
              <article
                key={review.id}
                className="bg-white border border-zinc-200 flex flex-col justify-between"
              >
                <div>
                  {review.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxReview(review)}
                      className="block w-full aspect-[4/3] overflow-hidden bg-zinc-100 border-b border-zinc-200 cursor-pointer group focus-visible:outline-2 focus-visible:outline-zinc-900"
                      aria-label={`Inspect result photo from ${review.author}`}
                    >
                      <SalonImage
                        src={review.photoUrl}
                        alt={review.photoAlt || `${review.serviceName} result`}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        fallbackLabel={review.serviceName}
                      />
                    </button>
                  )}

                  <div className="p-6">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < review.rating
                                ? 'fill-[#8C6D46] text-[#8C6D46]'
                                : 'text-zinc-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-zinc-500">{review.dateLabel}</span>
                    </div>

                    <p className="text-sm text-zinc-700 leading-relaxed mb-5">
                      “{review.comment}”
                    </p>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 truncate">{review.author}</p>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      {review.serviceName} · {review.stylistName}
                    </p>
                  </div>

                  {isOwnReview && (
                    <button
                      type="button"
                      disabled={deletingId === review.id}
                      onClick={() => void handleDeleteReview(review.id)}
                      aria-label={`Delete your review for ${review.serviceName}`}
                      className="text-zinc-400 hover:text-red-700 transition-colors p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Lightbox Modal for Client Review Photos */}
      {lightboxReview && lightboxReview.photoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo review by ${lightboxReview.author}`}
          className="fixed inset-0 z-50 bg-zinc-950/80 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
          onClick={() => setLightboxReview(null)}
        >
          <div
            className="bg-white max-w-3xl w-full border border-zinc-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
              <div>
                <p className="text-sm font-medium text-zinc-900">{lightboxReview.author}</p>
                <p className="text-xs text-zinc-500">
                  {lightboxReview.serviceName} · {lightboxReview.stylistName} · {lightboxReview.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxReview(null)}
                aria-label="Close photo preview"
                className="w-10 h-10 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[4/3] w-full bg-zinc-100">
              <SalonImage
                src={lightboxReview.photoUrl}
                alt={lightboxReview.photoAlt || lightboxReview.serviceName}
                className="w-full h-full object-cover"
                fallbackLabel={lightboxReview.serviceName}
              />
            </div>
            <div className="p-6">
              <p className="text-sm text-zinc-700 leading-relaxed">“{lightboxReview.comment}”</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
