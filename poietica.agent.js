// Poietica (https://github.com/xiaojianc916/poietica) bundles omp and keeps
// everything under %APPDATA%\Poietica. Like magpie's own omp wiring, this
// plugin adds magpie's gateway to Poietica's models.yml as the provider
// "magpie" and points modelRoles.default in config.yml at
// magpie/<provider>/<model>.
//
// Each model keeps the API its provider natively speaks when the gateway
// passes a request through untranslated (native_endpoints): Chat is the
// default, Responses and Anthropic Messages are set per model, as omp's
// built-in wiring does, so thinking signatures survive between tool turns.
// Models, pricing, context windows and what a model can see follow omp 19.
// The thinking depth new sessions start on (defaultThinkingLevel) is
// exposed as the row's own "thinking" setting, mirroring magpie's built-in
// omp agent instead of overriding effort at the gateway.
//
// Poietica watches models.yml and config.yml and reloads them within about
// a second; older builds read them at start-up, so a change then takes
// effect after Poietica is restarted.

const ICON = "data:image/png;base64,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"

const OMP = "$APPDATA/Poietica/omp/agent"

// Thinking levels omp 19 accepts, in omp's own order.
const EFFORTS = ["minimal", "low", "medium", "high", "xhigh", "max"]

// omp selectors carry a thinking level as a trailing ":level" suffix, and
// older model lists sometimes accumulated it more than once when that
// selector was read back as a model id. Strip every trailing level before
// matching the catalog, so a selector never becomes a model of its own.
const LEVEL_SUFFIX = new RegExp(`:(?:off|auto|${EFFORTS.join("|")})$`, "i")

export function baseModelId(id) {
  let out = String(id)
  for (;;) {
    const next = out.replace(LEVEL_SUFFIX, "")
    if (next === out) return out
    out = next
  }
}

// Claude 4.6 and later only think adaptively (gateway/anthropic.go adaptiveOnly).
const CLAUDE_VERSION =
  /(?:^|[^a-z0-9])(?:claude-)?(?:opus|sonnet|haiku|fable|mythos)-(\d{1,2})(?:[-.](\d{1,2}))?(?:[^0-9]|$)|claude-(\d+)(?:[-.](\d))?-(?:opus|sonnet|haiku)/i

export const agent = {
  id: "poietica",
  name: "Poietica",
  icon: ICON,
  dir: "$APPDATA/Poietica",
  config: `${OMP}/models.yml`,
  startup: {
    config: `${OMP}/config.yml`,
    model: "modelRoles.default",
  },
  prefix: "magpie/",
  library: {
    instructions: `${OMP}/AGENTS.md`,
    mcp: `${OMP}/mcp.json`,
    mcpFormat: "omp",
    skills: `${OMP}/skills`,
  },
  settings: [
    {
      key: "thinking",
      label: "thinking",
      labels: { zh: "思考档位" },
      hint: "Reasoning depth new Poietica sessions start with (omp's defaultThinkingLevel). Unset omp uses high.",
      hints: { zh: "Poietica 新会话默认的推理深度（omp 的 defaultThinkingLevel）。留空时 omp 使用 high。" },
      type: "choice",
      options: [
        { value: "auto", label: "auto", labels: { zh: "自动" } },
        { value: "minimal", label: "minimal" },
        { value: "low", label: "low" },
        { value: "medium", label: "medium" },
        { value: "high", label: "high" },
        { value: "xhigh", label: "xhigh" },
        { value: "max", label: "max" },
      ],
      default: "high",
      file: `${OMP}/config.yml`,
      path: "defaultThinkingLevel",
    },
  ],
  ua: ["poietica"],
  website: "https://github.com/xiaojianc916/poietica",
  description:
    "Poietica as a magpie agent: pick one of magpie's models for its bundled omp, set its thinking level, and share magpie's Library",
  descriptions: {
    zh: "Poietica 作为 magpie 的 Agent：为它内置的 omp 选 magpie 的模型、设置思考档位，并共享 magpie 的指令、MCP 与技能",
  },
  notice:
    "Poietica 会自动重读 models.yml 与 config.yml；若模型或思考档位没有及时更新，请重启 Poietica；资源库改动在新会话生效。",
}

function adaptiveOnly(id) {
  const m = CLAUDE_VERSION.exec(String(id))
  if (!m) return false
  const major = Number(m[1] !== undefined ? m[1] : m[3])
  const minor = Number(m[2] !== undefined ? m[2] : m[4] !== undefined ? m[4] : 0)
  return major > 4 || (major === 4 && minor >= 6)
}

// Pricing from /v1/models is USD a token as a decimal string; omp's cost is
// USD a million tokens.
function perMillion(value) {
  if (typeof value !== "string" && typeof value !== "number") return undefined
  const text = typeof value === "string" ? value.trim() : value
  if (text === "") return undefined
  const n = Number(text)
  if (!isFinite(n) || n < 0) return undefined
  return Number((n * 1e6).toPrecision(12))
}

