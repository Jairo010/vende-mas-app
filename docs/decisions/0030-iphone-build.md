# 0030. iPhone build

- **Status**: Accepted
- **Date**: 2026-12-10

---

## Context

The app ships on iPhone too. The code is shared and never branches on Android except where noted
below, but it had never been built for iOS. Apple asks for things Android does not.

## Decision

- **iPhone only.** `ios.supportsTablet` stays `false`: on an iPad the app runs as an iPhone app.
  `ios.requireFullScreen` is `true`, as `expo-screen-orientation` asks, so the iPad split screen
  never fights the orientation lock.
- **Upright, with the month lying down.** `orientation: portrait` stays in `app.json`, because
  Android has no other way to keep every other screen upright. On iOS the
  `expo-screen-orientation` app delegate answers the allowed orientations at run time and wins
  over `Info.plist`, so the month view (ADR 0028) can still lock to landscape. The config plugin's
  `initialOrientation: PORTRAIT_UP` fits inside `portrait`, so the two settings do not conflict.
  If a lock is ever refused, `lockAsync` errors are swallowed and the month simply stays upright.
  To confirm on the first iPhone build.
- **Privacy manifest.** Apple rejects a build whose required-reason APIs have no declared reason,
  and it does not always read the manifests inside static CocoaPods. `ios.privacyManifests`
  repeats every reason declared by the dependencies (React Native, `expo-constants`,
  `expo-system-ui`, `expo-device`, `expo-file-system`, `react-native-maps`): UserDefaults
  `CA92.1`; file timestamp `C617.1`, `0A2A.1`, `3B52.1`; system boot time `35F9.1`; disk space
  `E174.1`, `85F4.1`. When a native library is added, check its `ios/PrivacyInfo.xcprivacy` and
  add what is missing, or what Apple's email lists after an upload.
- **Map.** `react-native-maps` with no provider shows Apple Maps on iPhone: no key, no cost. The
  Google style (`customMapStyle`) is Android only. "Cómo llegar" and the store pin open Google
  Maps links: the Google Maps app when installed, Safari otherwise.
- **Back.** Where the Android back button is held (a finished visit still needing its next visit),
  the iOS swipe back is turned off too (`gestureEnabled`).
- **Encryption.** `ios.config.usesNonExemptEncryption: false`: only HTTPS, nothing to declare.

## Still to do (outside the code)

- An Apple Developer account for Codeteg, and the app in App Store Connect with
  `com.codeteg.ventas`; then the real `ascAppId` and `appleTeamId` in `eas.json` `submit`.
- `eas build --platform ios` in the cloud (no Mac needed) and tests through TestFlight on a real
  iPhone: Windows has no iOS simulator.
- For the review: a demo seller account with sample data, the privacy policy URL and iPhone
  screenshots.
