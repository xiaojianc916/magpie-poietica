import { describe, expect, test } from "bun:test"
import * as packaged from "../poietica.agent.js"
import * as dev from "../dev/poietica-dev.agent.js"

const gateway = { url: "http://127.0.0.1:3425", v1: "http://127.0.0.1:3425/v1", key: "magpie-poietica" }
const models = [
  { id: "deepseek/pro", name: "pro · DeepSeek", context: 128000, output: 384000, images: false, efforts: ["high", "low"] },
  {
    id: "anthropic/claude-opus-4-6",
    name: "Claude Opus 4.6",
    context: 1000000,
    output: 128000,
    images: true,
    efforts: ["low", "medium", "high", "max"],
    native_endpoints: ["/v1/messages"],
    pricing: { prompt: "0.000005", completion: "0.000025", input_cache_read: "0.0000005", input_cache_write: "0.00000625" },
  },
  { id: "openai/gpt-5.4", name: "GPT-5.4", context: 400000, output: 128000, images: true, efforts: [], native_endpoints: ["/v1/responses"] },
]

describe("packaged and dev agent parity", () => {
  test("connect produces the same wiring for both data roots", () => {
    const a = packaged.connect({ gateway, models })
    const b = dev.connect({ gateway, models })
    expect(a).toEqual(b)
  })

  test("only the descriptor paths, id, name and directory differ", () => {
    expect(packaged.agent.id).toBe("poietica")
    expect(dev.agent.id).toBe("poietica-dev")
    expect(packaged.agent.config).not.toBe(dev.agent.config)
    expect(packaged.agent.library.mcpFormat).toBe(dev.agent.library.mcpFormat)
  })
})
