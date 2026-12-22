# AI interaction history

The challenge asks for the full history from every AI tool used.

| File | What it is |
| --- | --- |
| [PROMPTS.md](PROMPTS.md) | Every prompt in order, with what the AI did and what I did with it |
| `claude-code-transcript.md` | Full export of the Claude Code session (all prompts, replies, commands and outputs) |

## How the transcript was exported

`claude-code-transcript.md` was generated from the Claude Code session file with
[`scripts/export_transcript.py`](../../scripts/export_transcript.py), which keeps every prompt, reply, tool call and output,
and replaces personal details (email, home folder, any tokens) with placeholders.

**Re-export at the end of the 24 hours** so it includes the deploy work too:

```bash
python3 -I scripts/export_transcript.py ~/.claude/projects/<project-folder>/<session-id>.jsonl \
  docs/ai-history/claude-code-transcript.md "<your email>" "$HOME" "$(whoami)" "<your GitHub username>"
```

Anything after the username is extra words to hide (case-insensitive), such as your GitHub username or real name.

If you used more than one session, export each one (`claude-code-transcript-2.md`, …).
Alternatively, run `/export` inside Claude Code. Either way, skim the result for anything personal before committing.
