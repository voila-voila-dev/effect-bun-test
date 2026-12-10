// Run by test/timeout-reporting.test.ts in a `bun test` of its own: its tests
// outlive the timeout given to them, which would fail that suite.
import { Effect } from "effect"
import { it } from "../../src/index.ts"

it.live("a test over its own timeout", () => Effect.never, 50)

it.live(
  "a test over its own timeout whose finalizer dies",
  () =>
    Effect.acquireRelease(Effect.void, () => Effect.die(new Error("the finalizer died"))).pipe(
      Effect.andThen(Effect.never)
    ),
  50
)
