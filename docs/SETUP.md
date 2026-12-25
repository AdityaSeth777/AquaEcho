# Setup

## Run it locally (no accounts needed)

Needs Node 22 or later, pnpm, Java 21, and the Firebase CLI.

```sh
pnpm install
pnpm --filter @aquaecho/firebase emulators          # terminal 1
pnpm --filter @aquaecho/api dev                     # terminal 2
NEXT_PUBLIC_USE_EMULATORS=1 pnpm --filter @aquaecho/web dev          # terminal 3, http://localhost:3000
EXPO_PUBLIC_EMULATOR_HOST=127.0.0.1 pnpm --filter @aquaecho/mobile start   # terminal 4
```

Emulator data is lost when the emulators stop.

## Tests

| Command | Checks |
|---|---|
| `pnpm typecheck`, `pnpm test` | Shared logic and API |
| `pnpm test:rules` | Security rules, and the API against real Firestore behaviour |
| `pnpm e2e` | Web and mobile in a browser. Build both first, as in `.github/workflows/ci.yml`. Add `WEB_PORT=3100` if port 3000 is in use |
| `swift test` in `native/apple/AquaMotion` | Motion detection, Swift |
| `./gradlew test` in `native/android` | Motion detection, Kotlin |

## Connect the real services

### 1. Firebase

1. Create a project on the free plan. Create Firestore in **eur3 (Europe)**. The location cannot be changed later.
2. Turn on Email/Password, Google and Apple sign-in. Add the website's domain to the authorised domains.
3. Deploy the security rules **before** anyone signs up:
   `cd firebase && firebase deploy --only firestore --project YOUR_PROJECT_ID`
4. Register a web app and note its settings.
5. Create a service account key with the **Cloud Datastore User** and **Firebase Authentication Admin** roles only.

### 2. Cloudflare API

Edit the top-level `vars` in `apps/api/wrangler.jsonc`:

| Setting | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | Your project ID |
| `ALLOWED_ORIGINS` | The website's address, with no trailing slash |
| `MINORS_ENABLED` | Keep `false` until legal review and guardian consent are done |
| `AI_MODEL` | A Workers AI text model available on the free plan. Empty means AI is off |

Then, in `apps/api`:

```sh
wrangler login
wrangler secret put FIREBASE_CLIENT_EMAIL
wrangler secret put FIREBASE_PRIVATE_KEY
wrangler deploy --env=""
```

**Sign in with Apple on iPhone.** Apple requires an app to end its link when an account is deleted. Create a Sign in with Apple key in the Apple Developer site, then add three more secrets the same way: `APPLE_TEAM_ID`, `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`. Without them, accounts are still deleted, and people are told how to end the link themselves.

### 3. Backups

The free Firestore plan has no managed backups. This saves an encrypted copy of the database:

```sh
export BACKUP_KEY=...   # make one with: openssl rand -base64 32
export FIREBASE_PROJECT_ID=... FIREBASE_CLIENT_EMAIL=... FIREBASE_PRIVATE_KEY=...
pnpm --filter @aquaecho/api backup save /path/outside/this/repo/2027-01-01.aqb
pnpm --filter @aquaecho/api backup check FILE     # can it be read?
pnpm --filter @aquaecho/api backup restore FILE   # only into an empty project
```

- Keep the key in a password manager, away from the files. Without it a backup cannot be opened.
- Never put backups in this repository or in GitHub Actions artifacts, because the repository is public.
- Each backup reads every document once, which counts towards the 50,000 free reads a day.
- Delete backups after 30 days. After a restore, delete again any account that was deleted since the backup was made.
- Sign-in accounts are separate: `firebase auth:export accounts.json`. Treat that file as a secret too.

### 4. Website

The website is on Vercel at <https://aqua-echo.vercel.app/>, and deploys when `prod-deploy` is updated. In the Vercel project's settings, before the first deployment from this layout:

| Setting | Value |
|---|---|
| Root Directory | `apps/web`, with "Include files outside the root directory" on |
| Framework | Next.js, with the default build command |
| Node.js version | 22 or later |
| Environment variables | Those in `apps/web/.env.example`. Without them the site works, but says accounts are not open yet |

Also add `https://aqua-echo.vercel.app` to the API's `ALLOWED_ORIGINS` and to Firebase's authorised domains.

### 5. Apps

Copy `.env.example` to `.env.local` in `apps/web` and `apps/mobile` and fill it in. These values are public by design.

| Optional setting in `apps/mobile/.env.local` | Turns on |
|---|---|
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | "Continue with Google" on phones. For Android, also add the app's SHA-1 in Firebase |
| `EXPO_PUBLIC_SITE_URL` | The privacy page that Android's Health Connect opens |
| `APPLE_TEAM_ID` | Signing for the iPhone and Apple Watch apps |

**Never commit the service account key or paste it into a chat.** It gives full access to every user's data. Enter it only through `wrangler secret put`.

## Build the phone and watch apps

The app id is `com.aquaecho.app`. It cannot change after the first store release, so settle it before then. It is in `apps/mobile/app.json` and `native/wear/build.gradle.kts`, and must be the same in both.

**iPhone and Apple Watch** (needs Xcode and CocoaPods):

```sh
cd apps/mobile
npx expo prebuild --clean
npx expo run:ios --device
```

The watch app is built with the iPhone app. Its code is in `targets/AquaEchoWatch`. Edit it there, never in the generated `ios` folder. To run it alone, open `ios/AquaEcho.xcworkspace` and choose the `AquaEchoWatch` scheme. Run prebuild again after changing `.env.local`, `app.json` or `targets`.

**Android** (needs Android Studio): `npx expo prebuild --clean`, then `npx expo run:android --device`.

**Wear OS:** run the Android prebuild first, because it creates the debug key both apps must share. Then:

```sh
cd native/wear
EXPO_PUBLIC_API_URL=https://your-api ./gradlew installDebug
```

Release builds of the phone and Wear OS apps must be signed with the same key, or they cannot find each other.

## Collect motion recordings

Detection has to be tuned on real swims. In the watch app or on the phone's swim screen, turn on the setting that keeps a motion recording, swim, then finish. A watch sends its recording to the paired phone, where it appears in Settings to share or delete. Nothing is uploaded.

Only add a recording to `fixtures/` with the swimmer's written consent, because the repository is public.

## Logo and icons

The mark is defined once, as `logo` in `packages/tokens/src/index.ts`. After changing it, redraw every icon, favicon, share image and README logo with:

```
pnpm --filter @aquaecho/brand generate
```

Set `NEXT_PUBLIC_SITE_URL` (for example `https://your-domain`) when building the website for release. Link previews and the sitemap need the full address.
