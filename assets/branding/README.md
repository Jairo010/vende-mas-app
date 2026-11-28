# Qkwi Ventas — brand assets

Symbol "Crecimiento": a Q whose tail is a sales line rising out of the circle.
Colors come from `src/theme/palette.ts`: carmine red `#EB1414` (primary `0 84% 50%`),
carbon black `#171717` (foreground `0 0% 9%`) and white. Wordmark: **Qkwi** in Inter ExtraBold +
**Ventas** in Inter Medium, converted to outlines (no font needed to open the SVGs).

## Folders

| Folder              | What is inside                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `source/`           | Master SVGs (vector, edit or scale these).                                               |
| `logos/symbol/`     | Symbol without letters, transparent PNG, red / black / white, 256–2048 px.               |
| `logos/horizontal/` | Symbol + "Qkwi Ventas" side by side, 512 / 1024 / 2048 px wide.                          |
| `logos/stacked/`    | Symbol above "Qkwi Ventas", 512 / 1024 / 2048 px wide.                                   |
| `logos/app-icon/`   | Rounded app icon for presentations, the web or documents.                                |
| `app/`              | Files read by `app.json` (icon, Android adaptive icon, splash, favicon, iOS 26 `.icon`). |
| `store/`            | Files uploaded by hand to Google Play Console and App Store Connect.                     |

Color variants: `on-light` (for white backgrounds), `on-dark` (for black backgrounds), `black` and
`white` (single color: printing, stamps, photos).

## What goes where in the stores

### Google Play Console (Store presence → Main store listing)

| Field             | File                                             | Required size                           |
| ----------------- | ------------------------------------------------ | --------------------------------------- |
| App icon          | `store/google-play/icon-512.png`                 | 512 × 512 PNG, up to 1 MB               |
| Feature graphic   | `store/google-play/feature-graphic-1024x500.png` | 1024 × 500 PNG/JPG, no alpha            |
| Phone screenshots | take them from the app (see below)               | 2–8, 16:9 or 9:16, 320–3840 px per side |

### App Store Connect (App Information / version page)

| Field                   | File                                                   | Required size                             |
| ----------------------- | ------------------------------------------------------ | ----------------------------------------- |
| App icon                | taken from the build (`app/icon.png`, `app/qkwi.icon`) | 1024 × 1024, no alpha (already flattened) |
| Spare copy of the icon  | `store/app-store/icon-1024.png`                        | 1024 × 1024                               |
| iPhone 6.9" screenshots | take them from the app                                 | 1320 × 2868 (or 1290 × 2796), 1–10        |

Screenshots are real captures of the app, not artwork: take them on an emulator or simulator with
demo data (the 6.9" size covers every iPhone; iPad screenshots are not needed because
`supportsTablet` is off).

## App files (`app/`, referenced by `app.json`)

- `icon.png`: 1024 × 1024 opaque, legacy icon for iOS and the base for Expo.
- `qkwi.icon/`: iOS 26 Liquid Glass icon (Icon Composer format): white symbol layer over a red gradient.
- `adaptive-foreground.png` / `adaptive-background.png`: Android adaptive icon. The symbol stays inside
  the 66 dp safe circle, so no launcher mask cuts it.
- `adaptive-monochrome.png`: Android 13+ themed icons (only the alpha is used).
- `splash-icon.png` (white, light mode, red background) / `splash-icon-dark.png` (red, dark mode, black background).
- `favicon.png`: 48 × 48 for the web build.

To change the logo, edit the SVGs in `source/` and export again at the same sizes and names.

## Building and submitting (`eas.json`)

App identity: name **Qkwi Ventas**, `com.codeteg.ventas` on both stores, deep-link scheme `qkwiventas`.
Version numbers live on EAS (`appVersionSource: remote`); `production` bumps them on every build.

Values to check or fill before the first store build:

- `EXPO_PUBLIC_API_BASE_URL` (`preview` and `production`) is set to `https://fuerza-servicio.codeteg.com`: no trailing slash, the API paths already start with `/`.
- `submit.production.ios`: `ascAppId` (App Store Connect → App Information → Apple ID) and `appleTeamId`.
- `submit.production.android`: put the Google Play service account key at
  `secrets/google-play-service-account.json` (git-ignored). The first Android upload must be done by
  hand in Play Console; after that `eas submit` works. Builds go to the internal track as a draft.
- `GOOGLE_MAPS_ANDROID_API_KEY`: create it as an EAS environment variable (not in `eas.json`) and
  restrict the key to `com.codeteg.ventas` + the SHA-1 shown by `eas credentials`.

```bash
npx eas-cli@latest login
npx eas-cli@latest init                      # links the project, adds extra.eas.projectId and owner
npx eas-cli@latest build -p android --profile production
npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios --profile production
```
