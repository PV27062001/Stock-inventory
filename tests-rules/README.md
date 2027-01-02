# Firestore rules tests (households)

These run against the **Firebase emulator**, not in `npm test` (which is browser-free Playwright logic
tests). They validate `../firestore.households.rules` — the target security rules for the households
model (`docs/specs/14-households.md`).

## Run

From a scratch dir (keeps the big emulator deps out of the app's `package.json`):

```bash
npm install firebase-tools @firebase/rules-unit-testing firebase
export JAVA_HOME=/path/to/jdk        # the emulator needs Java
# start the emulator detached, wait until 127.0.0.1:8080 answers, then:
node households.rules.test.mjs        # run WITHOUT FIREBASE_EMULATOR_HUB set
```

On Windows the `firebase emulators:exec` hub coordination is flaky; start the emulator with
`firebase emulators:start --only firestore` in the background, wait for the port, and run the test
with the hub env unset so it connects straight to `127.0.0.1:8080`.

## What it checks (21 cases, all passing)

Start-own (sole head) · can't name others as head · non-member can't read the family · head reads all
members · **non-head can't read another member doc** · email-invite join · code join · expired-code
blocked · no-invite blocked · **self-grant head / `caps.family` blocked** · last-head guard · add a
second head · shared data member-only · user doc owner-only · email invite invitee-only.
