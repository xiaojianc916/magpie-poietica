import { describe, expect, test } from "bun:test"
import { agent, connect } from "./poietica-dev.agent.js"

const gateway = { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "magpie-poietica-dev" }

describe("dev companion descriptor", () => {
  test("targets the nsh run data root (%APPDATA%\\com.poietica.Poietica)", () => {
    expect(agent.id).toBe("poietica-dev")
    expect(agent.name).toBe("Poietica Dev")
    expect(agent.dir).toBe("$APPDATA/com.poietica.Poietica")
    expect(agent.config).toBe("$APPDATA/com.poietica.Poietica/omp/agent/models.yml")
    expect(agent.startup).toEqual({
      config: "$APPDATA/com.poietica.Poietica/omp/agent/config.yml",
      model: "modelRoles.default",
    })
    expect(agent.prefix).toBe("magpie/")
    expect(agent.library).toEqual({
      instructions: "$APPDATA/com.poietica.Poietica/omp/agent/AGENTS.md",
      mcp: "$APPDATA/com.poietica.Poietica/omp/agent/mcp.json",
      mcpFormat: "omp",
      skills: "$APPDATA/com.poietica.Poietica/omp/agent/skills",
    })
  })
})

describe("dev companion connect", () => {
  test("writes providers.magpie with the same mapping as the packaged plugin", () => {
    const out = connect({
      gateway,
      models: [
        {
          id: "anthropic/claude-opus-4-6",
          name: "Claude Opus 4.6",
          context: 1000000,
          output: 128000,
          images: true,
          efforts: ["low", "medium", "high", "max"],
          native_endpoints: ["/v1/messages"],
        },
      ],
    })
    const provider = out["providers.magpie"]
    expect(provider.baseUrl).toBe(gateway.v1)
    expect(provider.apiKey).toBe(gateway.key)
    expect(provider.models[0]).toEqual({
      id: "anthropic/claude-opus-4-6",
      name: "Claude Opus 4.6",
      contextWindow: 1000000,
      maxTokens: 128000,
      input: ["text", "image"],
      reasoning: true,
      thinking: { mode: "anthropic-adaptive", efforts: ["low", "medium", "high", "max"] },
      api: "anthropic-messages",
      baseUrl: gateway.url,
    })
  })
})
