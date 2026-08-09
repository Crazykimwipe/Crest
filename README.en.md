# Crest

[日本語](README.md)

**An adaptive reader that uses semantic chunks and one brake to stay just below the edge of comprehension.**

[Live demo](https://crest-reader.pages.dev/) · Demo GIF is planned for [item 6](docs/next-task.md)

> Current state: an M2 prototype with English/Japanese segmentation, reading, terrain, and
> on-device learning connected end to end. It has not yet demonstrated gains in comprehension
> or reading speed.

## The problem — presenting words faster is not enough

Conventional Rapid Serial Visual Presentation (RSVP) reduces eye movement by showing words
sequentially in one place. Natural reading, however, includes regressions to earlier words when
the reader needs them. [Schotter, Tran & Rayner (2014)](https://doi.org/10.1177/0956797614531148)
found impaired comprehension under an RSVP-like condition that made previously passed words
unavailable for rereading.

Crest therefore starts with a different question: **how can a reader preserve meaningful units,
offer an alternative to rereading, and locate each person's braking point?**

## Design decisions

### One input: the brake

A `pointerdown` anywhere slows the stream immediately; holding reveals the surrounding chunks.
The reader does not need to find a control while overloaded, and the same action becomes an
observation that the current presentation was not yet processable. No brake is treated as an
upper-bound observation, not proof of comprehension.

### No comprehension quiz in the reading loop

A quiz appears to measure understanding directly, but its cadence, question difficulty, and
answering interaction also interrupt the reading task. M2 keeps the loop uninterrupted and learns
only from brakes and holds. Whether that trade-off is correct remains unvalidated and should be
tested comparatively.

### Difficulty becomes terrain

Predicted processing time forms a ridge line. The current position stays at 30% while the terrain
moves past it, showing upcoming load and the path already covered as hills and valleys rather than
a score. Braking is never rendered as a penalty, error color, or failure.

### Explore the limit instead of setting a fixed speed

Cruise speed rises gradually when there is no brake; a brake lowers it immediately and resumes
from a clause boundary. Vocabulary, length, syntax, discourse, and user history estimate display
time for each chunk. This is a control hypothesis that adapts to observed reactions, not evidence
that Crest improves comprehension.

## Architecture

```mermaid
flowchart LR
  Text["English / Japanese text"] --> Worker["Web Worker"]
  Worker --> Engine["@crest/engine<br/>segmentation · terrain · learning"]
  Engine --> Reader["imperative reader<br/>rAF + three DOM layers"]
  Reader --> Events["append-only events"]
  Events --> Profile["on-device profile"]
  Profile --> Engine
  React["React shell<br/>home · result"] --> Reader
```

`packages/engine` is pure TypeScript with zero runtime dependencies. It owns neither the DOM,
the clock, nor vocabulary data. Time and frequency tables are injected, so the same calculations
can run in English/Japanese tests, a Web Worker, or a future UI without bundling user data.

React owns the home and result screens and mounts/unmounts the reader. During reading, the state
machine in `apps/web/src/reader/` drives `requestAnimationFrame` and only changes `transform` and
`opacity` on three prebuilt DOM layers. This boundary avoids per-frame React renders, allocation,
and layout reads.

## Bugs that passed tests

The hardest failures were not crashes. They were **learning bugs that kept producing plausible
numbers**.

- **Censored observations** — no brake means “required time is at most the displayed time,” not
  “required time equals displayed time.” A symmetric average turns shorter scheduled times into
  evidence that a chunk became easier, creating a self-reinforcing acceleration loop.
- **Target leakage 1** — SGD predicted a brake with an EWMA that had already been updated by that
  same brake. The model now preserves the value available at prediction time for each event.
- **Target leakage 2** — recording a new passage before building its terrain instantly made its
  unseen words look familiar. Terrain is now computed before the observation is recorded.
- **Chronological brake attribution** — the same `chunkIndex` can be shown repeatedly. Aggregating
  by index applied one brake to multiple displays; attribution now follows the shown-event sequence.
- **Reduced-motion overlap** — the branch that removed motion also removed the static offsets used
  to separate three chunks while holding, placing them at one coordinate. Static separation now
  wins without reintroducing animation.

Types and the existing tests could remain green in every case. The fixes turned chronology,
observability, and accessibility behavior into explicit tests and checked them against rendered
browser state.

## Measurements

| Evaluation | Result |
|---|---|
| Reading-session observation (item 4) | Not run yet |
| Engine benchmark (item 5) | Not run yet |

The current engineering baseline is 170 automated tests (63 engine + 107 web), type checking, and
a production build under pnpm 9.12.0. Comprehension, speed, and comparative 60 fps results are left
unstated until they are measured.

## Next

- English recognition training synchronized with speech
- A collection for reviewing automatized chunks and expressions
- Importing readable text from a URL

The design source of truth is [docs/design-spec.md](docs/design-spec.md), deployment instructions
are in [docs/deploy.md](docs/deploy.md), and session evidence is recorded in
[docs/journal.md](docs/journal.md).

## Development

```powershell
npx pnpm@9.12.0 install --frozen-lockfile
npx pnpm@9.12.0 dev
npx pnpm@9.12.0 lint
npx pnpm@9.12.0 test
npx pnpm@9.12.0 build
```

MIT License
