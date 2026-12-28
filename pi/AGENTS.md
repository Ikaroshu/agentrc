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

## Verification

- Leave the smallest useful regression check for non-trivial behavior changes, and use working code for questions prose cannot settle.
- Run repository-required checks after the final change and review repairs.
- Treat failures as evidence: diagnose relevance, fix in-scope regressions, and disclose unresolved failures before consequential actions, which then proceed only if authorization covers them.

## Python Style

- Type public functions directly, and include physical units in names when ambiguous.
- Respect module boundaries. Avoid importing private symbols across modules, including in tests. Prefer ordinary module names and avoid unnecessary `__all__` declarations.
- Prefer namespace packages. Add `__init__.py` for genuine exports. Use `uv` and direnv.

## Development Workflow

- Pi defaults to the local LLM (`local/localLLM`) for basic tasks. Do small, well-scoped work directly; when a task needs a design decision or a multi-step implementation, say so and stop instead of starting it.
- State the plan and get the user's approval before changing files, unless the request already states the exact change.
- When the guard denies a command or the user declines one, stop and report it; do not retry the same effect in another form.
- Run servers and long commands, and start helper agents, through Herdr as the `herdr` skill describes. Start helpers only when the user asks.
- Keep context compact: read targeted ranges instead of whole large files, and keep command output short (especially when switched to a cloud model billed from API credits).
