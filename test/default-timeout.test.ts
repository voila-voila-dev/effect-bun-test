import { expect, it } from "../src/index.ts"

// Bun's own timeout (no timeout passed to the test) ends the test, but only the
// wrapper can interrupt the Effect behind it. The fixture's first test times
// out; its second checks that the fiber was interrupted and its finalizer ran.
it("interrupts the Effect of a test Bun's default timeout ended, and runs its finalizers", () => {
  const run = Bun.spawnSync([process.execPath, "test", `${import.meta.dir}/fixtures/default-timeout.ts`], {
    stdout: "pipe",
    stderr: "pipe"
  })
  const output = run.stderr.toString()
  expect(run.exitCode).toBe(1)
  expect(output).toContain("(fail) a test over Bun's default timeout")
  // Bun lists only failures when it runs under an agent, so count them.
  expect(output).toMatch(/^ 1 pass$/m)
  expect(output).toMatch(/^ 1 fail$/m)
  expect(output).not.toContain("Unhandled error")
}, 20_000)
