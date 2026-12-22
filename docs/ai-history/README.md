# AI interaction history

The challenge asks for the full history from every AI tool used.

| File | What it is |
| --- | --- |
| [PROMPTS.md](PROMPTS.md) | **Start here.** Every prompt in order, with the grammar corrected, plus a RACE version (Role, Action, Context, Expectation), what the AI did, and what I did with it |
| [claude-code-transcript.md](claude-code-transcript.md) | Full export of the Claude Code session: a clickable list of my prompts, then every prompt, reply, command and output. Tool calls are folded; click to expand |

All AI work was done in one tool, Claude Code, in one session.

## How the transcript was exported

`claude-code-transcript.md` was generated from the Claude Code session file with
[`scripts/export_transcript.py`](../../scripts/export_transcript.py), which keeps every prompt, reply, tool call and output,
and replaces personal details (email, home folder, name, tokens, database passwords and hosts) with placeholders.
It changes the layout (folding tool calls, labelling automatic messages) and shows my prompts with the grammar
corrected, using [prompt-cleanups.json](prompt-cleanups.json). Claude's replies, commands and outputs are not changed.

**Re-export at the end of the 24 hours** so it includes the deploy work too:

```bash
python3 -I scripts/export_transcript.py ~/.claude/projects/<project-folder>/<session-id>.jsonl \
  docs/ai-history/claude-code-transcript.md "<your email>" "$HOME" "$(whoami)" "<your GitHub username>"
```

Anything after the username is extra words to hide (case-insensitive), such as your GitHub username or real name.

If you used more than one session, export each one (`claude-code-transcript-2.md`, …).
Alternatively, run `/export` inside Claude Code. Either way, skim the result for anything personal before committing.
