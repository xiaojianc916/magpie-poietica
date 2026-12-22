import { describe, expect, test } from "bun:test"
import { agent, connect } from "../poietica.agent.js"

const gateway = { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "magpie-poietica" }

function model(overrides = {}) {
  return {
    id: "deepseek/pro",
    name: "pro · DeepSeek",
    context: 128000,
    output: 8192,
    images: false,
    efforts: ["high", "low", "medium"],
    ...overrides,
  }
}

describe("agent descriptor", () => {
  test("targets Poietica's bundled omp files under APPDATA", () => {
    expect(agent.id).toBe("poietica")
    expect(agent.id).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/)
    expect(agent.dir).toBe("$APPDATA/Poietica")
    expect(agent.config).toBe("$APPDATA/Poietica/omp/agent/models.yml")
    expect(agent.startup).toEqual({
      config: "$APPDATA/Poietica/omp/agent/config.yml",
      model: "modelRoles.default",
    })
    expect(agent.model).toBeUndefined()
    expect(agent.prefix).toBe("magpie/")
    expect(agent.library).toEqual({
      instructions: "$APPDATA/Poietica/omp/agent/AGENTS.md",
      mcp: "$APPDATA/Poietica/omp/agent/mcp.json",
      mcpFormat: "omp",
      skills: "$APPDATA/Poietica/omp/agent/skills",
    })
    expect(agent.icon.startsWith("data:image/png;base64,")).toBe(true)
    expect(agent.notice).toContain("Poietica")
    expect(agent.website).toBe("https://github.com/xiaojianc916/poietica")
    expect(agent.descriptions.zh).toContain("Poietica")
    expect(agent.settings).toHaveLength(1)
    expect(agent.settings[0]).toMatchObject({
      key: "thinking",
      type: "choice",
      default: "high",
      file: "$APPDATA/Poietica/omp/agent/config.yml",
      path: "defaultThinkingLevel",
    })
    expect(agent.settings[0].options.map((option) => option.value)).toEqual([
      "auto",
      "minimal",
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ])
  })
})

