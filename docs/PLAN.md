# AquaEcho rebuild plan

Written 2026-12-25 and approved. This is the plan as agreed, kept for its reasons and risks. For what has been built, see the [README](../README.md#project-status).

## 1. What we are building

AquaEcho helps blind, low-vision and competitive swimmers swim straight, know when they have turned, and review their swims.

- **In the water:** a watch (Apple Watch or Wear OS) vibrates when the swimmer veers. A phone in a waterproof pouch is the fallback.
- **Out of the water:** iOS, Android and web apps for setup, history, goals, coaching and insights.
- **Behind it:** one API and one database for every client.

### Decisions made

| Topic | Decision |
|---|---|
| Goal | Public product first; it should also serve a pilot group and work as a portfolio piece |
| Guidance | Watch is primary (watchOS and Wear OS), phone in pouch is the fallback |
| Clients | Expo for iOS and Android, Next.js for web, native Swift and Kotlin for watches |
| Backend | Firebase Auth and Firestore, with a TypeScript API |
| Budget | Free tiers with no payment card on file for hosting |
| Publisher | Company |
| v1 extras | Health sync, goals and achievements, coach accounts, AI insights |
| Launch | Worldwide, in English, metres and yards |
| Under 18s | Allowed, with guardian consent |
| Design | High contrast and bold |

### Not in v1

Payments, social feeds, open-water swimming, poolside cameras, extra languages, and measuring exact distance from the lane rope.

## 2. What we keep from the current code

Keep the name, the concept, the screen list and the rough data model. Rewrite everything else:

- Cues, lap detection and lane tracking are not connected, and "lane position" is really phone tilt.
- All three API routes return mock data.
- Several statistics and achievements are hardcoded.
- There is no VoiceOver support.

The old code stays in place until its replacement works, then it is deleted. Git history keeps it.

## 3. Architecture

```
 Apple Watch (Swift)         Wear OS watch (Kotlin)
      |  WatchConnectivity        |  Data Layer (Android phones only)
      v                           v
 iPhone app (Expo)           Android app (Expo)          Web (Next.js, static)
      \                           |                           /
       \______ HTTPS + Firebase ID token ____________________/
                                  |
                 API: Hono on Cloudflare Workers
                                  |
          +-----------------------+----------------------+
          |                       |                      |
     Firestore               Firebase Auth         Workers AI (opt-in)
```

A watch can also call the API directly over Wi-Fi or mobile data. This is required for Wear OS watches paired with an iPhone, because [Google's Data Layer does not work with iOS](https://developer.android.com/training/wearables/data/data-layer).

### Rules that shape everything

1. **Guidance never needs a network.** Detection and cues run entirely on the watch or phone.
2. **Local first.** A swim is saved on the device, then uploaded. Uploads use an ID created on the device, so retries cannot create duplicates.
3. **All writes go through the API.** Clients may read their own data directly from Firestore, protected by security rules. This gives live updates and offline caching.
4. **Heavy work stays off the server.** The free API plan allows [10 ms of CPU per request](https://developers.cloudflare.com/workers/platform/limits/).
5. **Raw sensor data stays on the device** unless a tester deliberately exports it.
6. **No invented numbers.** If we did not measure it, we do not show it.

### Repository layout

```
apps/
  web/          Next.js: marketing site and signed-in dashboard
  mobile/       Expo: iOS and Android, with the watchOS app in targets/
  api/          Hono on Cloudflare Workers
packages/
  schema/       Zod schemas and shared types; the API contract
  core/         Pace, goals, achievements, units, insight rules
  api-client/   Typed client for web and mobile
  tokens/       Colours, type and spacing for web, mobile, Swift, Kotlin
native/
  apple/        AquaMotion Swift package
  android/      AquaMotion Kotlin library, and code shared by the phone and watch
  wear/         Wear OS app
fixtures/       Recorded swims used to test both motion libraries
firebase/       Security rules, indexes, emulator config
docs/
```

Tooling: pnpm workspaces, Turborepo, strict TypeScript, Vitest, GitHub Actions.

## 4. Swim detection and guidance

This is the hardest and most valuable part, so it is built and tested first.

### What it does

| Feature | Method | Confidence |
|---|---|---|
| Turns and lengths | Rotation pattern, push-off spike, change of heading | High |
| Stroke count and rate | Repeating motion in each stroke | High |
| Distance | Lengths multiplied by pool length | High, if lengths are right |
| Veering | Heading compared with the start of that length, averaged over stroke cycles | **Unproven, especially on the wrist** |
| Nearing the wall | Time and strokes compared with earlier lengths | Experimental, off by default |
| Distance from lane rope | Not attempted | Not possible with these sensors |

A wrist moves constantly while swimming, so heading must be inferred across whole strokes. Metal in the pool can also disturb the compass. This is why there is a go/no-go test in Milestone 1.

### One algorithm, two libraries

The logic is written in Swift and Kotlin. Each phone fallback reuses its platform's library. Both must give the same results on the same recorded swims in `fixtures/`.

### Cues

| Event | Vibration |
|---|---|
| Veering left | One long pulse |
| Veering right | Two short pulses |
| Back on course | One light tap |
| Length counted | Optional light tap |

Patterns differ by rhythm, not strength, so they can be told apart in water. Sensitivity is adjustable. These patterns are a starting point to test with swimmers.

### Platform notes

- **Apple Watch:** runs as a pool-swim workout session. Apple staff say [background vibration is only allowed during an active workout](https://developer.apple.com/forums/thread/52630). Reports also suggest vibration can stop when Bluetooth headphones are connected, so we will test that.
- **Wear OS:** reads the motion sensors directly inside a foreground service. It does not use Health Services, which would ask for body-sensor permissions for data we do not need. Vibration with the screen off is still to be checked on a real watch.
- **Phone in pouch:** touchscreens are unreliable when wet, so it starts with a spoken countdown. iOS may block vibration when the screen is locked, so the test covers both an unlocked screen and wired waterproof earphones.
- **Watch build:** the Apple Watch app is in `apps/mobile/targets/AquaEchoWatch` and the [Expo plugin for Apple targets](https://github.com/EvanBacon/expo-apple-targets) adds it to the iPhone app. The project generates, but has not been built in Xcode yet.

### Safety

- AquaEcho is an aid. It never replaces a tapper, lifeguard or coach, and says so during setup.
- If tracking confidence drops, a distinct cue signals that guidance has paused. It never fails silently.
- Wall warnings stay experimental until proven with supervised testing.
- Early pool tests use sighted swimmers, with a lifeguard present. Blind swimmers join once those pass, with a spotter and tapper.

## 5. Data model (Firestore)

| Path | Contents |
|---|---|
| `users/{uid}` | Name, role, birth year band, units, pool length, cue settings, consent versions |
| `users/{uid}/sessions/{id}` | Start, duration, distance, pool, stroke, device, app and algorithm version, per-length array |
| `users/{uid}/stats/{period}` | Precomputed weekly, monthly and all-time totals |
| `users/{uid}/goals/{id}` | Target, period, progress |
| `users/{uid}/achievements/{id}` | Earned date and the session that earned it |
| `users/{uid}/insights/{sessionId}` | Rule results and optional AI wording |
| `links/{id}` | Coach and swimmer, status, permissions, who approved |
| `guardianships/{id}` | Guardian, minor, consent record |
| `devices/{id}` | Paired watches and push tokens |
| `auditLog/{id}` | Consent, access and deletion events |

Per-length data lives inside the session document. This keeps one swim to one read and well below Firestore's document size limit.

### Free-tier capacity

[Firestore's free plan](https://firebase.google.com/pricing) allows 50,000 reads and 20,000 writes a day.

- About 5 writes per saved swim gives roughly **4,000 swims a day**.
- About 25 reads per dashboard visit gives roughly **2,000 visits a day**.

These are estimates to check during the build. They are ample for a pilot and early launch. Going past them means adding a billing account.

**No managed backups:** the free plan excludes them. We will run a scheduled, encrypted export and test restoring from it.

**Location:** the proposal is a European multi-region, for GDPR. This cannot be changed later, so it needs your explicit approval.

## 6. API

Base path `/v1`. Every request is validated against `packages/schema`.

| Route | Purpose |
|---|---|
| `GET, PATCH /me` | Profile and settings |
| `POST /me/export`, `DELETE /me` | Data export and account deletion |
| `PUT /sessions/{id}` | Save a swim; safe to repeat |
| `DELETE /sessions/{id}` | Remove a swim and update totals |
| `POST, PATCH, DELETE /goals` | Manage goals |
| `POST /links`, `PATCH /links/{id}` | Invite, approve or revoke a coach |
| `POST /guardians/consent` | Guardian approval |
| `POST /devices/pair` | Pair a watch using a short code |
| `POST /sessions/{id}/insight` | Request an AI summary |

- **Totals and achievements** update in the same transaction that saves the swim, because there are no Cloud Functions.
- **Scheduled work** such as reminders, exports and deletions uses Cloudflare cron triggers.
- **Protection:** token checks, rate limits, and a service account key held as a Cloudflare secret.

## 7. Accounts, privacy and safety

### Sign-in

Apple, Google, and email with password. We avoid emailed sign-in links because the free plan allows [only 5 a day](https://firebase.google.com/docs/auth/limits). It allows 150 password resets a day.

### Roles

| Role | Can do |
|---|---|
| Swimmer | Everything on their own data |
| Coach | View linked swimmers' sessions and suggest goals; cannot delete data |
| Guardian | Manage a minor's account, consent and coach links |

Either side can end a coach link at any time, and access stops immediately.

### Under 18s

- A guardian creates and owns the minor's profile, and approves every coach.
- AI insights are off, profiles are private, and there is no direct messaging.
- Age and consent rules vary by country. Under-13s need the strictest checks, so **a lawyer must approve the consent method before minors can join**.
- Minor accounts sit behind a feature flag. If legal review is slow, adults can still launch.

### Health data

- Health permissions are requested only when needed, and the app works without them.
- Health data is [never used for advertising](https://developer.apple.com/app-store/review/guidelines/), and never stored in iCloud.
- Heart rate syncs only if the user opts in, and is never sent to an AI model.
- Users can export and delete everything from inside the app.

## 8. Features by client

| Feature | Watch | Mobile | Web |
|---|---|---|---|
| Start and guide a swim | Yes | Fallback | No |
| Calibrate and practise cues | Yes | Yes | No |
| Latest swim summary | Yes | Yes | Yes |
| Full history and charts | No | Yes | Yes |
| Goals and achievements | No | Yes | Yes |
| Health sync | Writes workout | Yes | No |
| Coach dashboard | No | Basic | Full |
| Guardian controls | No | Yes | Yes |
| AI insights | No | Yes | Yes |
| Marketing, privacy, terms | No | Links | Yes |

### AI insights

1. Rules in `packages/core` calculate facts, such as "pace dropped 6% in the last 200 m".
2. If the user has opted in, a model turns those facts into two or three plain sentences.
3. If the model is unavailable or over its limit, the app shows the facts alone.

Cloudflare Workers AI includes [10,000 free units a day](https://developers.cloudflare.com/workers-ai/platform/pricing/), though some models are excluded from the free plan. Apple requires [explicit permission before sharing personal data with third-party AI](https://developer.apple.com/app-store/review/guidelines/).

## 9. Design

- **Look:** near-black and white with one vivid signal colour, very large type, and one main action per screen.
- **Contrast:** at least 7:1 for text. Colour is never the only signal.
- **Screen readers:** each screen is designed as a spoken order first, then laid out visually.
- **Controls:** at least 48 pt, larger on the swim screen. Text scales to 200% without breaking.
- **Motion:** respects reduced-motion settings. The custom cursor, preloader and heavy 3D scenes are removed.
- **Charts:** each has a text summary and a data table.
- **Standard:** WCAG 2.2 AA throughout, with AAA contrast.

We will design the swim flow, summary, history and coach dashboard first, and you approve those before the remaining screens.

## 10. Milestones

Each milestone ends with something you can use and a check that must pass.

### M0: Foundations
Monorepo, CI, shared schema, design tokens, Firebase project and emulators, API skeleton, security rule tests.
**Done when:** a test user can sign in on web and mobile, and both read the same profile.

### M1: Pool prototype (go/no-go)
A bare iPhone app that records motion and gives cues, then the same Swift library on Apple Watch, then Kotlin on Wear OS. Recordings become `fixtures/`.

Proposed targets:
- Lengths counted correctly at least 98% of the time
- At least 90% of deliberate veers over 15 degrees detected
- No more than one false cue per 100 m
- Swimmers correctly identify at least 95% of cues

**If veering fails on the wrist:** the watch launches with laps, turns and strokes, and veer guidance moves to the body-worn phone.

### M2: Core product
Local storage, upload, history, statistics, settings and units on mobile and web. Account export and deletion.
**Done when:** a swim recorded offline appears once, and correctly, on every client.

### M3: Watch apps
Full watchOS and Wear OS apps with pairing, calibration, cue practice, sync and crash recovery.
**Done when:** both pass the M1 targets over full-length swims, including battery and low-confidence tests.

### M4: Goals and health sync
Goals, achievements, reminders, Apple Health and Android Health Connect.
**Done when:** totals match across the app and both health platforms, with no duplicate workouts.

### M5: Coaches and guardians
Links, permissions, coach dashboard, guardian consent, audit log.
**Done when:** automated tests prove nobody can read data without a current, approved link.

### M6: Insights and new website
Insight rules, opt-in AI wording, and the new marketing site.
**Done when:** every insight traces back to measured data.

### M7: Pilot
A small group that includes blind swimmers and at least one coach. Accessibility audit, security review, legal review.
**Done when:** no open safety or privacy issues remain.

### M8: Launch
Store listings, staged rollout, crash reporting, support process.

M0 and M1 can run side by side. M2 can start before M1 finishes, because it does not depend on the veering result.

## 11. Testing

| Area | Approach |
|---|---|
| Motion libraries | Same recorded swims through Swift and Kotlin |
| Shared logic and API | Unit and integration tests against Firebase emulators |
| Security rules | A test for each role, allowed and denied |
| Web | Playwright, plus automated accessibility checks |
| Mobile | Maestro flows, plus manual VoiceOver and TalkBack passes |
| Guidance | Scripted pool sessions with a written log |

## 12. Costs

| Item | Cost |
|---|---|
| Firebase, Cloudflare, GitHub, Expo | Free within limits |
| Expo cloud builds | [15 iOS and 15 Android](https://expo.dev/pricing); local builds are not counted |
| Apple Developer Program | [99 USD a year](https://developer.apple.com/support/fee-waiver/) |
| Google Play | [25 USD once](https://support.google.com/googleplay/android-developer/answer/6112435) |
| Domain, legal review, test devices, pool time | Varies |

Vercel's free plan is [limited to personal or non-commercial use](https://vercel.com/legal/terms), so a company should not host the product there.

## 13. Main risks

| Risk | Response |
|---|---|
| Veering cannot be detected on the wrist | Test in M1 before building around it; fall back to body-worn phone |
| Cues cannot be felt while swimming | Test several patterns in M1 |
| Swimmers rely on it too much | Safety wording, low-confidence cue, supervised trials |
| Consent rules for minors delay launch | Feature flag; launch to adults first |
| Free limits are exceeded | Usage alerts, few reads per screen, documented upgrade path |
| Data loss without managed backups | Scheduled encrypted export with restore tests |
| Two motion libraries drift apart | Shared recordings run in CI |

## 14. What we need from you

**Before M0**
- Approve this plan, including the European database location.
- Create a Firebase project and a Cloudflare account owned by the company.

**Before M1**
- Install Xcode. For Android, install Android Studio and a newer Java than the version 11 now on this Mac.
- Arrange a waterproof pouch, pool access and a lifeguard.
- Bring an Apple Watch, then a Wear OS watch with an Android phone.

**Start early, because others control the timing**
- Company enrolment with Apple and Google, including business verification.
- A lawyer for privacy terms and consent for minors.
- Contact with a blind sports group or swim club for the pilot.

## 15. Git

- Work happens on `feature/*` branches merged into `dev`.
- `prod-deploy` is not touched until the new website is ready to replace the old one.
- `.git` is 544 MB because old build caches were committed. Shrinking it means rewriting shared history, so it is a separate decision.
