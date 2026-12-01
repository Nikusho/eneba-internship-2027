#!/usr/bin/env node
// Export Claude Code session transcripts (JSONL) for this project to Markdown.
//
// - Original JSONL files are never modified. They are copied byte-for-byte into
//   <out>/raw/ so they survive Claude Code's automatic transcript cleanup.
// - Markdown goes to <out>/markdown/, which must be OUTSIDE this repository.
// - Every export is checked against the original JSONL: each user prompt and
//   each assistant response must appear in full, in chronological order.
//
// Usage: node scripts/export-transcripts.mjs [--out DIR] [--source DIR] [--no-redact] [--no-tools]
// See docs/TRANSCRIPTS.md.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------- options ----------
function parseArgs(argv) {
  const opts = {
    out: path.join(os.homedir(), "eneba-internship-transcripts"),
    source: path.join(os.homedir(), ".claude", "projects", REPO_ROOT.replace(/[^a-zA-Z0-9]/g, "-")),
    redact: true,
    tools: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") opts.out = path.resolve(argv[++i]);
    else if (a === "--source") opts.source = path.resolve(argv[++i]);
    else if (a === "--no-redact") opts.redact = false;
    else if (a === "--no-tools") opts.tools = false;
    else if (a === "-h" || a === "--help") {
      console.log("Usage: node scripts/export-transcripts.mjs [--out DIR] [--source DIR] [--no-redact] [--no-tools]");
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

function isInside(child, parent) {
  const rel = path.relative(parent.toLowerCase(), child.toLowerCase());
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

// ---------- redaction ----------
// Applied to Markdown only. Raw JSONL copies are kept unredacted (outside the repo).
const REDACTIONS = [
  // First, so the email rule below can't split "user:password@host" and leave the username behind.
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s:@\/]+:[^\s@\/]+@[^\s"']+/gi, "[REDACTED-CONNECTION-URL]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED-EMAIL]"],
  [/\bsk-ant-[A-Za-z0-9_-]{10,}/g, "[REDACTED-API-KEY]"],
  [/\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/g, "[REDACTED-GITHUB-TOKEN]"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g, "Bearer [REDACTED]"],
  // Database connection details: URLs with credentials, Neon hosts and endpoint IDs,
  // and the "Host: …" context Laravel adds to QueryException messages.
  [/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech\b/gi, "[REDACTED-DB-HOST]"],
  [/\bep-[a-z]+-[a-z]+-[a-z0-9]{6,}\b/gi, "[REDACTED-DB-ENDPOINT]"],
  [/\bHost: [^,)\s]+/g, "Host: [REDACTED]"],
  // NAME_TOKEN=value, "api_key": "value", PASSWORD: value, ...
  [/\b([A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY)[A-Za-z0-9_]*)(["']?\s*[=:]\s*["']?)([^\s"',]{6,})/gi, "$1$2[REDACTED]"],
];
/**
 * Personal terms (names, usernames…) from <out>/redact-terms.txt: one term per line, "#" for comments.
 * The file lives next to the exports, outside the repository, so the terms never reach Git.
 * Case-insensitive. Terms of up to 5 characters only match whole words ("Ana" not in "Banana").
 * A plain \b boundary is not enough: in transcripts a term often follows a text escape ("\nName", "\bName" in
 * a regex) or a terminal colour code ("\x1b[22mName"), whose last character is a letter. Those count as
 * boundaries too.
 */
const SHORT_TERM_BEFORE = String.raw`(?<=^|[^A-Za-z0-9]|\\[nrtb]|\x1b\[[0-9;]*m)`;
const SHORT_TERM_AFTER = String.raw`(?![A-Za-z0-9])`;

function loadPersonalTerms(outDir) {
  const file = path.join(outDir, "redact-terms.txt");
  if (!fs.existsSync(file)) return [];
  return parsePersonalTerms(fs.readFileSync(file, "utf8"));
}

export function parsePersonalTerms(text) {
  const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    .sort((a, b) => b.length - a.length) // longest first, so "name.surname" wins over "name"
    .map((t) => [
      new RegExp(t.length <= 5 ? SHORT_TERM_BEFORE + escape(t) + SHORT_TERM_AFTER : escape(t), "gi"),
      "[REDACTED-PERSONAL]",
    ]);
}

function makeRedactor(enabled, personalTerms = []) {
  if (!enabled) return (s) => s;
  const rules = [...REDACTIONS, ...personalTerms];
  return (s) => rules.reduce((acc, [re, rep]) => acc.replace(re, rep), s);
}

// ---------- transcript parsing (shared by export and verification) ----------
const norm = (s) => String(s).replace(/\r\n/g, "\n");

function readJsonl(file) {
  const entries = [];
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    try {
      entries.push(JSON.parse(line));
    } catch {
      throw new Error(`${path.basename(file)}: line ${i + 1} is not valid JSON`);
    }
  });
  return entries;
}

