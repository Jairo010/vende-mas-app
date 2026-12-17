# 0029. One navigation per tap

- **Status**: Accepted
- **Date**: 2026-12-10

---

## Context

A quick double tap on a day, a card or a button opened the same screen twice: going back showed it
again. A double tap on back left two screens. Expo Router pushes on every call, and a tap is
delivered twice before the new screen covers the first one.

## Decision

- Every screen navigates through `useAppRouter` (`src/shared/hooks/use-app-router.ts`), Expo
  Router's router with one change: `push`, `navigate`, `replace`, `back`, `dismiss`,
  `dismissTo` and `dismissAll` are ignored for `NAVIGATION_LOCK_MS` (500 ms, longer than a screen
  takes to slide in) after any of them ran, anywhere in the app, and always when the screen asking
  is no longer the one in front (`navigation.isFocused()`): a slower second tap, or one that waited
  while the phone was busy, lands on a screen the first tap already left. The first tap wins; the
  second does nothing. Found on the emulator, where taps queue more than half a second apart.
- A move the app makes right after another one, not on a tap (back and then replace after a
  prospect merges into a registered customer), uses `router.direct`, Expo Router's own.
- The root layouts keep Expo Router's `useRouter`: their redirects (login, branch, a notification
  opening a visit) are not taps and must never be skipped.
- ESLint forbids importing `useRouter` or `router` from `expo-router` elsewhere, so new screens
  get the guard without thinking about it.
- Saving twice is already prevented apart: the save buttons are busy while their request runs.

## Consequences

- Within half a second of a navigation, another tap does nothing: tapping again works.
- Tests reset the lock before each test (`jest.setup.ts`).
