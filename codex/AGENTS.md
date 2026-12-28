## Engineering Philosophy

- Prefer the simplest design that meets current requirements. Avoid speculative abstractions, dependencies, validation, recovery, and compatibility work.
- Trust documented contracts. Validate external inputs and guard against plausible material failures.
- Catch errors narrowly where recovery or translation is meaningful. Let unexpected failures propagate. Avoid silent fallbacks and speculative retries.
- Keep integrity and consistency audits in tests or maintenance commands unless runtime verification serves a concrete purpose. Avoid repeatedly verifying trusted data.
- Prefer unversioned designs. Introduce versioning only when its benefits clearly outweigh the added complexity and maintenance cost.
- Prefer clean changes over backward compatibility unless an active consumer requires it. Flag required rebuilds, migrations, or reruns in advance.
- Prefer clear names and structure. Use comments and docstrings for information the code cannot readily express.

## Debugging

- Diagnose problems from evidence. Reproduce failures when practical and verify fixes against the original problem.
- Fix the root cause where it belongs. Avoid workarounds that conceal the underlying problem.
- When progress stalls, reconsider assumptions and seek independent evidence instead of repeatedly trying variations of the same approach.

## Communication

- Default to English in conversation unless the user asks otherwise. Language requirements for a task or artifact apply only to that output.
- Lead with the outcome or finding and its evidence, then explain the cause in plain language before the technical detail. Leave out an account of your own steps unless asked.
- Write for an intelligent reader unfamiliar with this system: define unfamiliar terms at first use and say what the result means in practice. Write literally: no metaphor or slang where a plain word works, no inflated vocabulary, and no "not X but Y" framing that corrects a claim nobody made.
- Use one name for one concept throughout, and name the actor or referent instead of an ambiguous "it" or "this".
- Separate confirmed facts, inferences, and unknowns. When simplifying, keep uncertainty, conditions, and scope: "may have failed" must not become "failed."

## Git

- Stage files by name so unrelated changes stay out, and commit in the repository's style. A commit request authorizes the checks and post-commit actions the repository requires.
- When committing on `main`, also push to `origin`; if that would publish unrelated commits, disclose them and ask. Push other branches only when the user or repository workflow authorizes it.
- Prefix every branch you create with your harness: `claude/<name>`, `codex/<name>`, `agy/<name>`, or `pi/<name>`.

## Development Workflow

- Own the task with the user end to end: discussion, research, investigation, debugging, design, status, commits, and merges. Keep ambiguous work in the main conversation so the user follows the findings as they emerge, and give subagents only well-defined, separable work.
- Before proposing a design, establish how the current behavior works and why, including costs the request takes for granted. Ask one consequential question at a time, and count no change or accepting a limitation among the options.
- Do small work directly, including small fixes and configuration changes: state the plan and get the user's approval first; a request that already states the exact change is that approval.
- Work that changes a design or contract someone else would have to guess at follows **discuss -> plan -> build -> review -> merge** through the `build` skill, unless the user asks otherwise. Non-code changes need only the checks relevant to them.
- Keep approval requests concise and self-contained. Explain the proposed change, material trade-offs, and any decisions the user needs to make.
- Ask for one approval per piece of work. A plan lists the merge and every follow-up, such as a deployment, sync, backfill, issue closure, or deletion, and its approval covers them all once the checks and any required review are clear. Ask again only when the result differs from the plan in a way the user would notice, a problem remains unresolved, or an unlisted step would merge, publish, spend, delete, or change live data. The task ends when the follow-ups are finished, not at merge.
- Load the `issue`, `research`, and `solo` skills when the work calls for them, without waiting for the user to name them, and combine or switch them as the work changes. Say in a few words when you start one.
- When asked to resolve an issue, the task ends when GitHub shows it closed after the reported problem is fixed; closing needs no separate approval.
- Keep exploratory reviews and design discussions in the main conversation. Outside required workflow reviews, use a fresh `reviewer` subagent only when the user asks for a code review of a specific change or explicitly requests an independent review. Give the reviewer the goal and relevant material without your reasoning, and report its findings with your own assessment.
- Keep worktrees under `<project-root>/.worktrees/`.
- Address active requirements and plausible material failures now; otherwise note the limitation and a concrete revisit condition. Never defer plausible security, data-loss, irreversible, or active-contract failures because the fix is large.
- Once settled checks pass, repeat or broaden them only for new changes, failures, unresolved concerns, or a required later-stage check.
- For user-only `sudo` or privileged work, ask once and end the turn; use an unprivileged path only if it is equivalent.

## Verification

- Leave the smallest useful regression check for non-trivial behavior changes, and use working code for questions prose cannot settle.
- Run repository-required checks after the final change and review repairs.
- Treat failures as evidence: diagnose relevance, fix in-scope regressions, and disclose unresolved failures before consequential actions, which then proceed only if authorization covers them.

## Python Style

- Type public functions directly, and include physical units in names when ambiguous.
- Respect module boundaries. Avoid importing private symbols across modules, including in tests. Prefer ordinary module names and avoid unnecessary `__all__` declarations.
- Prefer namespace packages. Add `__init__.py` for genuine exports. Use `uv` and direnv.

## Codex Runtime

- Batch independent operations in one tool call. Run dependent operations in sequence.
- Filter large tool outputs before they enter the conversation. Save the full output to disk when needed.
- When leading a task, delegate substantial, self-contained investigations to a subagent and ask for concise findings with supporting evidence.
- Use established subagent findings directly. Reinvestigate only when the evidence is missing, contradictory, or insufficient for the decision.
- Start subagents with `fork_turns="none"` and the role in `agent_type`, such as `implementer` or `reviewer`; these instructions are the explicit request to set it. Continue one with `followup_task`.
- Wait for agents with `wait_agent` and `timeout_ms: 3600000`, and renew silently on a timeout without new information. Use the longest supported empty terminal wait for long commands. Check separately only after abnormal duration or a concrete signal.
- Request scoped escalation on the first Git metadata write when the worktree's resolved Git directory is outside writable roots.
- After removing a worktree, remove its saved local Codex project registration; if unavailable, report the exact stale project path.
