# Book Keeper Demo Parity Status

Tracks parity against the Book Keeper intro/demo workflow (`F1`–`F15` + Rules 1–6).

| Feature ID | Status | Test File | Notes |
|---|---|---|---|
| **Alt+T Fix** | **DONE** | `scripts/shortcuts-period-test.mjs` | `Alt+T` now opens `AllTransactionsView` (filterable by type, party, date, amount, user, double-click to edit, CSV export). `CoreBooksView` (Trial Balance, P&L, Balance Sheet, Day Book, Ledger) moved to Reports section (`corebooks`) in left sidebar. |
| **F14 (Integrity, Rounding, Audit, RBAC)** | **DONE** | `scripts/f14-integrity-test.mjs`, `scripts/integration-e2e-test.mjs` | DPAPI keystore outside `data/`, 12h signed Bearer tokens, 5-try/5-min PIN lockout (audited), single atomic SQLite TX, half-up rounding + `Round Off` ledger, `old_json`/`new_json` audit log, extended `verifyBooksInvariants`, 1,000-op × 5-seed property test. |
| **F1 (Install & First Launch)** | **DONE** | `scripts/f1-f2-and-recovery-test.mjs`, `package.json` (`electron:build`), `electron/main.cjs` | 3-choice Start Screen (`CompanyStartWizard.jsx`: Create / Open Existing / Open Sample Company with 20 items & 30 bills + reset), NSIS `.exe` built (`release-build/Billbook Pro Setup 1.10.86.exe`, 166.48 MB, `deleteAppDataOnUninstall: false`). Clean Windows 11 VM `.exe` test pending. |
| **F2 (Create Company)** | **DONE** | `scripts/f1-f2-and-recovery-test.mjs` | Full Create Company wizard + default ledgers (`Cash`, `Bank A/Cs`, `Sales A/C`, `Purchases A/C`, `Round Off`) with zero Trial Balance; `visibleItemFields` hides/shows Warehouse, Secondary Unit, Batch/Expiry, Serial fields in `InventoryView.jsx`; 16-char recovery code w/ 5-try 15-min lockout, step-up Owner PIN on key export/restore, localhost-only admin routes, Settings > About > Licenses. |
| **F3 (Party Master)** | **DONE** | `scripts/f3-f4-test.mjs` | Unified Customer (`Sundry Debtors`) & Supplier (`Sundry Creditors`) in `ClientModal.jsx` + `ClientsView.jsx`: `accountType`, `displayName`, multiple `shippingAddresses`, `creditPeriodDays`, `creditLimit` + `creditLimitCheck`, `remarks`, balanced `opening_balance` ledger posting (`Opening Balance Adjustment`), duplicate check & `/api/clients/merge`. |
| **F4 (Item Master & F2 Inline)** | **DONE** | `scripts/f3-f4-test.mjs` | `InventoryView.jsx` + `POST /api/products` support `minOrderQty`/`reorderQty`, `openingStock` (posts FY-start `stock_movement`), `purchaseRate`/`salesRate`/`mrp`/`hsn`/`unit`, F2 toggles, and `QuickItemModal.jsx` (`F2` shortcut inside `PosQuickSale.jsx` & `InvoiceGenerator.jsx`). |
| **F5 (Purchase Voucher)** | **BUILT** | `scripts/purchase-lines-test.mjs` | `PurchaseBills.jsx` exists; needs F14 atomic SQLite ledger posting check. |
| **F6 (Sales Voucher & Low-Stock)** | **BUILT** | `scripts/pos-engine-test.mjs`, `scripts/integration-e2e-test.mjs` | `F8` & `Shift+F8` POS work with Composition 0% tax + declaration; low-stock warning on save pending. |
| **F7 (Payment Against Bills)** | **PENDING** | `scripts/purchase-payments-test.mjs` | `F5` opens Payment tab; bill-by-bill open purchase allocation UI pending. |
| **F8 (Custom Expense Accounts)** | **BUILT** | `scripts/accounting-vouchers-test.mjs` | `Alt+E` Expense & 26 groups exist; custom ledger creation under any group pending. |
| **F9 (Receipt Against Bills)** | **BUILT** | — | `F6` opens `ReceiptVoucher.jsx`; bill allocation & ageing tie-out verification pending. |
| **F10 (Journal Voucher)** | **DONE** | `scripts/accounting-vouchers-test.mjs` | `F7` opens Journal; unbalanced Dr/Cr save blocked. |
| **F11 (Estimate & Convert)** | **BUILT** | — | `Alt+F5` opens Quotation/Estimate; non-posting & double-convert lock test pending. |
| **F12 (Party Ledger Statement)** | **BUILT** | `scripts/client-ledger-test.mjs` | `CoreBooksView` Ledger Statement tab + `ClientPaymentHistory`; opening + running balance tie-out pending. |
| **F13 (All Transactions, Reports, Dashboard)** | **DONE** | `scripts/integration-e2e-test.mjs` | `Alt+T` All Transactions + `CoreBooksView` + `Dashboard` implemented. |
| **F15 (E2E Parity Script)** | **PENDING** | `scripts/integration-e2e-test.mjs` | Core E2E passes; full 14-step Book Keeper demo replay pending F1–F12 completion. |
