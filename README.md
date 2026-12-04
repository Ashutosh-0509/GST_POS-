# Billbook Pro — Offline-First POS, GST Billing & Double-Entry Accounting

Desktop POS, GST billing, inventory, and double-entry accounting application built on **Electron + React + Node.js + Encrypted SQLite** (`better-sqlite3-multiple-ciphers`).

---

## Architecture & Security

- **Local Database:** Encrypted SQLite (`books.db` using SQLCipher in WAL mode) with atomic transactions across vouchers, double-entry `ledger_entries`, `stock_movements`, `stock_balances`, `audit_log`, and `change_log`.
- **Key Management:** Database encryption key and 12-hour HMAC-SHA256 session secret are stored in **Windows DPAPI** (`%LOCALAPPDATA%\FreeGSTBilling\secrets.dpapi`), outside the `data/` folder, with Owner-only recovery key export/restore.
- **Role-Based Staff PINs:** Scrypt-hashed staff PINs (`Owner`, `Branch Manager`, `Cashier`, `Accountant / CA`), mandatory first-run Owner PIN setup, one-time Owner recovery code, 5-attempt / 5-minute per-device PIN lockout, and server-side Bearer token enforcement.
- **Multi-Branch & Sync (Planned):** Branch selector, consolidated 3-branch stock enquiry, approval-gated branch stock transfers, and an offline `change_log` outbox with UUIDv7 IDs and idempotent batch endpoints (`/api/sync/*`; cloud sync server planned).

---

## Core Capabilities

- **POS & Sales:** Fast keyboard/scanner POS (`Shift+F8`), walk-in cash sales, split payments (Cash / UPI / Card / Credit / Gift Card), hold/resume bills, cash register open/close with denominations & X/Z reports, and 80mm thermal receipt printing.
- **GST & Compliance:** Regular GST (CGST/SGST/IGST/UTGST) and **1% Composition Scheme** (Bill of Supply with zero tax + statutory declaration, CMP-08 summary, CA JSON export, GST Health Check, GSTR-1 / GSTR-3B / GSTR-2B).
- **Accounting & Books:** 26 standard account groups, Contra (`F4`), Payment (`F5`), Receipt (`F6`), Journal (`F7`), Sale (`F8`), Purchase (`F9`), Expense (`Alt+E`), Income (`Alt+I`), All Transactions (`Alt+T`), Trial Balance, Profit & Loss, Balance Sheet, Day Book, Ledger Statement, and Verify Books integrity checks.
- **Customer Offers & History:** Configurable customer-group discounts, loyalty points earn/redeem, gift cards, and per-customer purchase history.
- **Backups:** Automatic daily local snapshots (with SQLite WAL checkpointing) and one-click restore.

---

## Running Locally

```bash
npm install
npm run build
npm run server          # Runs backend + UI at http://localhost:47371
# or as Electron desktop app:
npm run electron:dev
```

---

## License

MIT License — see [LICENSE](LICENSE). Originally forked from Free GST Billing Software by DiceCodes.
