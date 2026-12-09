import { Context, Effect, Layer, Ref } from "effect"
import { assert, describe, it, layer } from "../src/index.ts"

// Counters built by their layers: a fresh build starts at 0.
class Counter extends Context.Service<Counter, Ref.Ref<number>>()("Counter") {
  static readonly layer = Layer.effect(Counter)(Ref.make(0))
}

class Shared extends Context.Service<Shared, Ref.Ref<number>>()("Shared") {
  static readonly layer = Layer.effect(Shared)(Ref.make(0))
}

// Increments the counter and checks the count it reached.
const counts = <I>(counter: Context.Key<I, Ref.Ref<number>>, expected: number) =>
  Effect.flatMap(counter, (ref) =>
    Effect.map(Ref.updateAndGet(ref, (n) => n + 1), (n) => assert.strictEqual(n, expected)))

for (const [name, makeLayer] of [["layer", layer], ["it.layer", it.layer]] as const) {
  describe(name, () => {
    makeLayer(Counter.layer, { buildPerTest: true })("buildPerTest builds for each test", (it) => {
      it.effect("first test", () => counts(Counter, 1))
      it.effect("second test", () => counts(Counter, 1))

      it.layer(Layer.empty)("nested blocks are built per test too", (it) => {
        it.effect("first nested test", () => counts(Counter, 1))
        it.effect("second nested test", () => counts(Counter, 1))
      })
    })

    makeLayer(Counter.layer)("without buildPerTest the block shares one build", (it) => {
      it.effect("first test", () => counts(Counter, 1))
      it.effect("second test", () => counts(Counter, 2))
    })
  })
}

describe("buildPerTest", () => {
  layer(Shared.layer)("keeps the services of enclosing blocks shared", (it) => {
    it.layer(Counter.layer, { buildPerTest: true })((it) => {
      it.effect("first test", () => Effect.andThen(counts(Shared, 1), counts(Counter, 1)))
      it.effect("second test", () => Effect.andThen(counts(Shared, 2), counts(Counter, 1)))
    })
  })

  describe("releases the services when the test ends", () => {
    const events: Array<string> = []

    class Resource extends Context.Service<Resource, number>()("Resource") {
      static readonly layer = Layer.effect(Resource)(
        Effect.acquireRelease(
          Effect.sync(() => events.push("acquire")),
          () => Effect.sync(() => events.push("release"))
        )
      )
    }

    layer(Resource.layer, { buildPerTest: true })((it) => {
      it.effect("first test", () => Effect.sync(() => assert.deepStrictEqual(events, ["acquire"])))
      it.effect("second test", () =>
        Effect.sync(() => assert.deepStrictEqual(events, ["acquire", "release", "acquire"])))
    })
  })

  describe("a build failure fails only that test", () => {
    let builds = 0

    class Flaky extends Context.Service<Flaky, "built">()("Flaky") {
      static readonly layer = Layer.effect(Flaky)(
        Effect.suspend(() =>
          ++builds === 1 ? Effect.fail("the first build fails") : Effect.succeed("built" as const)
        )
      )
    }

    layer(Flaky.layer, { buildPerTest: true })((it) => {
      it.effect.fails("first test", () => Flaky)
      it.effect("second test", () => Effect.map(Flaky, (value) => assert.strictEqual(value, "built")))
    })
  })
})