describe("connect", () => {
  test("writes the magpie provider into providers.magpie", () => {
    const out = connect({ gateway, models: [model()], agent: { id: "poietica" } })
    expect(Object.keys(out)).toEqual(["providers.magpie"])
    const provider = out["providers.magpie"]
    expect(provider.baseUrl).toBe(gateway.v1)
    expect(provider.api).toBe("openai-completions")
    expect(provider.auth).toBe("apiKey")
    expect(provider.apiKey).toBe(gateway.key)
    expect(provider.compat).toEqual({ promptCacheSessionHeader: "x-session-affinity" })
    expect(provider.models).toHaveLength(1)
    expect(provider.models[0]).toEqual({
      id: "deepseek/pro",
      name: "pro · DeepSeek",
      contextWindow: 128000,
      maxTokens: 8192,
      input: ["text"],
      reasoning: true,
      thinking: { mode: "effort", efforts: ["low", "medium", "high"] },
    })
  })

  test("keeps omp's thinking order and drops unknown efforts", () => {
    const out = connect({
      gateway,
      models: [model({ efforts: ["max", "turbo", "minimal", "xhigh"] })],
    })
    expect(out["providers.magpie"].models[0].thinking).toEqual({
      mode: "effort",
      efforts: ["minimal", "xhigh", "max"],
    })
  })

  test("a model without efforts is not reasoning and has no thinking block", () => {
    const out = connect({ gateway, models: [model({ efforts: [], images: true })] })
    const entry = out["providers.magpie"].models[0]
    expect(entry.reasoning).toBeUndefined()
    expect(entry.thinking).toBeUndefined()
    expect(entry.input).toEqual(["text", "image"])
  })

  test("native Responses models use openai-responses on the gateway's v1", () => {
    const out = connect({
      gateway,
      models: [model({ id: "openai/gpt-5.4", native_endpoints: ["/v1/responses", "/v1/chat/completions"] })],
    })
    const entry = out["providers.magpie"].models[0]
    expect(entry.api).toBe("openai-responses")
    expect(entry.baseUrl).toBeUndefined()
    expect(entry.thinking.mode).toBe("effort")
  })

  test("native Anthropic models use anthropic-messages on the gateway root", () => {
    const out = connect({
      gateway,
      models: [
        model({ id: "anthropic/claude-sonnet-4-5", native_endpoints: ["/v1/messages"] }),
        model({ id: "anthropic/claude-opus-4-6", native_endpoints: ["/v1/messages"] }),
        model({ id: "relay/opus-5.5", native_endpoints: ["/v1/messages"] }),
      ],
    })
    const [legacy, adaptive, relay] = out["providers.magpie"].models
    expect(legacy.api).toBe("anthropic-messages")
    expect(legacy.baseUrl).toBe(gateway.url)
    expect(legacy.thinking.mode).toBe("budget")
    expect(adaptive.thinking.mode).toBe("anthropic-adaptive")
    expect(relay.thinking.mode).toBe("anthropic-adaptive")
  })

  test("a model with only chat completions keeps provider defaults", () => {
    const out = connect({
      gateway,
      models: [model({ native_endpoints: ["/v1/chat/completions"] })],
    })
    const entry = out["providers.magpie"].models[0]
    expect(entry.api).toBeUndefined()
    expect(entry.baseUrl).toBeUndefined()
  })

  test("maps per-token pricing from /v1/models to omp's per-million cost", () => {
    const out = connect({
      gateway,
      models: [
        model({
          pricing: {
            prompt: "0.0000003",
            completion: "0.0000012",
            input_cache_read: "0.00000003",
            input_cache_write: "0.000000375",
          },
        }),
      ],
    })
    expect(out["providers.magpie"].models[0].cost).toEqual({
      input: 0.3,
      output: 1.2,
      cacheRead: 0.03,
      cacheWrite: 0.375,
    })
  })

  test("omits cost when pricing is absent or incomplete, filling missing cache prices with 0", () => {
    const unpriced = connect({ gateway, models: [model()] })
    expect(unpriced["providers.magpie"].models[0].cost).toBeUndefined()

    const partial = connect({
      gateway,
      models: [model({ pricing: { prompt: "0.0000003", completion: "0.0000012" } })],
    })
    expect(partial["providers.magpie"].models[0].cost).toEqual({
      input: 0.3,
      output: 1.2,
      cacheRead: 0,
      cacheWrite: 0,
    })

    const bad = connect({ gateway, models: [model({ pricing: { prompt: "n/a" } })] })
    expect(bad["providers.magpie"].models[0].cost).toBeUndefined()
  })

  test("deduplicates model ids and falls back to the picked model when models is empty", () => {
    const out = connect({
      gateway,
      models: [model(), model(), model({ id: "deepseek/flash", name: "" })],
    })
    const entries = out["providers.magpie"].models
    expect(entries.map((m) => m.id)).toEqual(["deepseek/pro", "deepseek/flash"])
    expect(entries[1].name).toBe("deepseek/flash")

    const fallback = connect({ gateway, models: [], model: model({ id: "deepseek/max" }) })
    expect(fallback["providers.magpie"].models.map((m) => m.id)).toEqual(["deepseek/max"])
  })

  test("clamps maxTokens to the context window and floors numbers", () => {
    const out = connect({
      gateway,
      models: [model({ context: 128000, output: 384000 }), model({ id: "a/b", context: 0, output: 8192.9 })],
    })
    const [clamped, noContext] = out["providers.magpie"].models
    expect(clamped.contextWindow).toBe(128000)
    expect(clamped.maxTokens).toBe(128000)
    expect(noContext.contextWindow).toBeUndefined()
    expect(noContext.maxTokens).toBe(8192)
  })

  test("normalizes trailing slashes on the gateway address", () => {
    const out = connect({
      gateway: { url: "http://127.0.0.1:3425///", v1: "http://127.0.0.1:3425/v1/", key: "magpie-poietica" },
      models: [model({ id: "anthropic/claude-opus-4-6", native_endpoints: ["/v1/messages"] })],
    })
    expect(out["providers.magpie"].baseUrl).toBe("http://127.0.0.1:3425/v1")
    expect(out["providers.magpie"].models[0].baseUrl).toBe("http://127.0.0.1:3425")
  })

  test("rejects a connect call without the gateway address or key", () => {
    expect(() => connect()).toThrow("gateway")
    expect(() => connect({ models: [model()] })).toThrow("gateway")
    expect(() => connect({ gateway: { url: "http://127.0.0.1:3425", v1: "", key: "magpie-poietica" }, models: [] })).toThrow("gateway")
    expect(() => connect({ gateway: { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "" }, models: [] })).toThrow("gateway")
    expect(() => connect({ gateway: { url: "   ", v1: "http://127.0.0.1:3425/v1", key: "magpie-poietica" }, models: [] })).toThrow("gateway")
    expect(() => connect({ gateway: { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "   " }, models: [] })).toThrow("gateway")
  })

  test("keeps model ids that collide with Object.prototype keys", () => {
    const out = connect({
      gateway,
      models: [
        model({ id: "__proto__" }),
        model({ id: "constructor" }),
        model({ id: "toString" }),
        model({ id: "deepseek/pro" }),
      ],
    })
    expect(out["providers.magpie"].models.map((m) => m.id)).toEqual([
      "__proto__",
      "constructor",
      "toString",
      "deepseek/pro",
    ])
  })

  test("normalizes effort names case-insensitively and keeps omp's order", () => {
    const out = connect({
      gateway,
      models: [model({ efforts: ["HIGH", "high", "Low", "turbo", null, "xhigh", "minimal"] })],
    })
    expect(out["providers.magpie"].models[0].thinking).toEqual({
      mode: "effort",
      efforts: ["minimal", "low", "high", "xhigh"],
    })
  })

  test("skips blank or malformed model entries", () => {
    const out = connect({
      gateway,
      models: [null, "string", 42, {}, model({ id: "" }), model({ id: "  " }), model({ id: 0 }), model({ id: "deepseek/pro" })],
    })
    expect(out["providers.magpie"].models.map((m) => m.id)).toEqual(["0", "deepseek/pro"])
  })

  test("keeps the selected model when the catalog no longer lists it", () => {
    const out = connect({
      gateway,
      models: [model({ id: "deepseek/flash" })],
      model: model({ id: "deepseek/removed" }),
    })
    expect(out["providers.magpie"].models.map((m) => m.id)).toEqual(["deepseek/removed", "deepseek/flash"])

    const listed = connect({
      gateway,
      models: [model({ id: "deepseek/pro" }), model({ id: "deepseek/flash" })],
      model: model({ id: "deepseek/flash" }),
    })
    expect(listed["providers.magpie"].models.map((m) => m.id)).toEqual(["deepseek/pro", "deepseek/flash"])
  })

  test("keeps zero prices for a free model and trims numeric pricing", () => {
    const out = connect({
      gateway,
      models: [
        model({ pricing: { prompt: "0", completion: "0" } }),
        model({ id: "a/b", pricing: { prompt: " 0.0000003 ", completion: 0.0000012 } }),
      ],
    })
    const [free, trimmed] = out["providers.magpie"].models
    expect(free.cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
    expect(trimmed.cost).toEqual({ input: 0.3, output: 1.2, cacheRead: 0, cacheWrite: 0 })
  })

  test("falls back to the id for non-string names and ignores negative prices", () => {
    const out = connect({
      gateway,
      models: [
        model({ name: 42 }),
        model({ id: "a/b", pricing: { prompt: "-1", completion: "0.000001" } }),
        model({ id: "c/d", pricing: { prompt: "0.0000001875", completion: "0.0000005625" } }),
      ],
    })
    const [numericName, negative, precise] = out["providers.magpie"].models
    expect(numericName.name).toBe("deepseek/pro")
    expect(negative.cost).toBeUndefined()
    expect(precise.cost).toEqual({ input: 0.1875, output: 0.5625, cacheRead: 0, cacheWrite: 0 })
  })

  test("strips accumulated thinking suffixes and reuses catalog metadata", () => {
    const out = connect({
      gateway,
      models: [model()],
      model: model({ id: "deepseek/pro:max:max:max", name: "deepseek/pro:max:max:max", context: 0, output: 0, efforts: [] }),
    })
    const entries = out["providers.magpie"].models
    expect(entries).toHaveLength(1)
    expect(entries[0].id).toBe("deepseek/pro")
    expect(entries[0].name).toBe("pro · DeepSeek")
    expect(entries[0].contextWindow).toBe(128000)
    expect(entries[0].thinking).toEqual({ mode: "effort", efforts: ["low", "medium", "high"] })
  })

  test("stores a suffixed selected model not in the catalog under its cleaned id", () => {
    const out = connect({
      gateway,
      models: [],
      model: model({ id: "deepseek/gone:max:max", name: "deepseek/gone:max:max" }),
    })
    expect(out["providers.magpie"].models[0]).toMatchObject({ id: "deepseek/gone", name: "deepseek/gone" })
  })
})
