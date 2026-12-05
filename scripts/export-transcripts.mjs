#!/usr/bin/env node
// Export the Claude Code session transcripts of this project, main conversation AND every subagent, to Markdown.
//
// - Original JSONL files are never modified. They are copied byte-for-byte (SHA-256 checked) into <out>/raw/,
//   which stays private: it is unredacted and contains images.
// - The redacted submission copy goes to <out>/submission/, which must be OUTSIDE this repository.
// - Every export is checked against the original JSONL: each prompt, response, tool call, tool result, subagent
//   hand-back and notification must appear in full, in the original order. Nothing is summarised.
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
// Applied to the Markdown only. Raw JSONL copies are kept unredacted (outside the repo, private).
// Each rule has a name so the redaction report can count what was replaced.
const REDACTIONS = [
  // Images embedded as text (data URIs in fetched web pages or tool output) are omitted like image attachments.
  ["embedded image (data URI), omitted", /data:(image\/[a-z0-9.+-]+);base64,[A-Za-z0-9+/=]+/gi, "[embedded image omitted: $1]"],
  // First, so the email rule below can't split "user:password@host" and leave the username behind.
  ["connection URL with credentials", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@\/]+:[^\s@\/]+@[^\s"']+/gi, "[REDACTED-CONNECTION-URL]"],
  ["email address", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED-EMAIL]"],
  ["Anthropic API key", /\bsk-ant-[A-Za-z0-9_-]{10,}/g, "[REDACTED-API-KEY]"],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/g, "[REDACTED-GITHUB-TOKEN]"],
  ["Bearer token", /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g, "Bearer [REDACTED]"],
  ["Laravel APP_KEY", /\bbase64:[A-Za-z0-9+/]{40,}={0,2}/g, "[REDACTED-APP-KEY]"],
  ["encrypted cookie value", /\beyJpdiI6[A-Za-z0-9+/=%_-]{20,}/g, "[REDACTED-COOKIE]"],
  // Database and hosting account details: Neon hosts, endpoint/branch/project IDs, Render service IDs, and the
  // "Host: …" context Laravel adds to QueryException messages.
  ["Neon host", /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech\b/gi, "[REDACTED-DB-HOST]"],
  ["Neon endpoint ID", /\bep-[a-z]+-[a-z]+-[a-z0-9]{6,}\b/gi, "[REDACTED-DB-ENDPOINT]"],
  ["Neon branch ID", /\bbr-[a-z]+-[a-z]+-[a-z0-9]{6,}\b/gi, "[REDACTED-DB-BRANCH]"],
  ["Render service ID", /\b(?:srv|dpl|evt)-[a-z0-9]{20}\b/g, "[REDACTED-RENDER-ID]"],
  ["database host in an error", /\bHost: [^,)\s]+/g, "Host: [REDACTED]"],
  ["account / organisation UUID", /\b(organi[sz]ation(?:Uuid|_uuid|Id|_id)?["']?\s*[:=]\s*["']?)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "$1[REDACTED-ACCOUNT-ID]"],
  // NAME_TOKEN=value, "api_key": "value", PASSWORD: value, ...
  ["secret-like assignment", /\b([A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY)[A-Za-z0-9_]*)(["']?\s*[=:]\s*["']?)([^\s"',]{6,})/gi, "$1$2[REDACTED]"],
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

/**
 * Returns redact(text). While `tally.file` is set, every replacement is counted per rule and per file, so the
 * report can say exactly what was redacted where. (Verification calls redact again with counting switched off.)
 */
function makeRedactor(enabled, personalTerms = [], tally = { file: null, counts: {} }) {
  if (!enabled) return Object.assign((s) => s, { tally });
  const rules = [...REDACTIONS, ...personalTerms.map(([re, rep]) => ["personal term (redact-terms.txt)", re, rep])];
  const redact = (s) => rules.reduce((acc, [name, re, rep]) => {
    if (!tally.file) return acc.replace(re, rep);
    let n = 0;
    const out = acc.replace(re, (...m) => { n++; return rep.replace(/\$(\d)/g, (_, i) => m[Number(i)] ?? ""); });
    if (n) {
      const c = (tally.counts[tally.file] ??= {});
      c[name] = (c[name] || 0) + n;
    }
    return out;
  }, s);
  return Object.assign(redact, { tally });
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

// Images and other binary attachments are replaced by an explicit marker: never dropped silently.
function omissionMarker(b) {
  if (b.type === "image") {
    const media = b.source?.media_type || "image";
    const kb = b.source?.data ? Math.round((b.source.data.length * 3) / 4 / 1024) : null;
    return `[image attachment omitted: ${media}${kb !== null ? `, about ${kb} KB` : ""}]`;
  }
  if (b.type === "document") return `[document attachment omitted: ${b.source?.media_type || "document"}]`;
  if (b.type === "tool_reference") return `[tool reference: ${b.tool_name || b.name || "unknown"}]`;
  return `[${b.type} block omitted]`;
}

function blockText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((b) => (b.type === "text" ? b.text : b.type === "tool_result" ? "" : omissionMarker(b)))
    .filter(Boolean)
    .join("\n");
}

const countImages = (content) =>
  Array.isArray(content)
    ? content.reduce((n, b) => n + (b.type === "image" ? 1 : 0) + (b.type === "tool_result" ? countImages(b.content) : 0), 0)
    : 0;

/**
 * Turn raw entries into the ordered list of conversation events.
 * - prompt: what the user typed (verbatim); summary: Claude Code's context summary after compaction
 * - response / tool_use / tool_result: the assistant's text, tool calls and their output
 * - handback: a subagent's final report delivered into the main conversation
 * - notification: a background-task completion notice delivered into the conversation
 * Injected context (system reminders, environment and tool listings, hook tips, metadata records) is not
 * conversation and is left out; `excludedSummary()` counts it for the report.
 * For a subagent file pass sidechain=true: all of its entries are sidechain entries.
 */
function extractEvents(entries, { sidechain = false } = {}) {
  const events = [];
  for (const e of entries) {
    if (!!e.isSidechain !== sidechain) continue;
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
    } else if (e.type === "attachment" && e.attachment?.type === "queued_command") {
      const text = norm(typeof e.attachment.prompt === "string" ? e.attachment.prompt : blockText(e.attachment.prompt));
      const from = text.match(/^<agent-message from="([^"]+)"/);
      if (from) events.push({ kind: "handback", ts: e.timestamp, agentId: from[1], text });
      else if (/^\s*<task-notification>/.test(text)) events.push({ kind: "notification", ts: e.timestamp, text });
      else events.push({ kind: "prompt", ts: e.timestamp, text, queued: true }); // typed while the assistant was working
    }
  }
  return events;
}

function sessionMeta(entries) {
  const m = { title: null, version: null, models: new Set(), branch: null, thinkingBlocks: 0, sidechain: 0, images: 0 };
  for (const e of entries) {
    if (e.type === "ai-title") m.title = e.aiTitle;
    if (e.version && !m.version) m.version = e.version;
    if (e.gitBranch && !m.branch) m.branch = e.gitBranch;
    if (e.isSidechain) m.sidechain++;
    if (e.type === "user" || e.type === "assistant") m.images += countImages(e.message?.content);
    if (e.type === "assistant") {
      if (e.message?.model) m.models.add(e.message.model);
      for (const b of e.message?.content || []) if (b.type === "thinking") m.thinkingBlocks++;
    }
  }
  return m;
}

/** What the export leaves out, counted by kind, so the report can show that nothing conversational is missing. */
function excludedSummary(entries) {
  const out = {};
  const add = (k) => { out[k] = (out[k] || 0) + 1; };
  for (const e of entries) {
    if (e.type === "user" && e.isMeta) add("injected context (system reminders, command caveats)");
    else if (e.type === "attachment" && e.attachment?.type !== "queued_command") add(`attachment: ${e.attachment?.type}`);
    else if (e.type === "system") add(`system: ${e.subtype}`);
    else if (e.type === "assistant") for (const b of e.message?.content || []) if (b.type === "thinking") add("encrypted reasoning block");
  }
  return out;
}

// ---------- markdown rendering ----------
function fence(text, lang = "") {
  const longest = Math.max(2, ...(text.match(/`+/g) || []).map((s) => s.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${text}\n${f}`;
}
const fmtTs = (ts) => (ts ? ts.replace("T", " ").replace(/\.\d+Z$/, " UTC").replace(/Z$/, " UTC") : "unknown time");

// The rendered form of each event kind. Verification searches for exactly these strings.
const RENDER = {
  prompt: (ev, r) => fence(r(ev.text), "text"),
  summary: (ev, r) => fence(r(ev.text), "text"),
  response: (ev, r) => r(ev.text),
  tool_use: (ev, r) => fence(r(JSON.stringify(ev.input, null, 2)), "json"),
  tool_result: (ev, r) => fence(r(ev.text || "(no output)"), "text"),
  handback: (ev, r) => fence(r(ev.text), "text"),
  notification: (ev, r) => fence(r(ev.text), "text"),
};
const isToolKind = (k) => k === "tool_use" || k === "tool_result";
const shown = (ev, opts) => opts.tools || !isToolKind(ev.kind);

// Structural headings, counted outside fenced blocks by the verification.
const HEADINGS = {
  prompt: "### User · ",
  summary: "### Context summary (auto-generated by Claude Code) · ",
  tool_use: "<details><summary>Tool call: ",
  tool_result: "<details><summary>Tool result",
  handback: "<details><summary>Subagent hand-back",
  notification: "<details><summary>Background task notification",
};

/**
 * Render the events of one transcript. `turnBase` continues the turn numbering across day files.
 * `links.agent(toolUseId)` returns {href, label} for an Agent call whose subagent transcript was exported.
 */
function renderEvents(events, opts, redact, { turnBase = 0, links = {} } = {}) {
  const out = [];
  let turn = turnBase;
  let inAssistant = false;
  for (const ev of events) {
    if (!shown(ev, opts)) continue;
    if (ev.kind === "prompt" || ev.kind === "summary") {
      inAssistant = false;
      out.push("---", "");
      if (ev.kind === "prompt") {
        turn++;
        out.push(`## Turn ${turn}`, "", `${HEADINGS.prompt}${fmtTs(ev.ts)}${ev.queued ? " (sent while the assistant was working)" : ""}`, "", RENDER.prompt(ev, redact), "");
      } else {
        out.push(`${HEADINGS.summary}${fmtTs(ev.ts)}`, "");
        out.push("> Claude Code wrote this summary when the context window filled up. It is not a replacement for the", "> conversation: every earlier message is still exported in full above.", "");
        out.push("<details><summary>Show summary</summary>", "", RENDER.summary(ev, redact), "", "</details>", "");
      }
      continue;
    }
    if (ev.kind === "handback" || ev.kind === "notification") {
      inAssistant = false;
      const label = ev.kind === "handback"
        ? `${HEADINGS.handback} (final report of subagent <code>${ev.agentId}</code>) · ${fmtTs(ev.ts)}</summary>`
        : `${HEADINGS.notification} · ${fmtTs(ev.ts)}</summary>`;
      out.push(label, "", RENDER[ev.kind](ev, redact), "", "</details>", "");
      continue;
    }
    if (!inAssistant) {
      out.push(`### Assistant · ${fmtTs(ev.ts)}`, "");
      inAssistant = true;
    }
    if (ev.kind === "response") {
      out.push(RENDER.response(ev, redact), "");
    } else if (ev.kind === "tool_use") {
      const desc = ev.input?.description ? ` — ${ev.input.description}` : "";
      out.push(`${HEADINGS.tool_use}<code>${ev.name}</code>${redact(desc).replace(/</g, "&lt;")}</summary>`, "");
      out.push(RENDER.tool_use(ev, redact), "", "</details>", "");
      const link = links.agent?.(ev.id);
      if (link) out.push(`➡️ **Subagent transcript:** [${link.label}](${link.href})`, "");
    } else if (ev.kind === "tool_result") {
      out.push(`${HEADINGS.tool_result}${ev.isError ? " (error)" : ""}</summary>`, "");
      out.push(RENDER.tool_result(ev, redact), "", "</details>", "");
    }
  }
  return { text: out.join("\n"), turns: turn };
}

// ---------- verification ----------
// Independently re-reads the ORIGINAL JSONL and checks that every event appears in the Markdown, complete and in
// order, and that the number of headings of each kind (outside fenced blocks) equals the number of events.
function verify(originalFile, markdown, redact, opts, { sidechain = false } = {}) {
  const problems = [];
  const events = extractEvents(readJsonl(originalFile), { sidechain }).filter((ev) => shown(ev, opts));

  let cursor = 0;
  events.forEach((ev, i) => {
    const needle = RENDER[ev.kind](ev, redact);
    const at = markdown.indexOf(needle, cursor);
    if (at === -1) {
      const anywhere = markdown.indexOf(needle) !== -1;
      problems.push(`${ev.kind} #${i + 1} (${fmtTs(ev.ts)}) ${anywhere ? "is out of order" : "is MISSING or altered"}: "${ev.text?.slice(0, 60).replace(/\n/g, " ") ?? ev.name}…"`);
    } else cursor = at + needle.length;
  });

  const counts = Object.fromEntries(Object.keys(HEADINGS).map((k) => [k, 0]));
  let openFence = null;
  for (const line of markdown.split("\n")) {
    const f = line.match(/^(`{3,})/);
    if (openFence) {
      if (f && f[1].length >= openFence && line.trim() === f[1]) openFence = null;
    } else if (f) openFence = f[1].length;
    else for (const [k, h] of Object.entries(HEADINGS)) if (line.startsWith(h)) counts[k]++;
  }
  const byKind = {};
  for (const ev of events) byKind[ev.kind] = (byKind[ev.kind] || 0) + 1;
  for (const k of Object.keys(HEADINGS)) {
    if ((byKind[k] || 0) !== counts[k]) problems.push(`${k} count mismatch: JSONL ${byKind[k] || 0}, Markdown ${counts[k]}`);
  }
  return { problems, byKind };
}

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const sha256Text = (text) => crypto.createHash("sha256").update(text).digest("hex");
const kb = (bytes) => `${Math.round(bytes / 1024).toLocaleString("en")} KB`;

/** Copy a file into the private raw folder: never shrink or overwrite with a smaller file; verify the copy. */
function preserve(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (fs.existsSync(dst) && fs.statSync(src).size < fs.statSync(dst).size) {
    console.warn(`${path.basename(src)}: original is smaller than the preserved copy; keeping the preserved copy.`);
    return;
  }
  if (fs.existsSync(dst)) fs.chmodSync(dst, 0o644);
  fs.copyFileSync(src, dst);
  if (sha256(src) !== sha256(dst)) throw new Error(`Copy of ${src} does not match the original`);
  fs.chmodSync(dst, 0o444); // read-only
}

const day = (ts) => (ts ? ts.slice(0, 10) : "unknown-date");

// ---------- main ----------
function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (isInside(opts.out, REPO_ROOT)) {
    console.error(`Refusing to write into the repository (${opts.out}).`);
    console.error("Exports must stay outside the repo until reviewed. Choose another --out directory.");
    process.exit(2);
  }
  const rawDir = path.join(opts.out, "raw");
  const subDir = path.join(opts.out, "submission");
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(subDir, { recursive: true });
  const personalTerms = loadPersonalTerms(opts.out);
  const redact = makeRedactor(opts.redact, personalTerms);
  if (opts.redact) console.log(`Personal terms redacted: ${personalTerms.length} (from ${path.join(opts.out, "redact-terms.txt")})`);

  // 1. Preserve originals: every main transcript and every subagent transcript (with its metadata).
  const sources = fs.existsSync(opts.source) ? fs.readdirSync(opts.source).filter((f) => f.endsWith(".jsonl")) : [];
  if (!sources.length) console.warn(`No transcripts found in ${opts.source} (using existing raw copies only).`);
  for (const f of sources) {
    preserve(path.join(opts.source, f), path.join(rawDir, f));
    const agents = path.join(opts.source, f.replace(/\.jsonl$/, ""), "subagents");
    if (fs.existsSync(agents))
      for (const a of fs.readdirSync(agents)) preserve(path.join(agents, a), path.join(rawDir, f.replace(/\.jsonl$/, ""), "subagents", a));
  }

  // 2. Export + verify every preserved transcript.
  let failed = 0;
  const files = []; // { rel, bytes, sha, raw, rawSha, kind, counts, images, status }
  const sessions = [];
  const write = (rel, text) => {
    const abs = path.join(subDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text, "utf8");
    return abs;
  };

  for (const f of fs.readdirSync(rawDir).filter((x) => x.endsWith(".jsonl")).sort()) {
    const sessionId = f.replace(/\.jsonl$/, "");
    const rawFile = path.join(rawDir, f);
    const entries = readJsonl(rawFile);
    const events = extractEvents(entries);
    if (!events.some((e) => e.kind === "prompt")) continue; // empty / metadata-only session
    const meta = sessionMeta(entries);
    const sessDir = `sessions/${sessionId}`;

    // Subagents of this session, keyed by the Agent tool call that started them.
    const agentDir = path.join(rawDir, sessionId, "subagents");
    const agents = fs.existsSync(agentDir)
      ? fs.readdirSync(agentDir).filter((x) => x.endsWith(".jsonl")).sort().map((x) => {
          const id = x.replace(/^agent-/, "").replace(/\.jsonl$/, "");
          const metaFile = path.join(agentDir, x.replace(/\.jsonl$/, ".meta.json"));
          return { id, file: path.join(agentDir, x), meta: fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, "utf8")) : {} };
        })
      : [];
    const byToolUse = new Map(agents.filter((a) => a.meta.toolUseId).map((a) => [a.meta.toolUseId, a]));

    // Split the main conversation into one file per UTC day of its prompts, so each file stays readable.
    const days = [];
    for (const ev of events) {
      if (!days.length || (ev.kind === "prompt" && day(ev.ts) !== days[days.length - 1].day)) days.push({ day: day(ev.ts), events: [] });
      days[days.length - 1].events.push(ev);
    }
    const launchedIn = new Map(); // toolUseId -> day file
    for (const d of days) for (const ev of d.events) if (ev.kind === "tool_use") launchedIn.set(ev.id, `${d.day}.md`);

    redact.tally.file = `${sessDir}/*.md`;
    let turns = 0;
    let combined = "";
    const dayFiles = [];
    for (const [i, d] of days.entries()) {
      const { text, turns: t } = renderEvents(d.events, opts, redact, {
        turnBase: turns,
        links: { agent: (id) => byToolUse.has(id) ? { href: `subagents/${byToolUse.get(id).id}.md`, label: `${byToolUse.get(id).id} — ${redact(byToolUse.get(id).meta.description || "subagent")}` } : null },
      });
      const header = [
        `# ${redact(meta.title || "Claude Code session")}: ${d.day}`, "",
        `Main conversation, part ${i + 1} of ${days.length} (turns ${turns + 1}–${t}). Session \`${sessionId}\`.`,
        `[Session index](README.md)${i ? ` · [Previous day](${days[i - 1].day}.md)` : ""}${i < days.length - 1 ? ` · [Next day](${days[i + 1].day}.md)` : ""}`, "",
      ].join("\n");
      turns = t;
      const body = `${header}\n${text}\n`;
      combined += body;
      dayFiles.push({ rel: `${sessDir}/${d.day}.md`, body, day: d.day, events: d.events });
    }
    redact.tally.file = null;

    const check = verify(rawFile, combined, redact, opts);
    for (const df of dayFiles) {
      const abs = write(df.rel, df.body);
      files.push({ rel: df.rel, bytes: fs.statSync(abs).size, sha: sha256(abs), kind: "main", images: df.events.reduce((n, e) => n + (e.text?.match(/\[image attachment omitted/g)?.length || 0), 0) });
    }
    if (check.problems.length) failed++;
    console.log(`${check.problems.length ? "FAIL" : "OK  "} main ${sessionId}  (${days.length} day files, ${JSON.stringify(check.byKind)})`);
    for (const p of check.problems) console.log(`     - ${p}`);

    // Subagent transcripts.
    const agentRows = [];
    for (const a of agents) {
      const aEntries = readJsonl(a.file);
      const aEvents = extractEvents(aEntries, { sidechain: true });
      const aMeta = sessionMeta(aEntries);
      const rel = `${sessDir}/subagents/${a.id}.md`;
      redact.tally.file = rel;
      const { text } = renderEvents(aEvents, opts, redact);
      const back = a.meta.toolUseId && launchedIn.has(a.meta.toolUseId) ? `../${launchedIn.get(a.meta.toolUseId)}` : "../README.md";
      const header = [
        `# Subagent ${a.id}: ${redact(a.meta.description || "subagent")}`, "",
        "| | |", "|---|---|",
        `| Agent type | ${a.meta.agentType || "unknown"} |`,
        `| Model(s) | ${[...aMeta.models].join(", ") || a.meta.model || "unknown"} |`,
        `| Started by | Agent tool call \`${a.meta.toolUseId || "unknown"}\` in the main conversation ([open](${back})) |`,
        `| Images omitted | ${aMeta.images} |`, "",
        "> The subagent's task (its first prompt, written by the main assistant) and every step it took, verbatim.",
        "> Its final response was also delivered to the main conversation as a hand-back.", "",
      ].join("\n");
      redact.tally.file = null;
      const body = `${header}\n${text}\n`;
      const abs = write(rel, body);
      const c = verify(a.file, body, redact, opts, { sidechain: true });
      if (c.problems.length) failed++;
      files.push({ rel, bytes: fs.statSync(abs).size, sha: sha256(abs), kind: "subagent", images: aMeta.images });
      agentRows.push({ a, rel, check: c, images: aMeta.images, rawSha: sha256(a.file), rawBytes: fs.statSync(a.file).size });
      console.log(`${c.problems.length ? "FAIL" : "OK  "} subagent ${a.id}  (${JSON.stringify(c.byKind)})`);
      for (const p of c.problems) console.log(`     - ${p}`);
    }

    // Cross-checks between the main conversation and the subagents.
    const agentCalls = events.filter((e) => e.kind === "tool_use" && e.name === "Agent");
    const callsWithout = agentCalls.filter((e) => !byToolUse.has(e.id));
    const agentsWithout = agents.filter((a) => !agentCalls.some((e) => e.id === a.meta.toolUseId));
    const handbacks = new Set(events.filter((e) => e.kind === "handback").map((e) => e.agentId));

    // Session index.
    const index = [
      `# ${redact(meta.title || "Claude Code session")}`, "",
      "| | |", "|---|---|",
      `| Session ID | \`${sessionId}\` |`,
      `| Started / ended | ${fmtTs(events.find((e) => e.ts)?.ts)} / ${fmtTs([...events].reverse().find((e) => e.ts)?.ts)} |`,
      `| Claude Code | ${meta.version || "unknown"} |`,
      `| Model(s) | ${[...meta.models].join(", ") || "unknown"} |`,
      `| Turns (user prompts) | ${check.byKind.prompt || 0} |`,
      `| Assistant responses / tool calls / tool results | ${check.byKind.response || 0} / ${check.byKind.tool_use || 0} / ${check.byKind.tool_result || 0} |`,
      `| Context summaries (compactions) | ${check.byKind.summary || 0} |`,
      `| Subagents | ${agents.length} (hand-backs in the main conversation: ${check.byKind.handback || 0}) |`,
      `| Background task notifications | ${check.byKind.notification || 0} |`,
      `| Images omitted (main conversation) | ${meta.images} |`,
      `| Encrypted reasoning blocks (not exportable) | ${meta.thinkingBlocks} |`, "",
      "## Main conversation, one file per day", "",
      "| Day | Turns | File |", "|---|---|---|",
      ...dayFiles.map((d) => `| ${d.day} | ${d.events.filter((e) => e.kind === "prompt").length} | [${d.day}.md](${d.day}.md) |`), "",
      "## Subagents", "",
      "| Subagent | Type | Task | Started on | Hand-back |", "|---|---|---|---|---|",
      ...agentRows.map((r) => `| [${r.a.id}](subagents/${r.a.id}.md) | ${r.a.meta.agentType || "?"} | ${redact(r.a.meta.description || "").replace(/\|/g, "\\|")} | ${launchedIn.get(r.a.meta.toolUseId)?.replace(/\.md$/, "") || "?"} | ${handbacks.has(r.a.id) ? "yes" : "in the Agent tool result"} |`), "",
    ].join("\n");
    files.push({ rel: `${sessDir}/README.md`, bytes: fs.statSync(write(`${sessDir}/README.md`, index)).size, sha: sha256Text(index), kind: "index", images: 0 });

    sessions.push({ sessionId, rawFile, rawSha: sha256(rawFile), rawBytes: fs.statSync(rawFile).size, check, meta, agentRows, callsWithout, agentsWithout, excluded: excludedSummary(entries), dayFiles });
  }

  // 3. Manifest and redaction report (inside submission/, so they travel with the export).
  const allCounts = {};
  for (const c of Object.values(redact.tally.counts)) for (const [k, n] of Object.entries(c)) allCounts[k] = (allCounts[k] || 0) + n;
  const manifest = [
    "# Transcript export manifest", "",
    `Exported: ${new Date().toISOString()} · Redaction: ${opts.redact ? "on" : "off"} · Tool calls: ${opts.tools ? "included" : "omitted"}`, "",
    "## Source transcripts (kept privately, unredacted)", "",
    "| Transcript | Size | SHA-256 | Verified |", "|---|---|---|---|",
    ...sessions.flatMap((s) => [
      `| main \`${s.sessionId}\` | ${kb(s.rawBytes)} | \`${s.rawSha}\` | ${s.check.problems.length ? "FAIL" : "OK"} |`,
      ...s.agentRows.map((r) => `| subagent \`${r.a.id}\` | ${kb(r.rawBytes)} | \`${r.rawSha}\` | ${r.check.problems.length ? "FAIL" : "OK"} |`),
    ]), "",
    "## Counts", "",
    ...sessions.flatMap((s) => [
      `- Session \`${s.sessionId}\`: ${s.check.byKind.prompt || 0} prompts, ${s.check.byKind.response || 0} responses, ${s.check.byKind.tool_use || 0} tool calls, ${s.check.byKind.tool_result || 0} tool results, ${s.check.byKind.summary || 0} context summaries, ${s.check.byKind.handback || 0} subagent hand-backs, ${s.check.byKind.notification || 0} notifications; ${s.dayFiles.length} day files; ${s.agentRows.length} subagent transcripts.`,
      `- Agent tool calls without a subagent transcript: ${s.callsWithout.length}${s.callsWithout.length ? ` (${s.callsWithout.map((e) => e.id).join(", ")})` : ""}. Subagent transcripts without an Agent call: ${s.agentsWithout.length}.`,
    ]), "",
    "## Exported files", "",
    "| File | Size | SHA-256 |", "|---|---|---|",
    ...files.map((x) => `| ${x.rel} | ${kb(x.bytes)} | \`${x.sha}\` |`), "",
  ].join("\n");
  fs.writeFileSync(path.join(subDir, "MANIFEST.md"), manifest, "utf8");

  const report = [
    "# Redaction and omission report", "",
    "Everything below was replaced in the submission copy only. The private raw transcripts are unchanged.", "",
    "## Redactions by rule (all files)", "",
    "| Rule | Replacements |", "|---|---|",
    ...Object.entries(allCounts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`),
    `| *personal terms configured* | ${personalTerms.length} (the terms themselves are not listed) |`, "",
    "## Redactions by file", "",
    "| File | Rule | Replacements |", "|---|---|---|",
    ...Object.entries(redact.tally.counts).flatMap(([file, c]) => Object.entries(c).map(([k, n]) => `| ${file} | ${k} | ${n} |`)), "",
    "## Omitted image attachments", "",
    "Each image is replaced in place by a marker: `[image attachment omitted: <type>, about <size> KB]`. Images include",
    "screenshots of the application and review sheets of cover artwork that was later withdrawn.", "",
    "| Transcript | Images omitted |", "|---|---|",
    ...sessions.flatMap((s) => [`| main \`${s.sessionId}\` | ${s.meta.images} |`, ...s.agentRows.map((r) => `| subagent \`${r.a.id}\` | ${r.images} |`)]), "",
    "## Entries not exported (not part of the conversation)", "",
    "Claude Code stores injected context and metadata next to the conversation. None of it is a prompt, a response, a",
    "tool call or a tool result; it is counted here so nothing is left out silently.", "",
    "| Kind | Count |", "|---|---|",
    ...sessions.flatMap((s) => Object.entries(s.excluded).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`)), "",
  ].join("\n");
  fs.writeFileSync(path.join(subDir, "REDACTIONS.md"), report, "utf8");

  const readme = [
    "# AI conversation history", "",
    "The complete history of the AI-assisted development of this project, exported from the original Claude Code",
    "transcripts: every prompt, every response, every tool call with its output, every subagent and the context",
    "summaries Claude Code wrote when the conversation got long. It includes the mistakes, the corrections and every",
    "approval, verbatim and in order. Nothing is summarised or shortened.", "",
    "## Contents", "",
    ...sessions.flatMap((s) => [
      `- [\`sessions/${s.sessionId}/README.md\`](sessions/${s.sessionId}/README.md): session index (counts, days, subagents).`,
      `- \`sessions/${s.sessionId}/<day>.md\`: the main conversation, one file per day (${s.dayFiles.map((d) => d.day).join(", ")}).`,
      `- \`sessions/${s.sessionId}/subagents/<id>.md\`: the ${s.agentRows.length} subagent conversations. Each Agent call in the main`,
      "  conversation links to its subagent, and each subagent links back.",
    ]),
    "- [`MANIFEST.md`](MANIFEST.md): source transcripts with SHA-256 checksums, counts and every exported file.",
    "- [`REDACTIONS.md`](REDACTIONS.md): what was redacted or omitted, by rule and by file.", "",
    "## How to read it", "",
    "Each turn starts with the user's message (`### User`), shown verbatim in a text block, followed by the assistant's",
    "replies and its tool calls. Tool calls and their output are in collapsible sections. \"Subagent hand-back\" sections",
    "are reports from subagents delivered into the main conversation; \"Background task notification\" sections are",
    "automatic notices that a long-running command (for example a test suite) finished.", "",
    "## What is left out, and why", "",
    "- **Images** (screenshots of the application, review sheets of cover artwork that was later withdrawn, and images",
    "  embedded in fetched web pages): replaced in place by `[image attachment omitted: …]` or",
    "  `[embedded image omitted: …]`.",
    "- **Redactions:** email addresses, credentials and connection strings, database hosts and IDs, account IDs and",
    "  listed personal terms (such as names and the local Windows user name) are replaced by `[REDACTED-…]` markers.",
    "- **Injected context** that is not part of the conversation (system reminders, environment and tool listings,",
    "  tips, metadata records): counted in `REDACTIONS.md`.",
    "- **The model's internal reasoning:** stored only in encrypted form, so it can't be exported.", "",
    "## How completeness was checked", "",
    "The exporter (`scripts/export-transcripts.mjs` in the repository) re-reads every original transcript and checks",
    "that each prompt, response, tool call, tool result, context summary, hand-back and notification appears in this",
    "export in full and in the original order, and that the number of each kind of heading matches the source. The",
    "original transcripts are kept privately and unchanged; their checksums are in `MANIFEST.md`.", "",
    "## Adding the ChatGPT conversations", "",
    "Planning and review conversations held in ChatGPT are not part of the Claude Code transcripts. To include them:", "",
    "1. In ChatGPT, open each relevant conversation and create a **share link** (Share → Create link), or export",
    "   everything with **Settings → Data controls → Export data** (the e-mailed archive contains `chat.html` and",
    "   `conversations.json`).",
    "2. Put the selected conversations in a `chatgpt/` folder next to this file, one Markdown or HTML file per",
    "   conversation, named `<date>_<topic>.md`. Include only conversations about this project.",
    "3. Review them for personal details, credentials and third-party content before sharing, the same way as here.",
    "   Keep a private, unedited copy of the original archive.",
    "4. List them in a short `chatgpt/README.md`: date, topic, share link if any, and what was redacted.",
    "5. In the submission, link the share URLs or this folder, and mention ChatGPT in the README's AI usage section",
    "   (it was used for planning, reviews and the generated artwork).", "",
  ].join("\n");
  fs.writeFileSync(path.join(subDir, "README.md"), readme, "utf8");

  console.log(`\nRaw copies (private): ${rawDir}\nSubmission copy:      ${subDir}`);
  if (failed) {
    console.error(`\n${failed} export(s) failed verification. Do not submit them.`);
    process.exit(1);
  }
  const n = sessions.reduce((t, s) => t + 1 + s.agentRows.length, 0);
  console.log(`\nAll ${n} transcript(s) (${sessions.length} main, ${n - sessions.length} subagent) verified against the originals.`);
  console.log("Review the submission copy for sensitive information before sharing it.");
}

// Run only when started directly (`node scripts/export-transcripts.mjs`), not when imported for a check.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
