# 0039. One task per customer and week, and skeletons while loading

- **Status**: Accepted
- **Date**: 2026-12-17
- **Related**: ADR 0028 (month view), ADR 0037 (one active task), API ADR 0067.

---

## Context

A customer with several invoices had several collection visits. Besides, the lists stayed blank while
the phone read its database or downloaded for the first time, and then their content popped up.

## Decision

- `planActiveVisits` follows the API: a new task takes the place of the pending one of its week, of
  any type. Those of other weeks stay and the seller is not asked about them.
- A collection visit not started yet lists all the customer's open documents (`OpenReceivables`).
- Every screen that reads data shows a skeleton with the shape of what comes (`skeletons.tsx`), and
  the content fades in over it (`FadeInView`).
- `FadeInView` animates a plain opacity. Entering animations may leave a view unseen when the screen
  turns (ADR 0028). Both respect the phone's reduced motion setting.
- `useFirstLoad`: an empty list during the first sync since the app opened shows as loading, not as
  empty.

## Consequences

- A list that is really empty shows its skeleton until that first sync ends.
- A new screen uses these components instead of returning nothing while it loads.
