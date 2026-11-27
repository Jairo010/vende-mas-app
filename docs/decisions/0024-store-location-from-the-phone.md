# 0024. The store's location from the phone

- **Status**: Accepted
- **Date**: 2026-11-28
- **Related**: API ADR 0049 (who set a customer's location), app ADR 0023.

---

## Context

A store's location was only set by the first check-in, and silently. Sellers want to register
it, or fix a wrong one, while standing at the store, without opening a visit.

## Decision

- The customer screen gets a "Ubicación del local" card. It offers "Ver en el mapa" when the
  store has a location, and "Registrar ubicación aquí" (or "Actualizar con mi ubicación") always.
  The old "Abrir mapa" shortcut moved into the card.
- The phone's GPS is read on demand (`useCurrentLocation`), and the point is shown in a sheet
  before saving:
  - It shows the accuracy, with a warning beyond 50 m.
  - It offers to read the GPS again.
  - When the store already has a location, it asks "¿Reemplazar la ubicación actual?".
- Saving goes through `useSetCustomerLocation`, which calls the existing
  `ICustomerRepositoryPort.update` with only `latitude` and `longitude`. That queues
  `CUSTOMER UPDATE`, and the server records who set the location and when.
- Without a GPS fix, nothing is saved and the seller is told why (permission, GPS off, no signal).

## Consequences

- A seller can correct a location registered from the street. The CRM shows who did it.
- The server refuses the change for a customer the seller does not manage. That operation is
  rejected in the sync screen, as for any other edit.
