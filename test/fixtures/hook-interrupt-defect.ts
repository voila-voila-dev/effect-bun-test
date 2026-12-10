// Run by test/hooks.test.ts in a `bun test` of its own: a hook that outlives its
// timeout and raises a defect when it is interrupted.
import { Effect } from "effect"
import { beforeAll, describe, it } from "../../src/index.ts"

describe("a beforeAll whose Effect outlives its timeout and dies when interrupted", () => {
  beforeAll(() => Effect.never.pipe(Effect.onInterrupt(() => Effect.die(new Error("the interrupted hook died")))), 50)

  it("fails the suite", () => {})
})
