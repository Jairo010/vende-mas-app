# 0034. A transfer needs the photo of its receipt

- **Status**: Accepted
- **Date**: 2026-12-14
- **Related**: ADR 0033 (customer payments), ADR 0031 (permissions).

---

## Context

The office will validate transfers in the CRM, so each one needs its receipt. Customers often send
the picture to the seller, who then has it in the gallery instead of in front of the camera.

## Decision

- A transfer is not registered without its photo, from the camera or from the gallery. The form
  and the local repository check it. For a check it stays optional; cash has none.
- With a transfer chosen and no photo, the payment screen does not close (back arrow, Android back
  button, iOS swipe). Changing the method frees it, so a wrong tap does not trap the seller.
- The gallery is the system picker, which asks for no permission. Pictures are compressed like the
  camera's, which also turns any format into JPEG or PNG, the ones the API takes.

## Consequences

- The API does not require the photo: older apps may still send transfers without it, and after
  five failed uploads the sync sends the payment without its photo rather than losing it.
