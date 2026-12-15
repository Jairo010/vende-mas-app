# 0035. A transfer only needs its photo, and scheduling returns to the tasks

- **Status**: Accepted
- **Date**: 2026-12-15
- **Related**: ADR 0034 (transfer photo), ADR 0033 (customer payments), API ADR 0057.

---

## Context

Typing the transfer number and the bank took sellers too long, and the mandatory photo shows both.
Also, scheduling the next visit of a cancelled one returned to the cancelled visit, where there is
nothing left to do.

## Decision

- A transfer asks for the amount and the photo only. A check still asks for its number and bank.
  What was typed for a check is not sent when the method changes to another one.
- Once the next visit of a closed one is scheduled, both screens close and the seller is back where
  the visit was opened from, normally the tasks of the day. A finished visit that held the seller
  still returns to the agenda (ADR 0015).

## Consequences

- The API must be deployed first: earlier versions reject a transfer without its number and bank.
- Transfers have no number to search by in the CRM: the office validates them with the photo.