// Keep only efforts omp knows, in omp's order; names are case-insensitive.
function effortsOf(list) {
  if (!Array.isArray(list)) return []
  const have = new Set()
  for (let i = 0; i < list.length; i++) have.add(String(list[i]).toLowerCase())
  return EFFORTS.filter((effort) => have.has(effort))
}

function ompCostOf(pricing) {
  if (!pricing || typeof pricing !== "object") return undefined
  const input = perMillion(pricing.prompt)
  const output = perMillion(pricing.completion)
  if (input === undefined || output === undefined) return undefined
  const cacheRead = perMillion(pricing.input_cache_read)
  const cacheWrite = perMillion(pricing.input_cache_write)
  return {
    input,
    output,
    cacheRead: cacheRead === undefined ? 0 : cacheRead,
    cacheWrite: cacheWrite === undefined ? 0 : cacheWrite,
  }
}

function positiveInt(value) {
  if (typeof value !== "number" || !isFinite(value) || value <= 0) return undefined
  return Math.floor(value)
}

function ompModelOf(model, gateway) {
  const id = String(model.id)
  const name = typeof model.name === "string" && model.name.trim() !== "" ? model.name : id
  const entry = { id, name }
  const endpoints = Array.isArray(model.native_endpoints) ? model.native_endpoints : []
  let mode = "effort"
  if (endpoints.indexOf("/v1/responses") !== -1) {
    entry.api = "openai-responses"
  } else if (endpoints.indexOf("/v1/messages") !== -1) {
    entry.api = "anthropic-messages"
    // omp appends /v1/messages to an Anthropic provider's baseUrl
    entry.baseUrl = gateway.url
    mode = adaptiveOnly(id) ? "anthropic-adaptive" : "budget"
  }
  const context = positiveInt(model.context)
  const output = positiveInt(model.output)
  if (context !== undefined) entry.contextWindow = context
  if (output !== undefined) entry.maxTokens = context !== undefined && output > context ? context : output
  entry.input = model.images === true ? ["text", "image"] : ["text"]
  const efforts = effortsOf(model.efforts)
  if (efforts.length > 0) {
    entry.reasoning = true
    entry.thinking = { mode, efforts }
  }
  const cost = ompCostOf(model.pricing)
  if (cost) entry.cost = cost
  return entry
}

function gatewayOf(value) {
  if (
    !value ||
    typeof value.url !== "string" ||
    typeof value.v1 !== "string" ||
    typeof value.key !== "string" ||
    value.url.trim() === "" ||
    value.v1.trim() === "" ||
    value.key.trim() === ""
  ) {
    throw new Error("magpie gateway url, v1 and key are required")
  }
  return {
    url: value.url.trim().replace(/\/+$/, ""),
    v1: value.v1.trim().replace(/\/+$/, ""),
    key: value.key,
  }
}

// Build omp's model list: catalog order, unique ids, plus the selected model
// when the catalog no longer lists it so config.yml never names a missing
// model. A selected ref carrying omp's thinking suffix resolves back to the
// catalog model instead of becoming a second entry with the suffix in its
// name.
function modelEntries(input, gateway) {
  const models = Array.isArray(input.models) ? input.models : []
  const catalog = new Map()
  for (let i = 0; i < models.length; i++) {
    const model = models[i]
    if (!model || typeof model !== "object" || model.id === undefined || model.id === null) continue
    const id = String(model.id).trim()
    if (id !== "" && !catalog.has(id)) catalog.set(id, model)
  }
  const canonicalIdOf = (raw) => (catalog.has(raw) ? raw : baseModelId(raw))
  const seen = new Set()
  const list = []
  const add = (model, atFront) => {
    if (!model || typeof model !== "object" || model.id === undefined || model.id === null) return
    const raw = String(model.id).trim()
    if (raw === "") return
    const id = canonicalIdOf(raw)
    if (seen.has(id)) return
    seen.add(id)
    const listed = catalog.get(id)
    const entry = listed ? ompModelOf(listed, gateway) : ompModelOf({ ...model, id }, gateway)
    if (!listed && (entry.name === raw || entry.name === "")) entry.name = id
    if (atFront) list.unshift(entry)
    else list.push(entry)
  }
  for (let i = 0; i < models.length; i++) add(models[i], false)
  add(input.model, true)
  return list
}

export function connect(input) {
  const options = input || {}
  const gateway = gatewayOf(options.gateway)
  return {
    "providers.magpie": {
      baseUrl: gateway.v1,
      api: "openai-completions",
      auth: "apiKey",
      apiKey: gateway.key,
      compat: { promptCacheSessionHeader: "x-session-affinity" },
      models: modelEntries(options, gateway),
    },
  }
}
