#!/usr/bin/env bun
// Sandbox end-to-end check (the testing approach from Magpie's plugin docs):
// an isolated HOME / APPDATA / XDG state, a real magpie CLI, the Poietica
// agent of this repo installed, and synthetic Poietica files under the
// unified %APPDATA%\Poietica root. Checks wiring, native API selection,
// catalog Sync, restore and the Library paths. Nothing on this computer's
// Magpie or Poietica is touched.

import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const magpie = process.env.MAGPIE_BIN || Bun.which("magpie")
if (!magpie) {
  console.error("SKIP: magpie not found on PATH; set MAGPIE_BIN to run the end-to-end check")
  process.exit(0)
}

const repo = path.resolve(import.meta.dir, "..")
const sandbox = mkdtempSync(path.join(tmpdir(), "magpie-poietica-e2e-"))
const addr = `127.0.0.1:${39000 + Math.floor(Math.random() * 1500)}`
const env = {
  ...process.env,
  HOME: path.join(sandbox, "home"),
  USERPROFILE: path.join(sandbox, "home"),
  APPDATA: path.join(sandbox, "appdata"),
  LOCALAPPDATA: path.join(sandbox, "localappdata"),
  XDG_CONFIG_HOME: path.join(sandbox, "config"),
  XDG_CACHE_HOME: path.join(sandbox, "cache"),
  MAGPIE_ADDR: addr,
  MAGPIE_PLUGIN_MARKET: "off",
  MAGPIE_NO_ACCOUNTS: "1",
}
for (const dir of [env.HOME, env.APPDATA, env.LOCALAPPDATA, env.XDG_CONFIG_HOME, env.XDG_CACHE_HOME]) {
  mkdirSync(dir, { recursive: true })
}

const INITIAL_MODELS = `providers:
  workbuddy:
    baseUrl: http://127.0.0.1:9/v1
    api: openai-completions
    auth: none
    models:
      - id: fast-model
        name: fast
        contextWindow: 128000
`
const INITIAL_CONFIG = `modelRoles:
  default: workbuddy/fast-model
retry:
  maxRetries: 5
`
const dir = path.join(env.APPDATA, "Poietica", "omp", "agent")
mkdirSync(dir, { recursive: true })
writeFileSync(path.join(dir, "models.yml"), INITIAL_MODELS)
writeFileSync(path.join(dir, "config.yml"), INITIAL_CONFIG)
const modelsFile = path.join(dir, "models.yml")
const configFile = path.join(dir, "config.yml")

function run(args, options = {}) {
  const result = spawnSync(magpie, args, { env, encoding: "utf8", windowsHide: true })
  if (!options.allowFailure && result.status !== 0) {
    throw new Error(`magpie ${args.join(" ")} exited ${result.status}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`)
  }
  return result
}

let checks = 0
function check(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`)
  checks += 1
  console.log(`ok  ${message}`)
}

function read(file) {
  return readFileSync(file, "utf8")
}

try {
  const added = run(["plugin", "add", repo])
  check(added.status === 0, "plugin add .")
  const row = run(["poietica"])
  check(row.stdout.includes("workbuddy/fast-model"), "poietica row reads the existing model")

  const thinking = run(["poietica", "thinking", "high"])
  check(thinking.status === 0, "poietica thinking setting is accepted")
  check(read(configFile).includes("defaultThinkingLevel: high"), "poietica thinking setting writes config.yml")
  const badThinking = run(["poietica", "thinking", "turbo"], { allowFailure: true })
  check(badThinking.status !== 0, "poietica thinking refuses an unknown level")
  run(["poietica", "thinking", "default"])
  check(!read(configFile).includes("defaultThinkingLevel"), "poietica thinking reset removes the key")

  run(["provider", "add", "demo", "url=http://127.0.0.1:9/v1", "key=sk-test", "models=deepseek/pro,deepseek/flash,claude-opus-4-6"], {
    allowFailure: true,
  })
  run(
    ["provider", "add", "demo2", "anthropic=http://127.0.0.1:9/v1", "key=sk-test", "models=claude-sonnet-4-5,claude-opus-4-6"],
    { allowFailure: true },
  )

  const wired = run(["poietica", "model", "magpie/demo/deepseek/pro"])
  check(wired.stdout.includes("Poietica"), "poietica wired to magpie/demo/deepseek/pro")
  let models = read(modelsFile)
  let config = read(configFile)
  check(models.includes("  magpie:\n"), "poietica models.yml has providers.magpie")
  check(models.includes("apiKey: magpie-poietica"), "poietica provider uses its own gateway key")
  check(models.includes("id: demo/deepseek/pro"), "poietica model list includes the selected model")
  check(models.includes("promptCacheSessionHeader: x-session-affinity"), "poietica provider keeps session affinity")
  check(config.includes("default: magpie/demo/deepseek/pro"), "poietica config.yml default role points at magpie")

  run(["poietica", "model", "magpie/demo2/claude-opus-4-6"])
  models = read(modelsFile)
  check(models.includes("api: anthropic-messages"), "poietica Anthropic-native model keeps Anthropic Messages")
  check(models.includes(`baseUrl: http://${addr}`), "poietica Anthropic-native model uses the gateway root")
  check(models.includes("mode: anthropic-adaptive"), "poietica Claude 4.6+ uses adaptive thinking")

  run(["provider", "set", "demo", "models=deepseek/pro,deepseek/flash,deepseek/max"], { allowFailure: true })
  run(["sync"])
  models = read(modelsFile)
  config = read(configFile)
  check(models.includes("id: demo/deepseek/max"), "poietica magpie sync adds a new catalog model")
  check(config.includes("default: magpie/demo2/claude-opus-4-6"), "poietica sync leaves the selected model alone")

  run(["poietica", "thinking", "xhigh"])
  run(["sync"])
  check(read(configFile).includes("defaultThinkingLevel: xhigh"), "poietica sync keeps the thinking setting")
  run(["poietica", "thinking", "default"])

  run(["library", "instructions", "extra", "poietica", "Always run the tests."])
  run(["library", "instructions", "agents", "poietica"])
  run(["library", "mcp", "add", "e2e-mcp", "npx", "-y", "e2e-mcp", "agents=poietica"])
  check(read(path.join(dir, "AGENTS.md")).includes("Always run the tests."), "poietica Library writes AGENTS.md")
  check(read(path.join(dir, "mcp.json")).includes('"e2e-mcp"'), "poietica Library writes mcp.json in omp's format")

  const disconnected = run(["poietica", "disconnect"])
  check(disconnected.status === 0, "poietica disconnected")
  check(read(modelsFile) === INITIAL_MODELS, "poietica models.yml restored byte for byte")
  check(read(configFile) === INITIAL_CONFIG, "poietica config.yml restored byte for byte")

  console.log(`\n${checks} checks passed`)
} finally {
  if (process.env.E2E_KEEP === "1") console.log(`sandbox kept at ${sandbox}`)
  else rmSync(sandbox, { recursive: true, force: true })
}
