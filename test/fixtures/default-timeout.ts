// Run by test/default-timeout.test.ts in a `bun test` of its own: its first
// test times out under Bun's default timeout, which would fail the suite.
import { Effect } from "effect"
import { assert, it } from "../../src/index.ts"
import { setDefaultTimeout } from "bun:test"

setDefaultTimeout(100)

let released = false

// Asynchronous: the next test sees it only if it waited for it.
const release = Effect.sleep("20 millis").pipe(Effect.andThen(Effect.sync(() => released = true)))

it.live("a test over Bun's default timeout", () =>
  Effect.acquireRelease(Effect.void, () => release).pipe(
    Effect.andThen(Effect.never)
  ))

it("the next test", () => {
  assert.isTrue(released, "the timed-out test's finalizer ran before the next test")
})
