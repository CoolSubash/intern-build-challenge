"""Convert a Claude Code session JSONL into a readable Markdown transcript, with personal details removed.

Usage: python3 -I export_transcript.py SESSION.jsonl OUT.md EMAIL HOME_DIR USERNAME [EXTRA_WORD ...]

EXTRA_WORD: anything else to hide, e.g. a GitHub username or your real name (case-insensitive).

What it keeps: every prompt (including ones sent while Claude was working), every reply, and every tool
call with its output. Prompts with an entry in docs/ai-history/prompt-cleanups.json (keyed by prompt number) are
shown with corrected grammar. What it changes, for readability only: tool calls are folded into
expandable blocks, automatic context summaries are collapsed and labelled, and pasted-text markers are
replaced with a "(pasted)" label.
"""

import json
import os
import re
import sys

src, out, email, home, username = sys.argv[1:6]
extra = [w for w in sys.argv[6:] if w]

MAX_RESULT_LINES = 40
SUMMARY_START = "This session is being continued from a previous conversation"


def redact(text: str) -> str:
    # Secrets first, so later word replacements can't break these patterns.
    # Database passwords: any postgres URL's user:password, Neon passwords, and Neon endpoint hosts.
    text = re.sub(r"(postgres(?:ql)?(?:\+\w+)?://[^:/@\s]+):[^@\s]+@", r"\1:[password removed]@", text)
    text = re.sub(r"npg_[A-Za-z0-9]+", "[password removed]", text)
    text = re.sub(r"[A-Za-z0-9-]*-pooler\.[a-z0-9.-]*neon\.tech|ep-[a-z0-9-]+\.[a-z0-9.-]*neon\.tech", "[neon host]", text)
    # Tokens that might appear in tool output
    text = re.sub(r"gh[op]_[A-Za-z0-9*]+", "[token removed]", text)
    text = text.replace(email, "[email removed]")
    text = text.replace(home, "~")
    text = text.replace(username, "[user]")
    for word in extra:
        text = re.sub(re.escape(word), "[redacted]", text, flags=re.IGNORECASE)
    # Phone numbers (US style: 555-555-5555, 555.555.5555, 5555555555)
    text = re.sub(r"(?<!\d)\d{3}[-. ]?\d{3}[-. ]?\d{4}(?!\d)", "[phone removed]", text)
    # Any other email-looking strings
    text = re.sub(r"[A-Za-z0-9._%+-]+@(?!anthropic\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[email removed]", text)
    return text


def strip_injected(text: str) -> str:
    """Drop harness-injected blocks (system reminders, IDE notices) from user messages."""
    text = re.sub(r"<system-reminder[^>]*>.*?</system-reminder[^>]*>", "", text, flags=re.S)
    text = re.sub(r"<ide_[a-z_]+>.*?</ide_[a-z_]+>", "", text, flags=re.S)
    return text.strip()


def clean_prompt(text: str) -> str:
    """Show pasted text with a plain label instead of the raw <pasted_content> markers."""
    text = re.sub(r"<pasted_content[^>]*>\s*", "*(pasted)*\n", text)
    text = re.sub(r"\s*</pasted_content[^>]*>", "", text)
    return text.strip()


def fence(text: str, lang: str = "") -> str:
    ticks = "````" if "```" in text else "```"
    return f"{ticks}{lang}\n{text}\n{ticks}"


def truncate(text: str) -> str:
    lines = text.splitlines()
    if len(lines) <= MAX_RESULT_LINES:
        return text
    return "\n".join(lines[:MAX_RESULT_LINES]) + f"\n… ({len(lines) - MAX_RESULT_LINES} more lines)"


def html_escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def describe_tool(block: dict) -> tuple[str, str]:
    """Return (one-line summary, body) for a tool call."""
    name = block.get("name", "tool")
    inp = block.get("input") or {}
    if name == "Bash":
        return f"Bash: {inp.get('description', '')}", fence(inp.get("command", ""), "bash")
    if name == "Write":
        content = inp.get("content", "")
        return f"Write {inp.get('file_path')}", f"{len(content.splitlines())} lines. The final version is in the repo."
    if name == "Edit":
        body = (
            "Replaced:\n" + fence(truncate(inp.get("old_string", ""))) + "\n\nWith:\n" + fence(truncate(inp.get("new_string", "")))
        )
        return f"Edit {inp.get('file_path')}", body
    if name == "Read":
        return f"Read {inp.get('file_path')}", ""
    if name == "AskUserQuestion":
        qs = inp.get("questions", [])
        body = "\n".join(f"- {q.get('question')} (options: {', '.join(o['label'] for o in q.get('options', []))})" for q in qs)
        return "Asked me a question", body
    if name in ("Agent", "SendMessage"):
        return f"{name}: {inp.get('description') or inp.get('summary') or ''}", fence(truncate(json.dumps(inp, indent=2)), "json")
    return name, fence(truncate(json.dumps(inp, indent=2)), "json")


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


def add_user_text(entries: list, text: str, mid_turn: bool = False) -> None:
    text = strip_injected(text)
    if not text or re.match(r"\s*\[Image[: ]", text):
        return  # automatic notice attached to a screenshot, not something I typed
    if text.startswith("[Request interrupted"):
        entries.append(("note", "*(I interrupted the AI here to change direction.)*"))
    elif text.startswith(SUMMARY_START):
        entries.append(("summary", text))
    elif text.startswith("<agent-message"):
        entries.append(("auto", "Report from a helper agent Claude started (not typed by me)", text))
    elif text.startswith("<task-notification"):
        entries.append(("auto", "Automatic notice: a background command finished (not typed by me)", text))
    else:
        entries.append(("prompt", clean_prompt(text), mid_turn))


