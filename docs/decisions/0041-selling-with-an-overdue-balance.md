# 0041. Selling with an overdue balance

- **Status**: Accepted
- **Date**: 2026-12-18
- **Related**: API ADR 0070.

---

## Context

The new sale screen stopped when the customer had an overdue balance, and the only way forward was
to collect it. Sellers lost sales the company wanted to make.

## Decision

- The screen still stops and shows the balance with the button to collect. Below it, "Vender con
  saldo vencido" opens the catalog.
- The review repeats the warning with the amount and says that the office will see it.
- The choice lasts while the screen is open. A draft opened again asks again.
- The order carries `acceptOverdueBalance` only when the customer has something overdue. The server
  works out the amount it keeps.

## Consequences

- The API must be deployed first: an older one rejects the field.
