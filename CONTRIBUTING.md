# Contributing to AquaEcho

Thank you for helping. AquaEcho is used by blind and low-vision people in water, so changes are held to two standards above all: they must be safe, and they must be accessible.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Test it.** Swimmers, coaches and screen reader users can tell us things tests cannot. Email [contact@adityaseth.in](mailto:contact@adityaseth.in?subject=Testing%20AquaEcho).
- **Report a bug.** Search the [issues](https://github.com/AdityaSeth777/AquaEcho/issues) first. Then say what you did, what happened, what you expected, and your device, system version and any screen reader.
- **Suggest a change.** Open an issue before writing a large one, so we can agree on the approach.

**Security problems:** email [contact@adityaseth.in](mailto:contact@adityaseth.in?subject=AquaEcho%20security). Do not open an issue.

**Do not test guidance alone in water.** Have a lifeguard and a tapper or sighted helper with you. It is unproven, and it does not detect walls.

## Set up

Follow [docs/SETUP.md](docs/SETUP.md). The website, API and phone screens run on your computer with no accounts. The [README](README.md#architecture) explains how the parts fit together.

## Make a change

1. Fork the repository and branch from `dev`: `feature/short-name` or `fix/short-name`.
2. Keep the change to one thing.
3. Add or update a test for any change in behaviour.
4. Run the checks for what you touched.
5. Open a pull request into `dev`. Say what changed, why, and how you tested it. Include a screenshot if the screen changed.

| If you changed | Run |
|---|---|
| Any TypeScript | `pnpm typecheck` and `pnpm test` |
| Security rules or the API | `pnpm test:rules` |
| Anything on screen | `pnpm e2e`, after building both bundles as in [ci.yml](.github/workflows/ci.yml) |
| Swift motion code | `swift test` in `native/apple/AquaMotion` |
| Kotlin motion code | `./gradlew test` in `native/android` |

## Rules the code depends on

- **Guidance never needs a network.** Nothing between a sensor and a cue may wait for one.
- **Swift and Kotlin must agree.** Change detection in both, and test both against the same files in `fixtures/`.
- **Say when something was not measured.** Store `null` and show words. Never store or show zero.
- **Apps never write to Firestore.** Changes go through the API, and their shape is defined in `packages/schema`.
- **Raw motion and health data stay on the device.**
- **Never commit secrets, backups or real swimmers' data,** including motion recordings, unless the swimmer has agreed in writing.

## Accessibility

Every screen must work with VoiceOver, TalkBack or a keyboard alone. In particular:

- Text has a contrast of at least 7:1, and still works when enlarged to 200%.
- Meaning never depends on colour, sound or vibration alone.
- Every control has a clear label, and errors say how to fix the problem.

The browser tests catch some problems. Try the change with a screen reader too.

## Commit messages

Start with a verb and say what the change does, in under 72 characters. Explain why in the body if it is not obvious.

```
Pause guidance when the sensor stops for half a second

Cues based on old readings could point the wrong way.
Closes #25
```

## Versions

Releases are tagged `vMAJOR.MINOR.PATCH`, with `-alpha.N` or `-beta.N` before the first pool-tested release. The maintainer creates the tags.

## Licence

Contributions are released under the project's [MIT License](LICENSE.md).
