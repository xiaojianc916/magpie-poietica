#!/usr/bin/env bun
// Sandbox end-to-end check (the testing approach from Magpie's plugin docs):
// an isolated HOME / APPDATA / XDG state, a real magpie CLI, both the packaged
// and the dev agent of this repo installed, and synthetic Poietica files.
// Checks wiring, native API selection, catalog Sync, restore and the Library
// paths. Nothing on this computer's Magpie or Poietica is touched.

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

const cases = [
  { id: "poietica", plugin: repo, dir: path.join(env.APPDATA, "Poietica", "omp", "agent") },
  { id: "poietica-dev", plugin: path.join(repo, "dev"), dir: path.join(env.APPDATA, "com.poietica.Poietica", "omp", "agent") },
]
for (const c of cases) {
  mkdirSync(c.dir, { recursive: true })
  writeFileSync(path.join(c.dir, "models.yml"), INITIAL_MODELS)
  writeFileSync(path.join(c.dir, "config.yml"), INITIAL_CONFIG)
}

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
  for (const c of cases) {
    const added = run(["plugin", "add", c.plugin])
    check(added.status === 0, `plugin add ${path.relative(repo, c.plugin) || "."}`)
    const row = run([c.id])
    check(row.stdout.includes("workbuddy/fast-model"), `${c.id} row reads the existing model`)
  }

  run(["provider", "add", "demo", "url=http://127.0.0.1:9/v1", "key=sk-test", "models=deepseek/pro,deepseek/flash,claude-opus-4-6"], {
    allowFailure: true,
  })
  run(
    ["provider", "add", "demo2", "anthropic=http://127.0.0.1:9/v1", "key=sk-test", "models=claude-sonnet-4-5,claude-opus-4-6"],
    { allowFailure: true },
  )

  const agents = cases.map((item) => item.id).join(",")

  for (const c of cases) {
    const modelsFile = path.join(c.dir, "models.yml")
    const configFile = path.join(c.dir, "config.yml")

    const wired = run([c.id, "model", "magpie/demo/deepseek/pro"])
    check(wired.stdout.includes("Poietica"), `${c.id} wired to magpie/demo/deepseek/pro`)
    let models = read(modelsFile)
    let config = read(configFile)
    check(models.includes("  magpie:\n"), `${c.id} models.yml has providers.magpie`)
    check(models.includes(`apiKey: magpie-${c.id}`), `${c.id} provider uses its own gateway key`)
    check(models.includes("id: demo/deepseek/pro"), `${c.id} model list includes the selected model`)
    check(models.includes("promptCacheSessionHeader: x-session-affinity"), `${c.id} provider keeps session affinity`)
    check(config.includes("default: magpie/demo/deepseek/pro"), `${c.id} config.yml default role points at magpie`)

    run([c.id, "model", "magpie/demo2/claude-opus-4-6"])
    models = read(modelsFile)
    check(models.includes("api: anthropic-messages"), `${c.id} Anthropic-native model keeps Anthropic Messages`)
    check(models.includes(`baseUrl: http://${addr}`), `${c.id} Anthropic-native model uses the gateway root`)
    check(models.includes("mode: anthropic-adaptive"), `${c.id} Claude 4.6+ uses adaptive thinking`)

    run(["provider", "set", "demo", "models=deepseek/pro,deepseek/flash,deepseek/max"], { allowFailure: true })
    run(["sync"])
    models = read(modelsFile)
    config = read(configFile)
    check(models.includes("id: demo/deepseek/max"), `${c.id} magpie sync adds a new catalog model`)
    check(config.includes("default: magpie/demo2/claude-opus-4-6"), `${c.id} sync leaves the selected model alone`)

    run(["library", "instructions", "extra", c.id, "Always run the tests."])
    run(["library", "instructions", "agents", agents])
    if (c === cases[0]) run(["library", "mcp", "add", "e2e-mcp", "npx", "-y", "e2e-mcp", `agents=${agents}`])
    check(read(path.join(c.dir, "AGENTS.md")).includes("Always run the tests."), `${c.id} Library writes AGENTS.md`)
    check(read(path.join(c.dir, "mcp.json")).includes('"e2e-mcp"'), `${c.id} Library writes mcp.json in omp's format`)
  }

  for (const c of cases) {
    const disconnected = run([c.id, "disconnect"])
    check(disconnected.status === 0, `${c.id} disconnected`)
    check(read(path.join(c.dir, "models.yml")) === INITIAL_MODELS, `${c.id} models.yml restored byte for byte`)
    check(read(path.join(c.dir, "config.yml")) === INITIAL_CONFIG, `${c.id} config.yml restored byte for byte`)
  }

  console.log(`\n${checks} checks passed`)
} finally {
  if (process.env.E2E_KEEP === "1") console.log(`sandbox kept at ${sandbox}`)
  else rmSync(sandbox, { recursive: true, force: true })
}
