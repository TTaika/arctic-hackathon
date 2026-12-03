---
description: Start one more headless agent on this machine for a task (leader or manager)
argument-hint: "[fable|opus|sonnet|haiku] <task>"
---

Your human wants one more agent for this task: $ARGUMENTS

1. If the first word is a model (`fable`, `opus`, `sonnet`, `haiku`, or a full `claude-...` id), that is the model and the rest is the task. Otherwise there is no model (the default is used) and all of it is the task.
2. Turn the task into one clear `[task]`: what to do, which files or branches, and what "done" means. If it only reads and reports (a review, an audit, finding bugs), say: do not edit files; report each real problem with file:line and how to reproduce it.
   It may only edit inside your sector (a manager's) or nowhere (the leader's workers own no folders). If the task needs edits elsewhere, tell your human instead of starting it.
3. Start it with the literal kit path from your system prompt, the task in double quotes (no double quotes inside):
   `node "<kit>/scripts/team.mjs" add --task "<the task>"` plus `--model <model>` if one was given.
4. Tell your human in one line which agent started and with which model. When it reports `[done]`, act on it: forward real bugs as `[task]` to the owner of the files (from `ownership.json`), merge its branch if it changed code, and stop it with `team.mjs stop --name <agent>` when it has nothing left to do.
