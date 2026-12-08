# ODEM employee mobile workspace

## Navigation

The employee workspace uses a compact header and fixed bottom bar at widths through 820px. The header, bottom bar, desktop sidebar, and module search use the same permission-filtered destination catalogue. The More button and hamburger open one keyboard-accessible drawer with grouped links, module filtering, account actions, and language switching. Nested routes and sales document types keep their navigation context. The desktop sidebar can collapse to icons.

Shortcut preferences are keyed by employee ID in ODEM's existing settings table. Employees can choose, order, remove, or reset up to three shortcuts. The write endpoint validates every selection against current server permissions. The layout filters saved entries again on load.

| Seeded role | Operational defaults between Home and More |
| --- | --- |
| Super Administrator | Products, Invoices, Customers |
| General Manager | Reports, Approvals, Finance |
| Sales Agent | Products, Customers, Prospects |
| Stock Manager | Products, Stock, Movements |
| Accountant | Invoices, Payments, Finance |
| Inventory & Website Manager | Content, Products, Stock |

The Sales Agent role currently lacks invoice access. A separately granted invoice permission makes Invoices eligible for that role's default bar. The website role uses Stock because ODEM currently has no standalone staff media library.

## Workspaces

- The dashboard uses existing authorized KPI queries. Phones show up to four KPI cards, permission-filtered operational actions, a sales trend where authorized, and pending work.
- Products support paginated search by name, SKU, or barcode, category and sort controls, compact records, and an image grid. Product details expose role-appropriate pricing and stock. The editor supports packaging conversions, publication controls, images from camera or gallery, preview, and manual barcode input with photo scanning on compatible browsers.
- Inventory has stock search, movement history, and permission-gated forms for receiving, dispatching, and transferring inventory through the existing idempotent ledger APIs. Reception supports lot and expiry fields.
- Sales supports multiple line items in cards, a debounced product picker, packaging, invoice terms, and pricing and tax previews calculated by the same server code used to save a draft. Issuing uses the existing business workflow. The issued invoice page serves an A4 PDF from its saved snapshot, with view, download, and native file sharing where available.
- Customers and payments have compact record cards on mobile and full tables on desktop. Payments support reference, account, method, and allocations, followed by a separate confirmation step. Finance shows permitted account balances and expenses and can save expense drafts.
- The employee manifest is separate from the public manifest. It starts in the employee workspace and does not install an offline cache.

## Verification

- ESLint passed with two existing login navigation warnings. TypeScript and the Next.js production build passed. Vitest passed all 26 tests.
- The isolated Playwright suite passed all eight scenarios. The compiled app passed four public and access control scenarios. The authenticated scenario was skipped against the compiled app because dedicated live test credentials were unavailable.
- Authenticated mobile checks use synthetic records in isolated PostgreSQL and a local authentication fixture. The normal browser login and ODEM role and permission checks run against that fixture. The live Supabase bootstrap credentials were rejected.
- Chromium checks cover widths of 320, 360, 375, 390, 412, 430 and 768 pixels. English and French navigation and the desktop breakpoint are covered. A 320px route sweep opened 28 employee views with no page-level horizontal overflow.
- Role and workflow checks cover all six seeded roles, access denial, shortcut reorder and reload persistence, product creation, image preview, packaging, invoice pricing and issuance, PDF download, stock operations, and recording a payment draft.
- The local screenshots use demonstration data.

## Remaining limits

Camera capture, device sharing, iOS Safari, and Android Chrome still need checks on actual hardware. The image preview was checked in the browser. Upload to the live Supabase Storage bucket still needs a configured test account and storage environment. PDF rendering is generated on request from issued invoice snapshots. ODEM's existing reference allocation at draft creation is retained.

Stock adjustment approvals and payment evidence uploads need their own backend workflows. Existing administrative pages with wide audit, procurement, or analytical tables use contained scrolling. The route sweep checked their layout. It did not verify every business operation in those modules.
