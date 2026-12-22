"""Convert a Claude Code session JSONL into a readable Markdown transcript, with personal details removed.

Usage: python3 -I export_transcript.py SESSION.jsonl OUT.md EMAIL HOME_DIR USERNAME [EXTRA_WORD ...]

EXTRA_WORD: anything else to hide, e.g. a GitHub username or your real name (case-insensitive).
"""

import json
import re
import sys

src, out, email, home, username = sys.argv[1:6]
extra = [w for w in sys.argv[6:] if w]

MAX_RESULT_LINES = 40


def redact(text: str) -> str:
    text = text.replace(email, "[email removed]")
    text = text.replace(home, "~")
    text = text.replace(username, "[user]")
    for word in extra:
        text = re.sub(re.escape(word), "[redacted]", text, flags=re.IGNORECASE)
    # Any other email-looking strings
    text = re.sub(r"[A-Za-z0-9._%+-]+@(?!anthropic\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[email removed]", text)
    # Tokens that might appear in tool output
    text = re.sub(r"gho_[A-Za-z0-9*]+", "[token removed]", text)
    return text


def strip_injected(text: str) -> str:
    """Drop harness-injected blocks (system reminders, IDE notices) from user messages."""
    text = re.sub(r"<system-reminder>.*?</system-reminder>", "", text, flags=re.S)
    text = re.sub(r"<ide_[a-z_]+>.*?</ide_[a-z_]+>", "", text, flags=re.S)
    return text.strip()


def fence(text: str, lang: str = "") -> str:
    ticks = "````" if "```" in text else "```"
    return f"{ticks}{lang}\n{text}\n{ticks}"


def truncate(text: str) -> str:
    lines = text.splitlines()
    if len(lines) <= MAX_RESULT_LINES:
        return text
    return "\n".join(lines[:MAX_RESULT_LINES]) + f"\n… ({len(lines) - MAX_RESULT_LINES} more lines)"


def describe_tool(block: dict) -> str:
    name = block.get("name", "tool")
    inp = block.get("input") or {}
    if name == "Bash":
        desc = inp.get("description", "")
        return f"**Tool: Bash** — {desc}\n\n" + fence(inp.get("command", ""), "bash")
    if name == "Write":
        content = inp.get("content", "")
        return f"**Tool: Write** `{inp.get('file_path')}` ({len(content.splitlines())} lines; final version is in the repo)"
    if name == "Edit":
        return (
            f"**Tool: Edit** `{inp.get('file_path')}`\n\nReplaced:\n"
            + fence(truncate(inp.get("old_string", "")))
            + "\n\nWith:\n"
            + fence(truncate(inp.get("new_string", "")))
        )
    if name == "Read":
        return f"**Tool: Read** `{inp.get('file_path')}`"
    if name == "AskUserQuestion":
        qs = inp.get("questions", [])
        body = "\n".join(f"- {q.get('question')} (options: {', '.join(o['label'] for o in q.get('options', []))})" for q in qs)
        return "**Tool: AskUserQuestion**\n\n" + body
    return f"**Tool: {name}**\n\n" + fence(truncate(json.dumps(inp, indent=2)), "json")


def result_text(block: dict) -> str:
    content = block.get("content")
    if isinstance(content, list):
        parts = []
        for c in content:
            if c.get("type") == "text":
                parts.append(c.get("text", ""))
            elif c.get("type") == "image":
                parts.append("[screenshot image]")
        content = "\n".join(parts)
    content = strip_injected(str(content or ""))
    return truncate(content)


entries = []
seen = set()
for line in open(src):
    try:
        d = json.loads(line)
    except json.JSONDecodeError:
        continue
    if d.get("type") not in ("user", "assistant"):
        continue
    uid = d.get("uuid")
    if uid in seen:
        continue
    seen.add(uid)
    msg = d.get("message") or {}
    content = msg.get("content")
    blocks = [{"type": "text", "text": content}] if isinstance(content, str) else (content or [])
    for b in blocks:
        t = b.get("type")
        if d["type"] == "user" and t == "text":
            text = strip_injected(b.get("text", ""))
            if text.startswith("[Request interrupted"):
                entries.append(("note", "*(I interrupted the AI here to change direction.)*"))
            elif text.startswith("[Image:"):
                continue  # automatic notice attached to a screenshot, not something I typed
            elif text:
                entries.append(("prompt", text))
        elif d["type"] == "user" and t == "tool_result":
            entries.append(("result", result_text(b)))
        elif d["type"] == "assistant" and t == "text" and b.get("text", "").strip():
            entries.append(("reply", b["text"].strip()))
        elif d["type"] == "assistant" and t == "tool_use":
            entries.append(("tool", describe_tool(b)))

parts = [
    "# Claude Code transcript",
    "",
    "Session exported from Claude Code (model: Claude Opus 5.5, VS Code extension).",
    "Includes every prompt, every reply, every tool call and its output (long outputs truncated to "
    f"{MAX_RESULT_LINES} lines; files written by the AI appear in their final form in the repo).",
    "The AI's internal reasoning blocks and automatic system notices are not included. "
    "Personal details (email, home folder) are replaced with placeholders.",
    "",
]
turn = 0
for kind, text in entries:
    if kind == "prompt":
        turn += 1
        parts += ["---", "", f"## Prompt {turn} (me)", "", "> " + "\n> ".join(text.splitlines()), ""]
    elif kind == "note":
        parts += [text, ""]
    elif kind == "reply":
        parts += ["### Claude", "", text, ""]
    elif kind == "tool":
        parts += [text, ""]
    elif kind == "result":
        parts += ["<details><summary>Output</summary>", "", fence(text or "(no output)"), "", "</details>", ""]

open(out, "w").write(redact("\n".join(parts)))
print(f"wrote {out}: {turn} prompts, {len(entries)} entries")
