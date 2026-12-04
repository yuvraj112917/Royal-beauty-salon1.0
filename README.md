# Royal Beauty Salon

A minimalist, full-stack salon web application featuring an editorial treatment menu, verified client photo reviews, real-time online appointment booking, client authentication, and a table-driven Admin Console.

## Features

- **Treatment Menu & Editorial Lookbook:** Filterable catalog across four disciplines (*Hair Atelier*, *Skin & Facial*, *Bridal & Makeup*, and *Nails & Rituals*) with direct booking pre-selection.
- **Online Appointment Booking:** Step-by-step booking flow with real-time specialist availability locking (`bookedSlots`), atomic reservations (`bookings`), upcoming visit management, and cancellation.
- **Verified Client Photo Reviews:** Filterable client testimonials with star ratings, browser-side photo compression, full-size photo lightbox, and verified client review publishing.
- **Client Authentication:** Supports **Create Account** (with email verification), **Log In**, password reset, and **Continue with Google** via Firebase Authentication.
- **Admin Console (`#admin` or `Admin Portal`):** Dual-verified access (server-side email + passcode verification followed by verified Firebase admin sign-in) with structured data tables for:
  - Studio Operations Summary
  - Appointments & Reservations (Approve, Decline, Search, Status Filters, and CSV Export)
  - Client Directory
  - Active Specialist Slot Locks (with manual slot release)
  - Client Photo Reviews (with photo preview and review moderation)
  - Studio Services Menu & Specialists Roster

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js, Express (`server.ts`)
- **Database & Auth:** Firebase Authentication & Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`)

## Project Structure

```text
├── server.ts                   # Express server + Vite dev middleware & admin session API
├── firestore.rules             # Hardened Firestore security rules
├── firebase-blueprint.json     # Entity schemas and collection definitions
├── firebase-applet-config.json # Firebase client configuration
├── index.html                  # HTML entry point and font configuration
└── src/
    ├── App.tsx                 # Main application layout
    ├── firebase.ts             # Firebase SDK initialization & structured error handling
    ├── data/salonData.ts       # Services, specialists, time slots, and schema constraints
    └── components/
        ├── Navbar.tsx
        ├── HeroSection.tsx
        ├── ServicesSection.tsx
        ├── ReviewsSection.tsx
        ├── BookingSection.tsx
        ├── AuthModal.tsx
        ├── AdminPanel.tsx
        ├── FirebaseProvider.tsx
        ├── ErrorBoundary.tsx
        └── Footer.tsx
```

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or configure your host environment variables) and set your studio admin passcode:

```env
ADMIN_PASSCODE="your-chosen-admin-passcode"
```

> If `ADMIN_PASSCODE` is omitted in development, the Admin Console allows first-time passcode setup on the server for the authorized studio admin email.

### 3. Configure Firebase

1. Ensure `firebase-applet-config.json` points to your Firebase project and Firestore database ID.
2. In **Firebase Console → Authentication → Sign-in method**, enable **Google** and **Email/Password**.
3. Under **Authentication → Settings → Authorized domains**, add your local or production hostname.
4. Deploy `firestore.rules` to your Firestore database and review the admin email check inside `firestore.rules` before launching publicly.

### 4. Run Locally

```bash
npm run dev
```

The app and Express API run together on `http://localhost:3000`.

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm start` | Serve the built production app via Express (`NODE_ENV=production`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |

## Production Deployment

Build the frontend and start the Node server on port `3000` with `NODE_ENV=production` and `ADMIN_PASSCODE` configured:

```bash
npm install
npm run build
NODE_ENV=production npm start
```
