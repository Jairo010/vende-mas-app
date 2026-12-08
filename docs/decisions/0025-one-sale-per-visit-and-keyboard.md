# 0025. One sale per visit, and forms that follow the keyboard

- **Status**: Accepted
- **Date**: 2026-12-07
- **Related**: app ADR 0005 (WhatsApp receipt, removed here), 0014 (come back later), 0023 (sale edits).

---

## Context

Sellers could take a second sale in a visit, or leave for later a visit already sold, by accident.
The server already sends each sale by WhatsApp and email, so sharing it by hand was redundant. On
Android (edge to edge) the keyboard covered the notes, and the date picker went under the phone's
buttons.

## Decision

- Once the visit has a standing sale (`OrderEntity.isStanding`), "Armar venta" and "Cliente
  ocupado" are disabled. The sale is corrected by opening it. A cancelled sale, or one the server
  refused before numbering it, does not count.
- The order screen no longer shares on WhatsApp. Payments keep their receipt.
- `react-native-keyboard-controller` drives the forms: `KeyboardFormScroll` keeps the field in
  sight and `KeyboardDoneBar` adds "Listo". Multiline fields also close with the keyboard's own
  key, so notes have no line breaks. The
  provider is always edge to edge: its detection fails in Expo Go and doubled the bars' margins.
  Sheets grow by the keyboard's height themselves, with React Native inputs (`SheetNotesInput`):
  gorhom's input would also move the sheet.
- Date and time pickers read the insets of their own window (a Modal is another one) and keep
  their buttons out of the scroll. The date picker never confirms a day that cannot be picked.

## Consequences

- The keyboard library is native: development and store builds must be rebuilt.
- Disabling is only in the app's screens: the server still accepts several sales per visit.
