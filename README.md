# DEMO — Construction Management System

A clean, universal, client-ready demo ERP for construction companies and building material suppliers.

- **Brand Name:** DEMO
- **Tagline:** Construction Management System
- **Original Source:** Duplicated cleanly without modifying the original project.

## Quick Setup (Dedicated Demo Database)

> **Important:** Always connect `DATABASE_URL` to a **dedicated DEMO PostgreSQL database** (for example, a fresh Neon database/branch). Never point Demo Mode or Demo Reset at a live production client database.

1. Configure `.env` (see `.env.example`):
   ```env
   DATABASE_URL="postgresql://user:password@host/demo_erp_db?sslmode=require"
   JWT_SECRET="your-secret-key"
   NEXTAUTH_SECRET="your-session-secret"
   NEXT_PUBLIC_APP_NAME="DEMO"
   NEXT_PUBLIC_DEMO_MODE="true"
   DEMO_MODE="true"
   ```
2. Install dependencies (if needed), push schema, and seed realistic demo data:
   ```bash
   npm install
   npx prisma generate
   npx prisma db push
   node prisma/seed.js
   ```
3. Run the app:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` — Demo Mode automatically authenticates the dedicated Demo Admin user and redirects straight to `/dashboard`.

## Automatic Demo Mode & Optional Login

- When `DEMO_MODE="true"` (or `NEXT_PUBLIC_DEMO_MODE="true"`), opening `/` or any protected ERP route automatically signs in the dedicated demo user via `/api/auth/demo` and lands directly on the dashboard.
- The manual login page remains accessible at `/login?manual=1` (with one-click role buttons for Owner/Admin, Billing, and Store).
- In production (`NODE_ENV=production`) without explicit `DEMO_MODE="true"`, automatic demo login and demo reset are completely disabled.

## Demo Data Reset

Go to **Settings → Backup & Data → Reset Demo Data to Default** (or call `POST /api/demo/reset` as Demo Admin) to restore all sample records:
- Customers: *ABC Infrastructure Pvt. Ltd.*, *Sunrise Developers*, *Green Valley Residency LLP*, *Walk-in / Cash Counter*
- Suppliers: *Apex Cement & Aggregates*, *National Steel Syndicate*
- Sites, inventory items, low-stock alerts, sales invoices, purchase orders, quotations, expenses, and measurement sheets.

## One-File Rebranding

Edit [`src/lib/brand.ts`](src/lib/brand.ts) and the CSS variables in [`src/app/globals.css`](src/app/globals.css) to rebrand the entire ERP (company name, tagline, logo, favicon, theme colors, contact details, tax defaults, banking details, and numbering prefixes) for any future client.
