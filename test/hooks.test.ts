import { Effect } from "effect"
import ownPackage from "../package.json"
import { afterAll, afterEach, assert, beforeAll, beforeEach, describe, expect, it } from "../src/index.ts"

// Hooks that return an Effect run it, as `@effect/vitest`'s do: in a scope of
// its own, closed after the suite (`beforeAll`) or after each test
// (`beforeEach`). A function a hook returns (or its Effect succeeds with) is a
// cleanup, run at the same point, as in Vitest.

const events: Array<string> = []

describe("beforeAll returning an Effect", () => {
  beforeAll(() =>
    Effect.acquireRelease(
      Effect.sync(() => events.push("all acquired")),
      () => Effect.sync(() => events.push("all released"))
    )
  )

  it("runs it before the suite's tests, and keeps its scope open", () => {
    assert.deepStrictEqual(events, ["all acquired"])
  })

  it("for every test of the suite", () => {
    assert.deepStrictEqual(events, ["all acquired"])
  })
})

describe("after a suite whose beforeAll returned an Effect", () => {
  it("its scope closed after the suite", () => {
    assert.deepStrictEqual(events, ["all acquired", "all released"])
  })
})

describe("beforeEach returning an Effect", () => {
  const each: Array<string> = []

  beforeEach(() =>
    Effect.acquireRelease(
      Effect.sync(() => each.push("acquired")),
      () => Effect.sync(() => each.push("released"))
    )
  )

  it("runs it before the test", () => {
    assert.deepStrictEqual(each, ["acquired"])
  })

  it("and closes its scope after the test", () => {
    assert.deepStrictEqual(each, ["acquired", "released", "acquired"])
  })
})

describe("hooks returning a cleanup", () => {
  const cleanups: Array<string> = []

  beforeAll(() => () => {
    cleanups.push("all")
  })
  beforeEach(() => Effect.succeed(() => cleanups.push("each")))

  it("runs the beforeEach cleanup after the test", () => {
    assert.deepStrictEqual(cleanups, [])
  })

  it("before the next one", () => {
    assert.deepStrictEqual(cleanups, ["each"])
  })

  afterAll(() => {
    // Bun runs `afterAll` hooks in the order they were registered, so the
    // beforeAll's cleanup (registered first) has run by now.
    assert.deepStrictEqual(cleanups, ["each", "each", "all"])
  })
})

describe("a beforeEach scope", () => {
  const open: Array<string> = []

  beforeEach(() =>
    Effect.acquireRelease(
      Effect.sync(() => open.push("resource")),
      () => Effect.sync(() => open.pop())
    )
  )
  afterEach(() => {
    assert.deepStrictEqual(open, ["resource"], "still open in the test's afterEach")
  })

  it("closes after the test's afterEach hooks, as in Vitest", () => {
    assert.deepStrictEqual(open, ["resource"])
  })
})

describe.concurrent("a beforeEach in concurrent tests", () => {
  let acquired = 0
  let releasedCount = 0

  beforeEach(() => Effect.acquireRelease(Effect.sync(() => acquired++), () => Effect.sync(() => releasedCount++)))

  it("runs for one", async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(acquired).toBeGreaterThan(0)
  })

  it("and for another", () => {
    expect(acquired).toBeGreaterThan(0)
  })

  afterAll(() => {
    assert.strictEqual(releasedCount, 2)
  })
})

describe("plain hooks", () => {
  let value = 0

  beforeAll(async () => {
    await Promise.resolve()
    value = 1
  })
  beforeEach(() => {
    value += 1
  })

  it("still run as Bun's", () => {
    assert.strictEqual(value, 2)
  })
})

describe("a plain beforeEach returning a cleanup", () => {
  const cleaned: Array<number> = []
  let runs = 0

  beforeEach(() => {
    runs++
    return () => cleaned.push(runs)
  }, { timeout: 1_000 })

  it("runs it after the test", () => {
    assert.deepStrictEqual(cleaned, [])
  })

  it("before the next", () => {
    assert.deepStrictEqual(cleaned, [1])
  })
})

describe("a beforeEach in Bun's done-callback form", () => {
  let runs = 0

  beforeEach((done) => {
    setTimeout(() => {
      runs++
      done()
    }, 1)
  })

  it("is left to Bun", () => {
    assert.strictEqual(runs, 1)
  })
})

describe("a beforeAll in Bun's done-callback form", () => {
  let ready = false

  beforeAll((done) => {
    setTimeout(() => {
      ready = true
      done()
    }, 1)
  })

  it("is left to Bun", () => {
    assert.isTrue(ready)
  })
})

it("a hook whose Effect fails or times out fails its suite, and its scope closes", () => {
  const run = Bun.spawnSync([process.execPath, "test", `${import.meta.dir}/fixtures/hook-failure.ts`], {
    stdout: "pipe",
    stderr: "pipe"
  })
  const output = run.stderr.toString()
  assert.strictEqual(run.exitCode, 1)
  expect(output).toContain("beforeAll failed")
  expect(output).toContain("beforeEach failed")
  // Bun lists only failures when it runs under an agent, so count them; the
  // last suite's test checks that every scope closed.
  expect(output).toMatch(/^ 1 pass$/m)
  expect(output).toMatch(/^ 4 fail$/m)
  // A hook its timeout ended is interrupted later; that is not another error.
  expect(output).not.toContain("Unhandled error")
}, 20_000)

it("a defect a timed-out hook raises when interrupted is still reported", () => {
  const run = Bun.spawnSync([process.execPath, "test", `${import.meta.dir}/fixtures/hook-interrupt-defect.ts`], {
    stdout: "pipe",
    stderr: "pipe"
  })
  // Bun reports on stderr; Effect's logger writes to the console's stdout.
  const output = run.stdout.toString() + run.stderr.toString()
  assert.strictEqual(run.exitCode, 1)
  // Logged as an error when the hook's fiber ends (the hook had already failed
  // by its timeout). Bun 1.4.3 and 1.4.5 also report the late rejection as an
  // "Unhandled error between tests", which a hook dropping every rejection
  // after its release would lose; the 1.4.6 canary reports none, so this is
  // checked on the Bun CI pins only.
  expect(output).toMatch(/ERROR \(#\d+\)[\s\S]*the interrupted hook died/)
  if (`bun@${Bun.version}` === ownPackage.packageManager) {
    expect(output).toContain("Unhandled error between tests")
  }
}, 20_000)
