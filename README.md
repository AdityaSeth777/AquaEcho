<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packages/brand/logo/logo-dark.svg">
    <img src="packages/brand/logo/logo-light.svg" alt="AquaEcho" width="320">
  </picture>
</h1>

Vibration on your wrist that helps blind and low-vision swimmers hold a straight line, count lengths and review their swims.

> **In development.** Guidance has only been tested on synthetic data, never in a pool. AquaEcho is an aid. It does not detect walls and does not replace a tapper, lifeguard or coach.

## What works today

| Part | State |
|---|---|
| API and database rules | Working and tested locally. Not deployed |
| Website and dashboard | Working and tested locally. Not deployed |
| iOS and Android app | Accounts, swims, goals, coaching, offline saving, live guidance, reminders and health sync. Screens tested in a browser. Not yet run on a phone |
| Motion detection | Swift and Kotlin libraries that agree on shared synthetic recordings |
| Apple Watch and Wear OS apps | Written and checked by the compiler as far as possible without Xcode or Android Studio. Not yet run on a watch |

## Layout

```
apps/web        Next.js site and dashboard, exported as static files
apps/mobile     Expo app for iOS and Android, and the Apple Watch app
apps/api        TypeScript API on Cloudflare Workers
packages/       Shared schema, logic, data hooks, API client, design tokens and logo
native/         Motion detection in Swift and Kotlin, and the Wear OS app
fixtures/       Recordings that both motion libraries are tested against
firebase/       Security rules and emulators
legacy/         The previous website and iOS app, kept for reference
```

See [docs/SETUP.md](docs/SETUP.md) to run it and [docs/PLAN.md](docs/PLAN.md) for the full plan.

## License

[MIT](LICENSE)