entries: list = []
results: dict[str, str] = {}
seen = set()
for line in open(src):
    try:
        d = json.loads(line)
    except json.JSONDecodeError:
        continue
    kind = d.get("type")
    uid = d.get("uuid")
    if uid and uid in seen:
        continue
    seen.add(uid)
    if kind == "attachment":
        att = d.get("attachment") or {}
        if att.get("type") == "queued_command":
            prompt = att.get("prompt")
            text = prompt if isinstance(prompt, str) else "\n".join(p.get("text", "") for p in prompt or [] if p.get("type") == "text")
            add_user_text(entries, text, mid_turn=True)
        continue
    if kind not in ("user", "assistant"):
        continue
    msg = d.get("message") or {}
    content = msg.get("content")
    blocks = [{"type": "text", "text": content}] if isinstance(content, str) else (content or [])
    for b in blocks:
        t = b.get("type")
        if kind == "user" and t == "text":
            add_user_text(entries, b.get("text", ""))
        elif kind == "user" and t == "tool_result":
            results[b.get("tool_use_id")] = result_text(b)
        elif kind == "assistant" and t == "text" and b.get("text", "").strip():
            entries.append(("reply", b["text"].strip()))
        elif kind == "assistant" and t == "tool_use":
            entries.append(("tool", b))

# Grammar fixes written after the session, keyed by prompt number (no original wording is stored).
cleanups_file = os.path.join(os.path.dirname(os.path.abspath(out)), "prompt-cleanups.json")
CLEANUPS = json.load(open(cleanups_file))["prompts"] if os.path.exists(cleanups_file) else {}


def squash(text: str) -> str:
    return " ".join(text.split())


prompts = [e for e in entries if e[0] == "prompt"]
CLEANED = {id(e): CLEANUPS.get(str(n)) for n, e in enumerate(prompts, 1)}


def cleaned_entry(e: tuple) -> str | None:
    return CLEANED.get(id(e))
tool_count = sum(1 for e in entries if e[0] == "tool")

parts = [
    "# Claude Code transcript",
    "",
    "The full session that built DealDesk, exported from Claude Code (model: Claude Opus 5.5, VS Code extension).",
    "",
    "**How to read it**",
    "",
    "- **My prompts** are shown with their grammar and wording corrected after the session. Their original meaning and "
    "chronological order are preserved, and no new requirements have been added.",
    "- **Claude's replies** are shown in full.",
    f"- **Tool calls** ({tool_count} in total: commands, file edits, reads) are folded. Click one to see the exact command "
    f"and its output (long outputs cut to {MAX_RESULT_LINES} lines). Files the AI wrote are in their final form in the repo.",
    "- When the conversation got too long, Claude Code summarised it automatically before continuing. Those "
    "summaries are folded and labelled; I didn't write them.",
    "- Reports from helper agents and 'background command finished' notices are folded and labelled; I didn't type them.",
    "- Not included: the AI's internal reasoning and automatic system notices. Personal details (email, home folder, "
    "name, GitHub username, database passwords and hosts) are replaced with placeholders.",
    "",
    f"## My prompts ({len(prompts)})",
    "",
]
for n, e in enumerate(prompts, 1):
    _, text, mid = e
    first = squash(cleaned_entry(e) or text.replace("*(pasted)*", "(pasted)"))
    preview = first[:110] + ("…" if len(first) > 110 else "")
    preview = preview.replace("[", "(").replace("]", ")")
    parts.append(f"{n}. [{preview}](#prompt-{n}){' *(sent while Claude was working)*' if mid else ''}")
parts += ["", ""]

turn = 0
summaries = 0
for e in entries:
    kind = e[0]
    if kind == "prompt":
        turn += 1
        _, text, mid = e
        label = " (sent while Claude was working)" if mid else ""
        shown = cleaned_entry(e) or text
        parts += ["---", "", f'<a id="prompt-{turn}"></a>', "", f"## Prompt {turn}{label}", "", "> " + "\n> ".join(shown.splitlines()), ""]
    elif kind == "note":
        parts += [e[1], ""]
    elif kind == "summary":
        summaries += 1
        parts += [
            "---",
            "",
            f"<details><summary><b>Automatic context summary {summaries}</b> (written by Claude Code when the conversation "
            "got long, not by me; click to read)</summary>",
            "",
            fence(e[1]),
            "",
            "</details>",
            "",
        ]
    elif kind == "auto":
        parts += [f"<details><summary><i>{html_escape(e[1])}</i></summary>", "", fence(truncate(e[2])), "", "</details>", ""]
    elif kind == "reply":
        parts += ["**Claude:**", "", e[1], ""]
    elif kind == "tool":
        block = e[1]
        summary, body = describe_tool(block)
        output = results.get(block.get("id"))
        parts += [f"<details><summary>🔧 {html_escape(summary)}</summary>", ""]
        if body:
            parts += [body, ""]
        if output is not None:
            parts += ["Output:", "", fence(output or "(no output)"), ""]
        parts += ["</details>", ""]

doc = "\n".join(parts)
# Also use the corrected wording where a prompt is quoted in full elsewhere (e.g. inside the automatic summaries).
originals = {e[1]: cleaned_entry(e) for e in prompts if cleaned_entry(e) and len(e[1]) > 25}
for original in sorted(originals, key=len, reverse=True):
    doc = doc.replace(original, originals[original])
open(out, "w").write(redact(doc))
print(f"wrote {out}: {turn} prompts, {tool_count} tool calls, {summaries} automatic summaries")
