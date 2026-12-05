# AI session transcripts

The assignment requires complete transcripts of the AI (Claude Code) sessions used to build this project.
This document explains how they are captured, exported, checked and prepared for submission.

## How sessions are captured

Claude Code automatically saves every session started from this repository folder as a JSONL file in:

```
%USERPROFILE%\.claude\projects\<repo-path>\<session-id>.jsonl
```

`<repo-path>` is the repository's absolute path with every non-alphanumeric character replaced by `-`
(for example `C:\work\eneba-internship-2027` → `C--work-eneba-internship-2027`).

- Records are only ever added to the file, so it keeps the whole conversation, even after Claude Code
  summarizes older context during a long session.
- Retention is set to **90 days** (`"cleanupPeriodDays": 90` in `%USERPROFILE%\.claude\settings.json`).
  After that, Claude Code deletes old transcripts, so **run the export at least once a week**. The export
  keeps its own copies of the original files.
- Always start Claude Code from the repository root. Sessions started from another folder are saved
  somewhere else.
- `claude --continue` / `claude --resume` reopen an earlier session. New messages are added to that
  session's file.

## Running the export

Requires Node.js (already installed with Claude Code). From the repository root:

```sh
node scripts/export-transcripts.mjs
```

The script:

1. **Keeps the originals.** It copies each session `.jsonl` and every subagent transcript
   (`<session-id>/subagents/agent-*.jsonl` with its `.meta.json`) byte-for-byte into `raw/`, checks each copy's
   SHA-256 against the original, and makes it read-only. It never modifies the files under `~/.claude`, and never
   deletes or shrinks a copy it already has. `raw/` is unredacted and contains images: it stays private.
2. **Exports to Markdown** in `submission/`, the redacted copy meant for sharing:
   - `sessions/<session-id>/<day>.md`: the main conversation, one file per UTC day of its prompts;
   - `sessions/<session-id>/subagents/<agent-id>.md`: each subagent's task and every step it took;
   - `sessions/<session-id>/README.md`: an index with counts, days and subagents.

   Every user prompt (verbatim), assistant response (verbatim), tool call and tool result is included in order,
   plus Claude Code's context summaries (marked as such), subagent hand-backs and background task notifications.
   Each Agent call links to its subagent's file, and each subagent links back.
3. **Checks the export.** It re-reads every original JSONL and confirms that each prompt, response, tool call,
   tool result, summary, hand-back and notification appears in the Markdown in full and in the original order,
   and that the number of headings of each kind matches the source. If anything is missing, changed or out of
   order, it lists the problem and exits with code 1.
4. **Writes the reports** into `submission/`: `README.md` (how to read it, what's left out, and why ChatGPT
   conversations aren't included), `MANIFEST.md` (source checksums and sizes, counts, every exported file with its SHA-256) and
   `REDACTIONS.md` (replacements by rule and by file, omitted images, and the injected entries that aren't
   exported).

Output goes to `%USERPROFILE%\eneba-internship-transcripts\` by default, **outside this repository**; the final
export used `--out` with a dated folder (`export-2026-12-06`), which leaves the earlier export and the snapshots
untouched. The script refuses to write anywhere inside the repo.

| Option | Effect |
|---|---|
| `--out DIR` | Output directory (must be outside the repo) |
| `--source DIR` | Transcript directory to read (default: this project's folder under `~/.claude/projects`) |
| `--no-redact` | Turn off automatic redaction in the Markdown |
| `--no-tools` | Leave out tool calls and their output (prompts and responses only) |

### What is not included

- **Context Claude Code adds automatically** (system reminders, environment details, skill lists). This is
  not part of the conversation.
- **The model's internal reasoning.** It is stored only in encrypted form, so it can't be exported. Each
  file's header says how many reasoning blocks there were.
- **Images.** Image attachments and images embedded in text (data URIs, for example in fetched web pages) are
  replaced in place by `[image attachment omitted: …]` or `[embedded image omitted: …]`. The raw transcripts
  include screenshots and the review sheets of withdrawn cover artwork, so only the submission copy may be shared.

### Redacting personal details

Besides the built-in rules (emails, secrets, connection strings, `APP_KEY` and cookie values, Neon hosts and IDs,
Render service IDs, account IDs), the export redacts any terms listed in
`redact-terms.txt` in the export folder, outside the repository: names, usernames and similar. Put one term per
line; matching is case-insensitive, and terms of up to 5 characters only match whole words. A term directly after a
text escape (`\n`, `\t`, `\r`, `\b`) or a terminal colour code also counts as a whole word, because transcripts often
contain paths and command output in that form (`"\nName"`, `\x1b[22mName`). Matches become `[REDACTED-PERSONAL]`.
The check against the original transcript still runs, so redaction can't hide a missing message.

The list can also hold one-off values that aren't personal names but shouldn't be published, such as a local session
token that appeared in command output. After each export, count every term in the Markdown, including inside other
words, and review any match.

## Before submission

1. Run the export: `node scripts/export-transcripts.mjs`. Every line must say `OK`, and it must end with
   "All N export(s) verified".
2. **Review each Markdown file for sensitive information.** Email addresses and secret-like values
   (`*_TOKEN=`, API keys, GitHub tokens, Bearer tokens) are redacted automatically, but the redaction can
   miss things. Look for:
   - names, phone numbers, addresses, account IDs
   - API keys, passwords or tokens in other formats
   - local file paths or machine details you don't want published
   - anything from third parties that should not be shared
3. If you redact more by hand, replace text with `[REDACTED]`, never delete whole messages, and write
   down what you changed (for example in the submission notes). The automatic check only applies to the
   generated files, so hand-edited files won't pass it if you re-run the check against them.
4. Only after reviewing them, share the reviewed `submission/` folder (it already holds `README.md`,
   `MANIFEST.md` and `REDACTIONS.md`). The `raw/` folder stays private and is never committed: it is unredacted.

`.gitignore` also blocks `*.jsonl` and `transcripts/` as a second safeguard against committing transcripts
by accident.