function blockText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((b) => (b.type === "text" ? b.text : b.type === "image" ? "[image omitted]" : ""))
    .filter(Boolean)
    .join("\n");
}

// Turn raw entries into an ordered list of conversation events.
// Main-thread only: sidechain (subagent) entries and injected context
// (system reminders, attachments, metadata records) are not conversation turns.
function extractEvents(entries) {
  const events = [];
  for (const e of entries) {
    if (e.isSidechain) continue;
    const content = e.message?.content;
    if (e.type === "user" && !e.isMeta) {
      if (Array.isArray(content) && content.some((b) => b.type === "tool_result")) {
        for (const b of content) {
          if (b.type === "tool_result")
            events.push({ kind: "tool_result", ts: e.timestamp, id: b.tool_use_id, text: norm(blockText(b.content)), isError: !!b.is_error });
        }
        continue;
      }
      const text = norm(blockText(content));
      if (!text.trim()) continue;
      events.push({ kind: e.isCompactSummary ? "summary" : "prompt", ts: e.timestamp, text });
    } else if (e.type === "assistant" && Array.isArray(content)) {
      for (const b of content) {
        if (b.type === "text" && b.text.trim()) events.push({ kind: "response", ts: e.timestamp, text: norm(b.text), model: e.message.model });
        else if (b.type === "tool_use") events.push({ kind: "tool_use", ts: e.timestamp, id: b.id, name: b.name, input: b.input });
      }
    }
  }
  return events;
}

function sessionMeta(entries) {
  const m = { title: null, version: null, models: new Set(), branch: null, thinkingBlocks: 0, sidechain: 0 };
  for (const e of entries) {
    if (e.type === "ai-title") m.title = e.aiTitle;
    if (e.version && !m.version) m.version = e.version;
    if (e.gitBranch && !m.branch) m.branch = e.gitBranch;
    if (e.isSidechain) m.sidechain++;
    if (e.type === "assistant") {
      if (e.message?.model) m.models.add(e.message.model);
      for (const b of e.message?.content || []) if (b.type === "thinking") m.thinkingBlocks++;
    }
  }
  return m;
}

