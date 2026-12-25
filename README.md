<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packages/brand/logo/logo-dark.svg">
    <img src="packages/brand/logo/logo-light.svg" alt="AquaEcho" width="320">
  </picture>
</h1>

Vibration on your wrist that helps blind and low-vision swimmers hold a straight line, count lengths and review their swims.

**[Visit the website: aqua-echo.vercel.app](https://aqua-echo.vercel.app/)**

[![CI](https://github.com/AdityaSeth777/AquaEcho/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/AdityaSeth777/AquaEcho/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-0b5cad)](LICENSE.md)
[![Status: alpha](https://img.shields.io/badge/status-alpha-b45309)](#project-status)
![Platforms: web, iOS, watchOS, Android and Wear OS](https://img.shields.io/badge/platforms-web%20%7C%20iOS%20%7C%20watchOS%20%7C%20Android%20%7C%20Wear%20OS-333)
[![Accessibility: WCAG 2.2 AA target](https://img.shields.io/badge/accessibility-WCAG%202.2%20AA%20target-1a7f37)](#privacy-security-and-safety)

> **In development.** Guidance has only been tested on synthetic data, never in a pool. AquaEcho is an aid. It does not detect walls and does not replace a tapper, lifeguard or coach.

## Contents

1. [What it does](#what-it-does)
2. [Project status](#project-status)
3. [Who uses it](#who-uses-it)
4. [Architecture](#architecture)
5. [How guidance works](#how-guidance-works)
6. [Main flows](#main-flows)
7. [Data model](#data-model)
8. [API](#api)
9. [Privacy, security and safety](#privacy-security-and-safety)
10. [Repository layout](#repository-layout)
11. [Get started](#get-started)
12. [Testing](#testing)
13. [Deployment](#deployment)
14. [Contributing](#contributing)
15. [Further reading](#further-reading)
16. [Licence](#licence)

## What it does

| Feature | Website | iPhone | Android | Apple Watch | Wear OS |
|---|:-:|:-:|:-:|:-:|:-:|
| Live guidance and length counting | | Yes | Yes | Yes | Yes |
| Practise the cues | Yes | Yes | Yes | Yes | Yes |
| Works without a network | | Yes | Yes | Yes | Yes |
| Swim history, goals and achievements | Yes | Yes | Yes | | |
| Coach access | Yes | Yes | Yes | | |
| Profiles for under 18s | Yes | Yes | Yes | | |
| Save to Apple Health or Health Connect | | Yes | Yes | Yes | Through the phone |
| Swim reminders | | Yes | Yes | | |
| Optional AI summary of a swim | Yes | Yes | Yes | | |
| Download your data | Yes | | | | |

### The cues

| Cue | Vibration | Meaning |
|---|---|---|
| Veering left | One long pulse | Steer right |
| Veering right | Two short pulses | Steer left |
| Back on course | One light tap | Carry on |
| Length counted | One light tap | Optional, off by default |
| Guidance paused | Four quick pulses | AquaEcho has lost track of your heading |

Cues differ by rhythm, not strength, so they can be told apart in water. Phones and Wear OS watches can also play them as tones through earphones.

## Project status

| Part | State |
|---|---|
| API and database rules | Working and tested locally. Not deployed |
| Website and dashboard | Working and tested in a browser. Goes live when `prod-deploy` is updated. Until then, [aqua-echo.vercel.app](https://aqua-echo.vercel.app/) shows the previous version |
| Android phone app | Builds. Screens tested in a browser. Not yet run on a phone |
| iPhone app | Written. Screens tested in a browser. Not yet built with Xcode or run on a phone |
| Wear OS app | Builds. Not yet run on a watch |
| Apple Watch app | Written. Not yet built with Xcode or run on a watch |
| Motion detection | Swift and Kotlin libraries that agree on shared synthetic recordings |
| Apple and Google sign-in | Written. Needs credentials before it can be tried |

## Who uses it

```mermaid
flowchart LR
  swimmer(["Swimmer, 18 or over"])
  guardian(["Parent or guardian"])
  coach(["Coach"])

  subgraph AquaEcho
    guide["Swim with guidance"]
    practise["Practise the cues"]
    review["Review swims and progress"]
    goals["Set goals"]
    pair["Pair a watch"]
    invite["Invite or remove a coach"]
    child["Add a child and give consent"]
    export["Download or delete data"]
    view["View a swimmer's swims, totals and goals"]
  end

  swimmer --> guide & practise & review & goals & pair & invite & export
  guardian --> child
  guardian -->|"for their child"| review & goals & pair & invite & export
  coach -->|"only while linked"| view
```

- **Children have no sign-in.** Their guardian owns the profile and gives consent. This is switched off until legal review is done.
- **Coaches can only read.** They never see achievements or AI summaries, and lose access as soon as the link ends.

### A swimmer's first week

```mermaid
journey
  title From sign-up to the first review
  section Set up
    Create an account: 4: Swimmer
    Read the safety notice: 3: Swimmer
    Connect the watch: 4: Swimmer
    Practise the cues on land: 5: Swimmer
  section Swim
    Start and hear the countdown: 4: Swimmer
    Feel a cue and correct course: 5: Swimmer
    Finish and save: 4: Swimmer
  section Afterwards
    Review each length: 5: Swimmer
    Give a coach a code: 4: Swimmer, Coach
    Talk through the week: 5: Swimmer, Coach
```

The scores are design targets, not research results.

## Architecture

### The whole system

```mermaid
flowchart TB
  subgraph body["On the swimmer"]
    aw["Apple Watch app<br/>SwiftUI"]
    wear["Wear OS app<br/>Compose"]
    phone["iPhone and Android app<br/>Expo, React Native"]
  end
  web["Website and dashboard<br/>Next.js, static files"]

  subgraph cf["Cloudflare"]
    api["API<br/>Hono on Workers"]
    ai["Workers AI<br/>optional"]
  end

  subgraph google["Google Firebase"]
    auth["Authentication"]
    db[("Firestore<br/>Europe")]
  end

  health["Apple Health or<br/>Health Connect"]

  aw <-->|"token out, test recordings back"| phone
  wear <-->|"token out, test recordings back"| phone
  aw -->|"upload swims"| api
  wear -->|"upload swims"| api
  phone -->|"all changes"| api
  web -->|"all changes"| api
  phone -->|"sign in"| auth
  web -->|"sign in"| auth
  db -->|"live reads, checked by rules"| phone
  db -->|"live reads, checked by rules"| web
  api -->|"transactions"| db
  api -->|"check tokens"| auth
  api -->|"calculated facts only"| ai
  aw -->|"write only"| health
  phone -->|"write only"| health
```

**The ideas behind it**

- **Guidance never needs a network.** Detection and cues run entirely on the watch or phone.
- **Local first.** A swim is saved on the device, then uploaded. The device picks its ID, so sending it twice is harmless.
- **One door for writing.** Apps read Firestore directly for live updates, but every change goes through the API.
- **No invented numbers.** "Not measured" is stored as `null` and shown in words, never as zero.
- **Thin apps over shared code.** Rules about swims live in tested libraries, not in screens.

### How the code fits together

```mermaid
flowchart TB
  subgraph apps["Apps"]
    web["apps/web"]
    mobile["apps/mobile"]
    api["apps/api"]
    watch["apps/mobile/targets/AquaEchoWatch"]
    wear["native/wear"]
  end
  subgraph ts["TypeScript packages"]
    client["client<br/>data hooks, offline queue"]
    apiclient["api-client"]
    core["core<br/>pace, goals, facts, cues"]
    schema["schema<br/>the API contract"]
    tokens["tokens<br/>colours, spacing, logo"]
  end
  subgraph native["Native libraries"]
    guide["aqua-guide<br/>Expo module"]
    swift["AquaMotion<br/>Swift"]
    kotlin["aquamotion and device<br/>Kotlin"]
  end
  fixtures[("fixtures<br/>shared test recordings")]

  web --> client & tokens
  mobile --> client & tokens & guide
  api --> core
  client --> apiclient & core
  apiclient --> schema
  core --> schema
  guide --> swift & kotlin
  watch --> swift
  wear --> kotlin
  fixtures -.->|"tests"| swift & kotlin & core
```

Arrows show the main path. The apps also import `api-client`, `core` and `schema` directly.

### Technology

| Area | Choice |
|---|---|
| Website | Next.js 16, exported as static files, with a three.js home page |
| Phone app | Expo SDK 58, React Native, Expo Router |
| Apple Watch | SwiftUI, HealthKit workout session, Core Motion |
| Wear OS | Compose for Wear OS, foreground service, SensorManager |
| API | Hono on Cloudflare Workers, Zod validation |
| Data and sign-in | Firestore and Firebase Authentication |
| Tooling | pnpm workspaces, Turborepo, strict TypeScript, Vitest, Playwright |

### The home page

The home page is one 3D scene that the reader dives through by scrolling. The code is in [apps/web/src/deep](apps/web/src/deep/scene.ts).

```mermaid
flowchart LR
  sea["The sea<br/>AquaEcho's original home page"] --> pool["A swimmer drifts,<br/>feels a cue, and returns"] --> watch["A watch that plays<br/>the cue you press"] --> lengths["A swim drawn<br/>length by length"] --> gate["Back at the surface,<br/>the logo as a gate"]
```

- **The sea answers.** Rings of light spread from the name, and the pointer leaves glowing ripples.
- **It is decoration.** All the words are ordinary HTML, and the page works without WebGL.
- **It can be paused,** which also brings back the normal pointer. For people who ask their device for less motion, it shows still pictures instead.
- **It steps aside.** People who ask for more contrast get plain black behind the words.
- **It adapts.** On a slow device the picture gets softer instead of stuttering.

## How guidance works

Fifty times a second, the device works out which way the swimmer's body or forearm is pointing. The first few seconds of each length fix its heading, and later samples are compared with that.

```mermaid
flowchart LR
  sensors["Motion sensors<br/>50 times a second"] --> heading["HeadingTracker<br/>direction on the level"]
  heading --> window["Average over 2.5 s<br/>smooths out strokes"]
  window --> detector{"SwimDetector"}
  detector -->|"off by more than 15° for 1 s"| veer["Veer cue<br/>repeats every 4 s"]
  detector -->|"turned by more than 120°"| length["Length counted"]
  detector -->|"directions disagree"| pause["Paused cue"]
  detector --> strokes["Strokes and rests"]
  veer & length & pause --> player["Vibration or tone"]
  length & strokes --> save["Swim record"]
```

- **No compass is used,** because steel in pool walls bends it. Slow sensor drift matters less, as each length sets its own heading.
- **The veer angle is adjustable** in Settings: 10, 15 or 25 degrees.
- **Raw motion stays on the device.** A swimmer can choose to keep a recording for testing and share it themselves.

### Detector states during a length

```mermaid
stateDiagram-v2
  [*] --> Settling
  Settling --> OnCourse: heading fixed after about 5.5 s
  OnCourse --> Veering: off course for 1 s
  Veering --> Veering: cue again every 4 s
  Veering --> OnCourse: within half the limit for 1 s
  OnCourse --> Paused: heading lost
  Veering --> Paused: heading lost
  Settling --> Paused: sensor gap
  OnCourse --> Settling: turn, length counted
  Veering --> Settling: turn, length counted
  Paused --> Settling: turn, length counted
  OnCourse --> [*]: finish
  Veering --> [*]: finish
  Paused --> [*]: finish
```

A length that was paused still counts, but its veering is saved as "not measured".

### A swim on a watch

```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Countdown: Start swim
  Countdown --> Ready: Cancel
  Countdown --> Swimming: 10 seconds pass
  Swimming --> Saving: Finish
  Saving --> Done
  Done --> Ready
  Swimming --> Recovered: app or watch stops
  Recovered --> Ready: lengths so far are kept
```

## Main flows

### Guided swim and upload

```mermaid
sequenceDiagram
  actor S as Swimmer
  participant W as Watch
  participant Q as Queue on the watch
  participant A as API
  participant D as Firestore
  participant P as Phone or website

  S->>W: Start swim
  W-->>S: Countdown
  loop Every length
    W-->>S: Cues when off course
    W->>Q: Save a draft of the lengths so far
  end
  S->>W: Finish
  W->>Q: Replace the draft with the full swim
  Note over W,A: Now, or when next opened online
  W->>A: PUT /v1/sessions/{id}
  A->>D: One transaction: swim, totals, achievements
  A-->>W: Saved
  W->>Q: Remove the swim
  D-->>P: Live update
```

If the reply is lost, the watch sends the same ID again and the first copy wins. If the swim was deleted in the meantime, the API answers `410` and the watch drops it.

### Pair a watch from the phone

```mermaid
sequenceDiagram
  actor S as Swimmer
  participant P as Phone
  participant W as Watch
  participant A as API

  S->>P: Connect my watch
  P->>W: Is AquaEcho there?
  W-->>P: Yes
  P->>A: POST /v1/devices
  A->>A: Store only a hash of the token
  A-->>P: Token
  P->>W: Token
  alt Watch stored it
    W-->>P: ok
    W->>A: GET /v1/me
    A-->>W: Pool and cue settings
  else No answer
    P->>A: DELETE /v1/devices/{hash}
    P-->>S: Try again
  end
```

### Pair a watch with a code

For a watch whose phone does not have AquaEcho.

```mermaid
sequenceDiagram
  actor S as Swimmer
  participant W as Watch
  participant A as API
  participant B as Website or phone

  S->>W: Show a code
  W->>A: POST /pair/start
  A-->>W: Code, and a secret only this watch knows
  S->>B: Type the code
  B->>A: POST /v1/devices/approve
  loop Every 5 seconds, for up to 10 minutes
    W->>A: POST /pair/claim with code and secret
    A-->>W: Not yet
  end
  W->>A: POST /pair/claim
  A-->>W: Token, once only
```

### Give a coach access

```mermaid
sequenceDiagram
  actor S as Swimmer
  actor C as Coach
  participant A as API
  participant D as Firestore

  S->>A: POST /v1/links/invite
  A-->>S: Code, valid for 24 hours
  S->>C: Shares the code
  C->>A: POST /v1/links/accept
  A->>D: Create link, delete code, write audit record
  C->>D: Read swims, totals and goals
  D->>D: Rules check for an active link
  D-->>C: Data
  S->>A: DELETE /v1/links/{id}
  A->>D: Mark link as ended
  C->>D: Read again
  D-->>C: Refused
```

### Add a child

```mermaid
sequenceDiagram
  actor G as Guardian
  participant App as Phone or website
  participant A as API
  participant D as Firestore

  G->>App: Name, age group and three statements
  App->>A: PUT /v1/minors/{id}
  A->>A: Is the guardian an adult? Are minors enabled?
  A->>D: Child profile and consent record
  A-->>App: Profile
  G->>App: Switch to the child
  App->>A: Requests carry x-swimmer: minor-{id}
  A->>D: Check the guardian owns this profile
  Note over G,D: Removing the child withdraws consent and deletes their data
```

### Facts and the optional AI summary

```mermaid
sequenceDiagram
  actor S as Swimmer
  participant A as API
  participant M as AI model

  S->>A: POST /v1/sessions/{id}/insight
  A->>A: Calculate facts from measured data
  alt Adult who switched AI on
    A->>M: The facts only, with no name, account or date
    M-->>A: Two or three sentences
    A->>A: Reject it if it contains a number the facts do not
    A-->>S: Summary and facts
  else Anyone else, or the model fails
    A-->>S: The facts
  end
```

### Delete an account

```mermaid
sequenceDiagram
  actor S as Swimmer
  participant App as App
  participant A as API
  participant Ap as Apple
  participant D as Firestore

  S->>App: Delete account
  opt iPhone account made with Apple
    App->>S: Confirm with Apple
    App->>A: One-time Apple code, with the delete request
    A->>Ap: End the Sign in with Apple link
  end
  A->>A: Refuse if sign-in is older than 10 minutes
  A->>D: Mark as being deleted, write audit record
  A->>D: Coach links first, then children, swims and profile
  A->>A: Delete the sign-in
  Note over A,D: An hourly job finishes large accounts
```

If Apple cannot be reached, the account is still deleted and the person is told how to end the link themselves. The website ends the link through Firebase instead.

## Data model

```mermaid
erDiagram
  direction LR
  USER ||--o{ SESSION : swims
  USER ||--o{ STATS : "has totals"
  USER ||--o{ GOAL : sets
  USER ||--o| ACHIEVEMENTS : earns
  USER ||--o{ DEVICE : "pairs"
  USER ||--o{ USER : "is guardian of"
  USER ||--o{ LINK : "is swimmer or coach in"
  USER ||--o{ INVITE : creates
  SESSION ||--|{ LENGTH : contains
  LENGTH ||--o{ VEER : records
  SESSION ||--o| INSIGHT : "may have"

  USER {
    string uid PK
    string displayName
    string ageBand "adult, 13-17 or under-13"
    object pool
    object cues
    boolean aiInsights
    string consentVersion
    string guardianUid "children only"
  }
  SESSION {
    uuid id PK "chosen by the device"
    string startedAt
    string localDate
    number durationS
    number distanceM
    string source "watch, phone or manual"
    string algorithmVersion
  }
  LENGTH {
    number durationS
    number restAfterS
    number strokes "null means not measured"
  }
  VEER {
    number atS
    string direction
    number degrees
  }
  STATS {
    string period PK "week, month or all time"
    number sessions
    number distanceM
    number durationS
  }
  GOAL {
    uuid id PK
    string metric
    string period
    number target
  }
  LINK {
    string id PK "swimmerUid_coachUid"
    string status "active or ended"
  }
  DEVICE {
    string id PK "hash of its token"
    string kind
    string ownerUid
  }
  INVITE {
    string code PK
    string expiresAt
  }
  INSIGHT {
    list facts
    string summary
  }
  ACHIEVEMENTS {
    map items
  }
```

Lengths and veers are stored inside their session. The server also keeps `pairings`, `deletions`, `deletedSessions` and `auditLog`, which no app can read.

## API

Requests under `/v1` need a Firebase sign-in token. A guardian adds `x-swimmer` to act for their child.

| Method and path | Purpose |
|---|---|
| `GET` `PUT` `PATCH` `DELETE` `/v1/me` | Read, create, change or delete your profile |
| `GET /v1/me/export` | Download everything, a page at a time |
| `PUT` `DELETE` `/v1/sessions/:id` | Save or delete a swim |
| `POST /v1/sessions/:id/insight` | Facts about a swim, with an optional AI summary |
| `PUT` `DELETE` `/v1/goals/:id` | Save or delete a goal |
| `POST /v1/links/invite`, `POST /v1/links/accept`, `DELETE /v1/links/:id` | Coach access |
| `PUT` `DELETE` `/v1/minors/:id` | Add or remove a child |
| `POST /v1/devices`, `POST /v1/devices/approve`, `DELETE /v1/devices/:id` | Watches |
| `POST /pair/start`, `POST /pair/claim` | Used by a watch before it is paired. No sign-in, strictly rate limited |
| `GET /health` | Is the API up? |

A watch token is accepted only for reading settings and uploading swims. The request and response shapes are in [packages/schema](packages/schema/src/index.ts).

## Privacy, security and safety

```mermaid
flowchart LR
  subgraph device["Stays on the device"]
    raw["Raw motion"]
    remind["Reminders"]
    token["Watch token"]
  end
  subgraph cloud["Stored in Europe"]
    profile["Profile and settings"]
    swims["Swims, lengths and goals"]
    audit["Consent and access records"]
  end
  subgraph never["Never collected or sold"]
    hr["Health data from other apps"]
    ads["Advertising profiles"]
  end
  device ~~~ cloud ~~~ never
```

- **Health data is write-only.** AquaEcho saves swims to Apple Health or Health Connect and never reads from them.
- **Firestore rules refuse every write from an app.** The API is the only writer.
- **Secrets are never in the repository.** The server's keys are entered with `wrangler secret put`.
- **Backups are encrypted** before they leave the computer making them.
- **Accessibility is tested.** Pages are checked against WCAG 2.2 AA, with 7:1 text contrast.
- **It never fails silently.** If the heading is lost, a distinct cue says so.

Found a security problem? Email [contact@adityaseth.in](mailto:contact@adityaseth.in?subject=AquaEcho%20security) instead of opening an issue.

## Repository layout

```
apps/
  web/            Next.js website and dashboard
  mobile/         Expo app for iPhone and Android
    modules/      aqua-guide: guidance, health and watch link in Swift and Kotlin
    targets/      Apple Watch app
  api/            API on Cloudflare Workers, and the backup tool
packages/
  schema/         Data shapes and limits, shared by every client and the API
  core/           Pace, totals, goals, achievements, facts and cues
  api-client/     Typed API calls
  client/         Live data hooks, offline queue and sign-in messages
  tokens/         Colours, spacing and the logo's shape
  brand/          Draws every icon and logo file
native/
  apple/          AquaMotion library in Swift
  android/        The same library in Kotlin, and code shared by phone and watch
  wear/           Wear OS app
fixtures/         Recordings both libraries are tested against
firebase/         Security rules and emulators
docs/             Setup guide and plan
legacy/           The previous website and iOS app, kept for reference
```

## Get started

You need Node 22 or later, pnpm, Java 21 and the Firebase CLI. No accounts are needed.

```sh
pnpm install
pnpm --filter @aquaecho/firebase emulators                            # terminal 1
pnpm --filter @aquaecho/api dev                                       # terminal 2
NEXT_PUBLIC_USE_EMULATORS=1 pnpm --filter @aquaecho/web dev           # terminal 3
```

Then open <http://localhost:3000>. To build the phone and watch apps, or connect real services, follow [docs/SETUP.md](docs/SETUP.md).

## Testing

```mermaid
flowchart LR
  change["Pull request, or push to dev"] --> unit["Types, unit tests<br/>and bundles"]
  change --> emu["Rules, API and<br/>browser tests"]
  change --> sw["Swift library"]
  change --> kt["Kotlin library"]
  change --> ios["iPhone and<br/>Apple Watch build"]
  change --> and["Android and<br/>Wear OS build"]
```

| Command | Checks |
|---|---|
| `pnpm typecheck` | Types in every package |
| `pnpm test` | Shared logic and the API |
| `pnpm test:rules` | Who can read what, and the API against real Firestore behaviour |
| `pnpm e2e` | The website and phone screens in a browser, including accessibility |
| `swift test` in `native/apple/AquaMotion` | Detection, cues and uploads in Swift |
| `./gradlew test` in `native/android` | The same in Kotlin |

## Deployment

```mermaid
flowchart LR
  repo["Repository"]
  repo -->|"wrangler deploy"| worker["Cloudflare Workers<br/>API and hourly job"]
  repo -->|"push to prod-deploy"| host["Vercel<br/>website"]
  repo -->|"firebase deploy"| rules["Firestore<br/>security rules"]
  repo -->|"Xcode"| apple["App Store<br/>iPhone with Apple Watch"]
  repo -->|"Gradle"| play["Google Play<br/>phone and Wear OS"]
  worker --> store[("Firestore, Europe")]
  rules --> store
```

The API, database rules and apps are not deployed yet. The steps are in [docs/SETUP.md](docs/SETUP.md#connect-the-real-services).

## Contributing

Bug reports, testing and code are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Further reading

- [docs/SETUP.md](docs/SETUP.md): run, configure, build and back up
- [docs/PLAN.md](docs/PLAN.md): decisions, milestones, costs and risks

## Licence

[MIT](LICENSE.md), copyright 2025-2026 [Aditya Seth](https://github.com/AdityaSeth777).
