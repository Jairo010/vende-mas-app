# 0027. One collection across several invoices, and no rescheduling to past days

- **Status**: Accepted, amended by ADR 0033 (no more choosing an invoice; the oldest goes first)
- **Date**: 2026-12-09
- **Related**: API ADR 0053 (one collection across several documents), API ADR 0054 (no
  rescheduling to past days), API ADR 0044 (payment balances).

---

## Context

A customer with a $40 and a $200 invoice who hands over $60 had to be collected invoice by
invoice, and got two receipts. After collecting, the receipt offered "Enviar recibo por WhatsApp",
although the server already sends it by email and WhatsApp on its own. And a visit could be
rescheduled to a day already gone.

## Decision

- **Who the money is for.** With more than one open document, "Registrar cobro" offers
  "Todas las facturas" (default) and "Una factura". Opened from one document, it starts on that
  one.
  - "Todas las facturas": the amount goes, the document due first first, before the next gets
    anything (`splitCollection`, the same rule as the server). Never above the whole debt. The
    preview shows each document before → payment → after, and the customer's debt.
  - "Una factura": as before.
- **Offline.** One local payment per document, all with the same `receipt_id` (SQLite migration
  `0014_payments_receipt_id`; older rows get their own id). One outbox operation, `PAYMENT
  CREATE` with `entityId` = `receiptId`, `customerId`, `receiptId` and the split in `parts` (the
  payment ids it stored). One document keeps the old operation.
  - Its sync status, the pull guard and "discard" act on every payment of the collection;
    discarding gives the money back to every document.
- **Receipt.** The payment screen shows the whole collection: the total, each document's balance
  before and after, and the customer's debt. The "Enviar recibo por WhatsApp" button is gone
  (and `payment-receipt.ts`, `whatsapp-phone.ts`): the customer gets one receipt by email and
  WhatsApp from the server.
- **Rescheduling.** `VisitEntity.assertCanRescheduleTo` refuses a day before today
  (`VISIT_RESCHEDULE_TO_PAST`), also offline. Earlier days still to come and today are fine. The
  date picker already starts at today.

## Consequences

- The API must be deployed first (API ADR 0053): an older one rejects `customerId` and `parts`.
- The payments list still shows one row per document; each opens the whole collection.
