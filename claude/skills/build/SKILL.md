---
name: build
description: Takes work that changes a design or contract from a plan the user approves in chat, through implementation and review by subagents, to a merge request. Use once no design question remains open on such work; not for design discussion, small work done directly, or solo runs.
---

# Build

You own the conversation, the plan, and the merge. The `implementer` subagent builds and repairs the change. A fresh `reviewer` subagent reviews it, so the review does not inherit the implementer's assumptions.

## Plan

Don't ask whether to write the plan. If a design question is open, ask that instead; otherwise present the plan in chat. The user approves this text and reads nothing else, so keep it to about 150 words:

- **Result:** what will be different for the user.
- **How:** the approach in plain words.
- **Choices we haven't discussed:** each with its effect.
- **Costs:** what the user gives up, spends, or accepts as a limitation, and what is still unknown.

Every choice that affects behavior, cost, data, or scope belongs in the plan, even when that makes it longer. Ask for approval.

## Brief

After approval, write the brief to `<project-root>/.plans/<name>.md`, uncommitted. The implementer and the reviewer have not seen the conversation, and this file is the contract both work from. Do not ask the user to read it. It contains:

- the approved plan, word for word;
- the evidence, file paths, and constraints needed to avoid guessing intent;
- the behavioral evidence and exact checks that demonstrate delivery. If the change starts trusting state it used to recheck, confirm that state once on real data; this is a one-time check, not a runtime guard.

State what must be true, not steps, commit boundaries, or code structure the design does not require. Check the brief against the conversation for dropped agreements, contradictions, and scope growth. If writing it exposes a choice that belonged in the plan, take that choice to the user first. Keep the brief current as decisions change.

## Implement

1. From main, create the worktree `<project-root>/.worktrees/<name>` on a new branch and record the review base commit.
2. Start the `implementer` with the brief's path, the worktree, and the review base.
3. Tell the user the build has started, and leave the work alone until the implementer reports.

Answer questions within the approved plan yourself. Take a change to the plan to the user, update the brief, and continue the same implementer.

## Review

When the implementer reports a clean committed candidate with passing verification, start the `reviewer` with the brief's path, the worktree, the review base, and the candidate commit. Leave out the implementer's report and reasoning.

Send findings to the same implementer for repair. If it disputes a finding with concrete evidence, forward that evidence to the reviewer and accept the revised answer. After repair and re-verification, have the same reviewer make a second pass over the repair and its plausible interactions. Stop after two passes: if a required repair or material uncertainty remains, take it to the user instead of starting a third.

## Merge request

When a review pass is clear, ask the user for merge approval. Give what changed, any difference from the approved plan, the verification, the remaining risk, and every follow-up the work still needs, such as a deployment, sync, backfill, or issue closure. A later change or failed check invalidates the approval.

After approval, use the `merge` skill and finish the listed follow-ups. Record the lasting reasons for the design in the merge commit message or the issue, then delete the brief.
