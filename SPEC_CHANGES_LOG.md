    # Implementation Notes: BUILD_SPEC_POS_GST_ACCOUNTING.md

    Tracks all changes made to `Free-GST-Billing-Software` per `BUILD_SPEC_POS_GST_ACCOUNTING.md` (excluding Section 13's 13 open questions, which are deferred until answered).

    ---

    ## Section 1 — UI Shell, Navigation, Keyboard Shortcuts & Global Reporting Period (Spec 6.1, 6.2)

    ### Background Changes
    - **`src/utils/reportingPeriod.js`** *(new)*: Pure financial-year / preset / custom reporting period helpers (`defaultReportingPeriod`, `presetReportingPeriod`, `normalizeReportingPeriod`, `inReportingPeriod`, `formatDisplayDate`).
    - **`src/utils/shortcuts.js`** *(new)*: Book Keeper-compatible shortcut registry (`SHORTCUT_PANEL_ITEMS`) and `matchShortcut()` covering `Alt+F1`, `Alt+F2`, `Alt+E`, `Alt+I`, `F4`–`F9`, `Shift+F8`, `Alt+F4`, `Alt+F5`, `Alt+F8`, `Alt+F9`, `Alt+T`, `Alt+M`, `Alt+S`, `Ctrl+K`, `Ctrl+/`.
    - **`src/store.js`**: Added `getReportingPeriod`, `setReportingPeriod`, `REPORTING_PERIOD_CHANGED_EVENT`, `getClassicLayout`, `setClassicLayout`, `CLASSIC_LAYOUT_CHANGED_EVENT`.
    - **`scripts/shortcuts-period-test.mjs`** *(new)*: Unit tests for reporting period and shortcut matching.

    ### UI Changes
    - **`src/components/ShortcutPanel.jsx`** *(new)*: Right-hand desktop shortcut panel with `Alt+F1` Switch Company, `Alt+F2` Reporting Period (`From` / `To` date inputs), and Book Keeper-style shortcut buttons (`Alt+E`, `Alt+I`, `F4`–`F9`, `Shift+F8`, `Alt+F4/F5/F8/F9`, `Alt+T/M/S`).
    - **`src/components/ReportingPeriodModal.jsx`** *(new)*: `Alt+F2` modal for preset FY/month/today/all-time and custom date range selection.
    - **`src/index.css`**: Added `.app-classic` dense 3-pane desktop theme and `.shortcut-panel` styles (responsive: hides shortcut panel below 1120px).
    - **`src/App.jsx`**: Wired `classicLayout` toggle, `reportingPeriod` state, unified `matchShortcut()` global keydown handler, `<ShortcutPanel />`, and `<ReportingPeriodModal />`.

    ---

    ## Section 2 — Accounting Vouchers & Accounts (Spec 4.5, 8.2: AC-01, AC-06, AC-07, AC-08, AC-09, AC-13)

    ### Background Changes
    - **`src/utils/accountingVouchers.js`** *(new)*: 26 standard `STANDARD_ACCOUNT_GROUPS`, integer paise helpers (`toPaise`/`fromPaise`), `validateVoucher`/`cleanVoucher`/`buildLedgerEntries` for Contra (`F4`), Journal (`F7`), Income (`Alt+I`), Payment (`F5`), and `findDuplicateParties` (`AC-13`).
    - **`server.js`**: Added `GET /api/vouchers`, `POST /api/vouchers`, `DELETE /api/vouchers/:id` storing in `data/vouchers/`.
    - **`src/store.js`**: Added `getAllVouchers`, `saveVoucher`, `deleteVoucher` and included `vouchers` in `DATA_SAVED_PATHS`.
    - **`scripts/accounting-vouchers-test.mjs`** *(new)*: Unit tests for 26 groups, paise precision, Contra/Journal/Income/Payment validation, and duplicate party detection.

    ### UI Changes
    - **`src/components/AccountingVouchers.jsx`** *(new)*: Dedicated tabs for Contra (`F4`), Journal (`F7`) with live Dr/Cr balance check, Income (`Alt+I`), Payment (`F5`), and Chart of Accounts (26 groups + duplicate party alerts).
    - **`src/App.jsx`**: Wired `vouchers` view and `F4`/`F5`/`F7`/`Alt+I` shortcuts directly to `AccountingVouchers`.

    ---

    ## Section 3 — POS Quick-Sale & Cash Sessions (Spec 6.3, 8.3: SL-02, SL-03, SL-11, SL-12)

    ### Background Changes
    - **`src/utils/posEngine.js`** *(new)*: `parseScanInput` (`3*ITEM` multiplier), `computePosCart` (paise-exact tax-inclusive/exclusive cart math), `computeSplitPayment` (Cash/UPI/Card/Credit/Gift Card + change due), `computeDenominationsTotal`, and `buildCashSessionSummary` (X/Z report).
    - **`server.js`**: Added `GET /api/cash-sessions` and `POST /api/cash-sessions` storing in `data/cash-sessions/`.
    - **`src/store.js`**: Added `getCashSessions`, `saveCashSession`, `getHeldBills`, `saveHeldBills`.
    - **`scripts/pos-engine-test.mjs`** *(new)*: Unit tests for scan parsing, POS cart math, split payment, denominations, and cash session summary.

    ### UI Changes
    - **`src/components/PosQuickSale.jsx`** *(new)*: Keyboard/scanner-driven POS counter screen (`Shift+F8`), walk-in `Cash Sale` default + phone lookup, split payment, Hold/Resume bills (`SL-11`), and Cash Session Open/Close with denomination counter & Z-report (`SL-12`).
    - **`src/App.jsx`**: Wired `pos` view (`Shift+F8`) to `PosQuickSale`.

    ---

    ## Section 4 — Inventory Extensions: Categories, Stock Enquiry & Variants (Spec 8.5: IN-02, IN-03, IN-05)

    ### Background Changes
    - **`src/utils/inventoryExtensions.js`** *(new)*: `extractCategories`, `buildVariantMatrix` (Size × Colour SKU/barcode generator), and `filterStockEnquiry` (multi-token fuzzy search).
    - **`scripts/inventory-extensions-test.mjs`** *(new)*: Unit tests for categories, variant matrix, and stock enquiry filtering.

    ### UI Changes
    - **`src/components/InventoryQuickModals.jsx`** *(new)*: `CategoryManagerModal` (`Alt+M`) and `StockEnquiryModal` (`Alt+S`).
    - **`src/App.jsx`**: Wired `Alt+M` and `Alt+S` shortcuts to open the Category Manager and Stock Level Enquiry modals globally.

    ---

    ## Section 5 — GST Health Check & Composition CMP-08 Helper (Spec 8.6: GS-02, GS-09)

    ### Background Changes
    - **`src/utils/gstHealthCheck.js`** *(new)*: `runGstHealthCheck` (duplicate invoice numbers, invalid GSTIN, missing HSN, place-of-supply mismatch) and `computeCmp08Summary` (quarterly Composition Scheme turnover & 1% tax split).
    - **`scripts/gst-health-test.mjs`** *(new)*: Unit tests for GST health check rules and CMP-08 calculation.

    ### UI Changes
    - **`src/components/GstHealthPanel.jsx`** *(new)*: Collapsible GST Health Check & CMP-08 summary card.
    - **`src/components/GSTReturns.jsx`**: Embedded `<GstHealthPanel bills={bills} profile={profile} />` above warnings.

    ---

    ## Deferred Items (Pending Section 13's 13 Open Questions)
    The following spec items depend on the 13 client questions and are intentionally left for the next session once answered:
    1. Composition vs Regular scheme default (Q1)
    2. Multi-branch separate GSTIN vs single entity & inter-branch transfers (Q2, Q7)
    3. Apparel item code parser (`JEA_JNS_710_SAM BL`) & variant grouping convention (Q3)
    4. Cashier count / shared PCs / RBAC roles (Q4)
    5. Hardware ESC/POS thermal & label printer models (Q5)
    6. Cloud sync / offline retention & multi-branch sync (Q6, Q13)
    7. Payment modes, Windows 7/10/11 target, UI language defaults, CA portal, Loyalty/Gift cards (Q8–Q12)


---

## Section 6 — Client Requirements from Section 13 (1% Composition, 3 Branches, Shared-PC Cashiers, Loyalty, Gift Cards, Thermal & CA Export)

### Background Changes
- **`src/utils/branches.js`** *(new)*: `DEFAULT_BRANCHES` (3 branches), `validateBranch`, `validateStockTransfer`, `transitionTransfer` (approval-gated `requested -> approved -> received`), and `getBranchStockMap` (consolidated stock across all 3 branches).
- **`src/utils/staffAuth.js`** *(new)*: `STAFF_ROLES` (`owner`, `manager`, `cashier`, `ca`), `canApproveTransfer`, `validateStaffMember`, `findStaffByPin` for shared-PC cashier switching and owner/manager approval PINs.
- **`src/utils/loyaltyAndOffers.js`** *(new)*: `DEFAULT_CUSTOMER_GROUPS` (`Walk-in`, `Regular Customer` 5%, `VIP / Wholesale` 10%), `groupDiscountForClient`, `computeEarnedPoints`, `computeRedeemValue`, `validateGiftCard`, `redeemGiftCardBalance`, and `getCustomerPurchaseHistory`.
- **`server.js`**: Added `/api/branches`, `/api/stock-transfers`, `/api/staff`, and `/api/gift-cards` endpoints.
- **`src/store.js`**: Added branch, stock transfer, staff, gift card, active branch/staff, and customer group helpers.
- **`scripts/branches-staff-loyalty-test.mjs`** *(new)*: Unit tests for branches, approval-gated stock transfers, staff PINs/roles, loyalty, gift cards, and purchase history.

### UI Changes
- **`src/components/BranchStaffModals.jsx`** *(new)*: `BranchTransferModal` (request + Owner/Manager PIN approval + consolidated 3-branch stock table) and `CashierSwitchModal` (quick PIN switcher + staff manager for shared counter PCs).
- **`src/components/InventoryQuickModals.jsx`**: `StockEnquiryModal` (`Alt+S`) now shows per-branch stock columns (`BR1`, `BR2`, `BR3`) alongside Total Stock.
- **`src/components/PosQuickSale.jsx`**: Added 1% Composition Scheme handling (`0%` tax collected on POS bills + Composition declaration on thermal receipts), Customer Group auto-discount, Loyalty Points earn/redeem, Gift Card issue/redeem, Customer Purchase History modal, and `Pay & Print Thermal (80mm)`.
- **`src/components/GstHealthPanel.jsx`**: Added `Export for CA` one-click JSON export (bills, CMP-08 1% summary, GST health issues).
- **`src/App.jsx`**: Added top-bar Branch Selector (`All Branches` / `BR1` / `BR2` / `BR3`), `Transfers` button, and active Cashier PIN switcher pill.
