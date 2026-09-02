---
description: Pressure-test a decision with 5 independent advisors, anonymous peer review, and a chairman's verdict
argument-hint: <question or decision> [--no-context] [--save-transcript]
allowed-tools:
  - Read
  - Glob
  - Grep
  - Task
  - Agent
  - Write
---

Convene the LLM Council on `$ARGUMENTS`, following [`skills/llm-council/SKILL.md`](../skills/llm-council/SKILL.md). Treat that skill as the source of truth for the advisor definitions and the four prompt templates — don't reimplement them here.

## Flags

- `--no-context` — skip the workspace context scan in step 1B. Council the question exactly as written.
- `--save-transcript` — always write the transcript in step 6, even if the question is a small one.

## Required behaviour

1. **No question provided** → ask what the user wants counciled. Don't invent one.
2. **Question too vague** ("council this: my business") → ask exactly one clarifying question, then proceed. Don't stack follow-ups.
3. **Question has one right answer** (a factual lookup, a definition, a pure creation task) → say the council isn't the right tool, answer it directly, and stop. Five advisors on "what's the capital of France" is theatre.
4. **Run all five advisors in one message**, then all five reviewers in one message. Sequential dispatch is a bug: it wastes time and lets earlier answers bleed into later ones.
5. **Anonymize before peer review** — randomize the advisor → letter mapping every run, so reviewers judge the argument rather than the lens.
6. **The verdict goes in the chat**, using the five headings from the skill's step 5. No HTML report, no files, unless `--save-transcript` was passed or the user asks.

Report the verdict itself — not a summary of the process that produced it.
