# 0031. Permissions up front, and the bottom of the screen

- **Status**: Accepted
- **Date**: 2026-12-11

---

## Context

Two things showed up in the first release APK:

- The phone asked for each permission only when an action needed it, and a refused GPS did not
  stop anything: a visit started and finished without a location. Managers rely on that location.
- Android now draws the app under the phone's own buttons (edge to edge). Screens without a tab
  bar or a footer showed their last row and the "Nueva visita" button half under those buttons.

## Decision

### Permissions

- The app needs two permissions: **location** (start and finish a visit, a store's location,
  the optimal route) and **camera** (store and receipt photos). The photo gallery is not used.
- **After signing in**, while one of them was never asked on this phone, a screen says what each
  one is for and, on "Continuar", the phone asks them one after the other. Once answered, given or
  not, the screen does not come back. It follows the visit that still needs its next one
  (ADR 0015), on top of it.
  - Only with a session, and its branch chosen. The signed-in area also mounts for a moment without
    one; opening this screen then sent the user back and forth between it and the login, without
    end (fixed on 2026-12-14, `__tests__/app/opening-navigation.test.tsx`).
- **Each action checks its permission first** (`usePermissionGate`): starting or finishing a
  visit, saving a store's location (from its card or a quick prospect), opening the optimal route,
  and taking a photo. Without it the action does not happen, and a message says why:
  - refused, but the phone can still ask: "Permitir" asks again;
  - refused for good (the phone no longer shows its dialog): "Abrir ajustes" opens the app's page
    in the phone settings.
- Only the **permission** blocks. A GPS that is switched off, or slow inside a shop, still lets
  the visit start or finish without a location, with the warning as before: the seller cannot fix
  that on the spot.
- Layers: `DevicePermission` and `PermissionStatus` in core, `IPermissionsPort` with its Expo
  adapter (expo-location, expo-image-picker, `Linking.openSettings`), `useDevicePermissions` in
  application, the message in presentation.

### Bottom of the screen

- A screen whose list reaches the bottom of the phone (no tab bar, no footer) ends with a
  `BottomEdge`: the background color behind the phone's buttons, and a short fade just above
  them, so rows seem to leave through the bottom of the screen. The list leaves room for it
  (`useBottomScrollPadding`), so its last row always clears the buttons. Screens with a footer
  keep it: the footer already stops above the buttons.
- The route's map, spread over the whole screen, stops above the phone's buttons instead of
  fading, so the map's own logo stays in sight.
- The day's "Nueva visita" is a round "+" (it keeps its name for screen readers), above the
  phone's buttons. The tabs keep the labeled button: the tab bar already sits under it.
