// 用法：bun run release [-- --dry-run] [--tag latest] [--otp 123456]
// 令牌来源（按顺序）：
//   1. 环境变量 NPM_TOKEN
//   2. 环境变量 NPM_TOKEN_FILE 指向的文件
//   3. 仓库根目录 .npm-token
//   4. ~/.npm-token-poietica
// 令牌只写入临时 npmrc，发布结束后删除，不会进入命令行或仓库。
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

function parseArgs(argv) {
  const opts = { dryRun: false, tag: "latest", otp: "", extra: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run" || arg === "-n") opts.dryRun = true;
    else if (arg === "--tag") opts.tag = argv[++i];
    else if (arg.startsWith("--tag=")) opts.tag = arg.slice(6);
    else if (arg === "--otp") opts.otp = argv[++i];
    else if (arg.startsWith("--otp=")) opts.otp = arg.slice(6);
    else if (arg === "--") continue;
    else opts.extra.push(arg);
  }
  if (!opts.tag) throw new Error("--tag 不能为空");
  if (opts.otp && !/^\d{6,8}$/.test(opts.otp)) throw new Error("--otp 必须是 6-8 位数字");
  return opts;
}

function readToken() {
  if (process.env.NPM_TOKEN?.trim()) return process.env.NPM_TOKEN.trim();
  const candidates = [
    process.env.NPM_TOKEN_FILE,
    join(ROOT, ".npm-token"),
    join(homedir(), ".npm-token-poietica"),
  ].filter(Boolean);
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const token = readFileSync(file, "utf8").trim();
    if (token) return token;
  }
  return "";
}

const opts = parseArgs(process.argv.slice(2));
const token = readToken();
if (!token) {
  console.error(
    [
      "找不到 npm 令牌。任选一种方式提供：",
      "  1. 设置环境变量 NPM_TOKEN",
      `  2. 把令牌写入 ${join(ROOT, ".npm-token")}（已加入 .gitignore）`,
      `  3. 把令牌写入 ${join(homedir(), ".npm-token-poietica")}`,
    ].join("\n"),
  );
  process.exit(1);
}
if (!/^npm_[A-Za-z0-9_-]+$/.test(token)) {
  console.error("令牌格式不正确（应以 npm_ 开头）。");
  process.exit(1);
}

const tempDir = mkdtempSync(join(tmpdir(), "poietica-npmrc-"));
const rcPath = join(tempDir, "npmrc");
try {
  writeFileSync(rcPath, `//registry.npmjs.org/:_authToken=${token}\n`, { mode: 0o600 });

  const args = [
    "publish",
    "--userconfig",
    `"${rcPath}"`,
    "--registry",
    "https://registry.npmjs.org/",
    "--access",
    "public",
    "--tag",
    opts.tag,
  ];
  if (opts.otp) args.push("--otp", opts.otp);
  if (opts.dryRun) args.push("--dry-run");
  args.push(...opts.extra);

  const result = spawnSync("npm", args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, NPM_CONFIG_USERCONFIG: rcPath },
  });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