// ---------- markdown rendering ----------
function fence(text, lang = "") {
  const longest = Math.max(2, ...(text.match(/`+/g) || []).map((s) => s.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${text}\n${f}`;
}
const fmtTs = (ts) => (ts ? ts.replace("T", " ").replace(/\.\d+Z$/, " UTC").replace(/Z$/, " UTC") : "unknown time");

// The rendered form of a prompt / response. Verification searches for exactly this.
const renderPrompt = (text, redact) => fence(redact(text), "text");
const renderResponse = (text, redact) => redact(text);

function toMarkdown(sessionId, entries, events, opts, redact) {
  const meta = sessionMeta(entries);
  const prompts = events.filter((e) => e.kind === "prompt").length;
  const responses = events.filter((e) => e.kind === "response").length;
  const stamps = events.map((e) => e.ts).filter(Boolean);
  const out = [];
  out.push(`# ${redact(meta.title || "Claude Code session")}`, "");
  out.push(`| | |`, `|---|---|`);
  out.push(`| Session ID | \`${sessionId}\` |`);
  out.push(`| Started | ${fmtTs(stamps[0])} |`);
  out.push(`| Ended | ${fmtTs(stamps[stamps.length - 1])} |`);
  out.push(`| Claude Code | ${meta.version || "unknown"} |`);
  out.push(`| Model(s) | ${[...meta.models].join(", ") || "unknown"} |`);
  out.push(`| Git branch | ${meta.branch || "unknown"} |`);
  out.push(`| User prompts | ${prompts} |`);
  out.push(`| Assistant responses | ${responses} |`);
  out.push("");
  out.push("> Exported from the original Claude Code JSONL transcript. User prompts are shown verbatim in text blocks;");
  out.push("> assistant responses are shown verbatim as Markdown. Automatically injected context (system reminders,");
  out.push("> environment info) is omitted. The model's internal reasoning is not stored in readable form in the");
  out.push(`> transcript and cannot be exported (${meta.thinkingBlocks} reasoning block(s) present).`);
  if (opts.tools) out.push("> Tool calls and their outputs are included in collapsible sections.");
  if (meta.sidechain) out.push(`> ${meta.sidechain} subagent entries are not included in this file.`);
  if (opts.redact) out.push("> Email addresses, secret-like values, database connection details and listed personal terms have been automatically redacted.");
  out.push("");

  let turn = 0;
  let inAssistant = false;
  for (const ev of events) {
    if (ev.kind === "prompt" || ev.kind === "summary") {
      inAssistant = false;
      out.push("---", "");
      if (ev.kind === "prompt") {
        turn++;
        out.push(`## Turn ${turn}`, "", `### User · ${fmtTs(ev.ts)}`, "", renderPrompt(ev.text, redact), "");
      } else {
        out.push(`### Context summary (auto-generated by Claude Code) · ${fmtTs(ev.ts)}`, "");
        out.push("<details><summary>Show summary</summary>", "", fence(redact(ev.text), "text"), "", "</details>", "");
      }
      continue;
    }
    if (!inAssistant && (ev.kind === "response" || (opts.tools && ev.kind.startsWith("tool")))) {
      out.push(`### Assistant · ${fmtTs(ev.ts)}`, "");
      inAssistant = true;
    }
    if (ev.kind === "response") {
      out.push(renderResponse(ev.text, redact), "");
    } else if (opts.tools && ev.kind === "tool_use") {
      const desc = ev.input?.description ? ` — ${ev.input.description}` : "";
      out.push(`<details><summary>Tool call: <code>${ev.name}</code>${redact(desc).replace(/</g, "&lt;")}</summary>`, "");
      out.push(fence(redact(JSON.stringify(ev.input, null, 2)), "json"), "", "</details>", "");
    } else if (opts.tools && ev.kind === "tool_result") {
      out.push(`<details><summary>Tool result${ev.isError ? " (error)" : ""}</summary>`, "");
      out.push(fence(redact(ev.text || "(no output)"), "text"), "", "</details>", "");
    }
  }
  return out.join("\n");
}

// ---------- verification ----------
// Independently re-reads the ORIGINAL JSONL and checks that every prompt and every
// assistant response appears in the Markdown, complete and in the original order.
function verify(originalFile, markdown, redact) {
  const problems = [];
  const entries = readJsonl(originalFile);
  const events = extractEvents(entries).filter((e) => e.kind === "prompt" || e.kind === "response");

  // Chronological order in the source itself.
  for (let i = 1; i < events.length; i++) {
    if (events[i].ts && events[i - 1].ts && events[i].ts < events[i - 1].ts)
      problems.push(`source timestamps out of order at item ${i + 1}`);
  }

  // Each item present in full, and in order.
  let cursor = 0;
  events.forEach((ev, i) => {
    const needle = ev.kind === "prompt" ? renderPrompt(ev.text, redact) : renderResponse(ev.text, redact);
    const at = markdown.indexOf(needle, cursor);
    if (at === -1) {
      const anywhere = markdown.indexOf(needle) !== -1;
      problems.push(`${ev.kind} #${i + 1} (${fmtTs(ev.ts)}) ${anywhere ? "is out of order" : "is MISSING or altered"}: "${ev.text.slice(0, 60).replace(/\n/g, " ")}…"`);
    } else cursor = at + needle.length;
  });

  // Heading counts match (ignoring look-alike lines inside fenced blocks, e.g. tool output).
  const prompts = events.filter((e) => e.kind === "prompt").length;
  let mdPrompts = 0;
  let openFence = null;
  for (const line of markdown.split("\n")) {
    const f = line.match(/^(`{3,})/);
    if (openFence) {
      if (f && f[1].length >= openFence && line.trim() === f[1]) openFence = null;
    } else if (f) openFence = f[1].length;
    else if (line.startsWith("### User · ")) mdPrompts++;
  }
  if (prompts !== mdPrompts) problems.push(`prompt count mismatch: JSONL ${prompts}, Markdown ${mdPrompts}`);

  return { problems, prompts, responses: events.length - prompts };
}

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// ---------- main ----------
function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (isInside(opts.out, REPO_ROOT)) {
    console.error(`Refusing to write into the repository (${opts.out}).`);
    console.error("Exports must stay outside the repo until reviewed. Choose another --out directory.");
    process.exit(2);
  }
  const rawDir = path.join(opts.out, "raw");
  const mdDir = path.join(opts.out, "markdown");
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(mdDir, { recursive: true });
  const personalTerms = loadPersonalTerms(opts.out);
  const redact = makeRedactor(opts.redact, personalTerms);
  if (opts.redact) console.log(`Personal terms redacted: ${personalTerms.length} (from ${path.join(opts.out, "redact-terms.txt")})`);

  // 1. Preserve originals: copy new/grown transcripts into raw/. Never delete or shrink a copy.
  const sources = fs.existsSync(opts.source) ? fs.readdirSync(opts.source).filter((f) => f.endsWith(".jsonl")) : [];
  if (!sources.length) console.warn(`No transcripts found in ${opts.source} (using existing raw copies only).`);
  for (const f of sources) {
    const src = path.join(opts.source, f);
    const dst = path.join(rawDir, f);
    if (!fs.existsSync(dst) || fs.statSync(src).size >= fs.statSync(dst).size) {
      if (fs.existsSync(dst)) fs.chmodSync(dst, 0o644);
      fs.copyFileSync(src, dst);
      if (sha256(src) !== sha256(dst)) throw new Error(`Copy of ${f} does not match the original`);
      fs.chmodSync(dst, 0o444); // read-only
    } else {
      console.warn(`${f}: original is smaller than the preserved copy; keeping the preserved copy.`);
    }
  }

  // 2. Export + verify every preserved transcript.
  const raws = fs.readdirSync(rawDir).filter((f) => f.endsWith(".jsonl")).sort();
  let failed = 0;
  const rows = [];
  for (const f of raws) {
    const rawFile = path.join(rawDir, f);
    const sessionId = f.replace(/\.jsonl$/, "");
    const entries = readJsonl(rawFile);
    const events = extractEvents(entries);
    if (!events.some((e) => e.kind === "prompt")) continue; // empty / metadata-only session
    const first = events.find((e) => e.ts)?.ts || "unknown";
    const mdName = `${first.slice(0, 10)}_${sessionId}.md`;
    const md = toMarkdown(sessionId, entries, events, opts, redact);
    fs.writeFileSync(path.join(mdDir, mdName), md, "utf8");

    const written = fs.readFileSync(path.join(mdDir, mdName), "utf8");
    const { problems, prompts, responses } = verify(rawFile, written, redact);
    const status = problems.length ? "FAIL" : "OK";
    if (problems.length) failed++;
    rows.push({ mdName, prompts, responses, status, sha: sha256(rawFile) });
    console.log(`${status.padEnd(4)} ${mdName}  (${prompts} prompts, ${responses} responses)`);
    for (const p of problems) console.log(`     - ${p}`);
  }

  // 3. Manifest: links each Markdown file to the exact raw transcript it came from.
  const manifest = [
    "# Transcript export manifest",
    "",
    `Exported: ${new Date().toISOString()}`,
    `Redaction: ${opts.redact ? "on" : "off"} · Tool calls: ${opts.tools ? "included" : "omitted"}`,
    "",
    "| Markdown | Prompts | Responses | Verified | SHA-256 of raw JSONL |",
    "|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.mdName} | ${r.prompts} | ${r.responses} | ${r.status} | \`${r.sha}\` |`),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(opts.out, "MANIFEST.md"), manifest, "utf8");

  console.log(`\nRaw copies: ${rawDir}\nMarkdown:   ${mdDir}\nManifest:   ${path.join(opts.out, "MANIFEST.md")}`);
  if (failed) {
    console.error(`\n${failed} export(s) failed verification. Do not submit them.`);
    process.exit(1);
  }
  console.log(`\nAll ${rows.length} export(s) verified against the original transcripts.`);
  console.log("Review the Markdown for sensitive information before copying anything into the repository.");
}

// Run only when started directly (`node scripts/export-transcripts.mjs`), not when imported for a check.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
