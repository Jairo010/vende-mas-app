# 0032. Two reasons to cancel, and removing a customer from a visit

- **Status**: Accepted
- **Date**: 2026-12-14
- **Related**: ADR 0013 (failure reasons), ADR 0023 (lost reasons), API ADR 0055.

---

## Context

Sellers cancelled visits with reasons that belong to a visit they made (store closed, nobody to
attend them). And a customer that left could only be removed by starting a visit first.

## Decision

- **Cancelling** offers two reasons: "Sin tiempo en la ruta" and "Otro". The notes are required, as
  before. Visits already cancelled keep showing their reason. The API accepts the longer list still.
- **"Eliminar cliente"** sits with reschedule and cancel in a visit not started. It asks why (the
  fixed list of API ADR 0048) and a detail. It works offline:
  - the visit is cancelled and says "Cliente desactivado" with the detail, also on its cards;
  - the customer leaves the lists, and its other pending sales visits are cancelled on the phone at
    once. Only the visit is queued: the server cancels the others by itself;
  - no visit can be scheduled for it, and its card offers no new visit, sale or billing data;
  - collections stay while it owes (API ADR 0048). Only the CRM brings the customer back.
- In a visit in progress the way is still finishing it as "No le interesa".
- The date picker gets **"En 15 días"** among its quick dates. A quick date that cannot be picked is
  hidden.
- The API of ADR 0055 must be deployed before the app: an older one refuses the removal.
