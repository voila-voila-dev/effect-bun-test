import { beforeAll, expect, it } from "../src/index.ts"

// How a test its own timeout interrupted is reported, as `@effect/vitest` 4.2
// reports it; the failing tests run in a `bun test` of their own
// (test/fixtures/timeout-reporting.ts).
let stdout = ""
let stderr = ""

beforeAll(() => {
  const run = Bun.spawnSync([process.execPath, "test", `${import.meta.dir}/fixtures/timeout-reporting.ts`], {
    stdout: "pipe",
    stderr: "pipe",
    timeout: 20_000
  })
  // Every fixture test fails, so the run must have finished with a failure.
  expect(run.exitCode).toBe(1)
  // Bun reports on stderr; Effect's logger writes to the console's stdout.
  stdout = run.stdout.toString()
  stderr = run.stderr.toString()
}, 25_000)

/** What Bun reported for the failed test `name`: its lines before `(fail) name`. */
const failureOf = (name: string): string => {
  const lines = stderr.split("\n")
  const end = lines.findIndex((line) => line.startsWith(`(fail) ${name} [`))
  expect(end).toBeGreaterThan(-1)
  let start = end
  while (start > 0 && !(lines[start - 1] ?? "").startsWith("(fail) ")) start--
  return lines.slice(start, end).join("\n")
}

it("a test over its own timeout fails with that timeout, not an interruption", () => {
  const failure = failureOf("a test over its own timeout")
  expect(failure).toContain("Test timed out after 50ms")
  expect(failure).not.toContain("All fibers interrupted without error")
})

it("a test whose finalizer dies after its timeout fails with the timeout first", () => {
  expect(failureOf("a test over its own timeout whose finalizer dies")).toContain("Test timed out after 50ms")
})

it("a test's failure is logged even when its timeout interrupted it", () => {
  // One error logged per failure: each test's timeout, and the defect a
  // finalizer raised while its test was interrupted.
  expect(stdout.match(/\bERROR \(#\d+\)/g)?.length).toBe(3)
  expect(stdout).toMatch(/ERROR \(#\d+\)[^]*?the finalizer died/)
})
