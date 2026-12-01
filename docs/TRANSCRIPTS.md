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

1. **Keeps the originals.** It copies each `.jsonl` byte-for-byte into `raw/`, checks the copy's SHA-256
   against the original, and makes the copy read-only. It never modifies the files under `~/.claude`, and
   never deletes or shrinks a copy it already has.
2. **Exports to Markdown.** It writes one file per session to `markdown/<date>_<session-id>.md`, with every
   user prompt (verbatim) and assistant response (verbatim) in chronological order, grouped into turns.
   Tool calls and their output are included in collapsible sections.
3. **Checks the export.** It re-reads the original JSONL and confirms that every prompt and response
   appears in the Markdown in full and in the original order, and that the prompt counts match.
   If anything is missing, changed or out of order, it lists the problem and exits with code 1.
4. **Writes `MANIFEST.md`.** This lists each export with its prompt/response counts, check result and the
   SHA-256 of the raw transcript it came from.

Output goes to `%USERPROFILE%\eneba-internship-transcripts\`, **outside this repository**. The script
refuses to write anywhere inside the repo.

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
- **Subagent conversations.** If any exist, the file header says so.

### Redacting personal details

Besides the built-in rules (emails, secrets, database connection details), the export redacts any terms listed in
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
4. Only after reviewing them, copy the reviewed files from `markdown/` (and `MANIFEST.md`) to wherever the
   submission needs them. The `raw/` folder stays private and is never committed: it is unredacted.

`.gitignore` also blocks `*.jsonl` and `transcripts/` as a second safeguard against committing transcripts
by accident.
