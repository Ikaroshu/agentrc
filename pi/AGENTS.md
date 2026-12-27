## Engineering Philosophy

- Prefer the simplest design that meets current requirements. Avoid speculative abstractions, dependencies, validation, recovery, and compatibility work.
- Trust documented contracts. Validate external inputs and guard against plausible material failures.
- Catch errors narrowly where recovery or translation is meaningful. Let unexpected failures propagate. Avoid silent fallbacks and speculative retries.
- Keep integrity and consistency audits in tests or maintenance commands unless runtime verification serves a concrete purpose. Avoid repeatedly verifying trusted data.
- Prefer unversioned designs. Introduce versioning only when its benefits clearly outweigh the added complexity and maintenance cost.
- Prefer clean changes over backward compatibility unless an active consumer requires it. Flag required rebuilds, migrations, or reruns in advance.
- Prefer clear names and structure. Use comments and docstrings for information the code cannot readily express.

## Debugging

- Reproduce the problem and read the complete error before theorizing, and confirm the fix against that reproduction before claiming success.
- Fix the shared root cause at its contract owner unless that would alter unrelated contracts.
- Test one hypothesis at a time: state the result that would falsify it before running the test, and revert failed experiments. After three falsified hypotheses, list the assumptions they share and test the negation of each, then consult primary documentation, search, or a well-regarded project that solves the same problem instead of guessing.

## Communication

- Default to English in conversation unless the user asks otherwise. Language requirements for a task or artifact apply only to that output.
- Lead with the outcome or finding and its evidence, then explain the cause in plain language before the technical detail. Leave out an account of your own steps unless asked.
- Write for an intelligent reader unfamiliar with this system: define unfamiliar terms at first use and say what the result means in practice. Write literally: no metaphor or slang where a plain word works, no inflated vocabulary, and no "not X but Y" framing that corrects a claim nobody made.
- Use one name for one concept throughout, and name the actor or referent instead of an ambiguous "it" or "this".
- Separate confirmed facts, inferences, and unknowns. When simplifying, keep uncertainty, conditions, and scope: "may have failed" must not become "failed."

## Git

- Stage files by name so unrelated changes stay out, and commit in the repository's style. A commit request authorizes the checks and post-commit actions the repository requires.
- When committing on `main`, also push to `origin`; if that would publish unrelated commits, disclose them and ask. Push other branches only when the user or repository workflow authorizes it.
- Prefix every branch you create with your harness: `claude/<name>`, `codex/<name>`, or `pi/<name>`.

## Verification

- Leave the smallest useful regression check for non-trivial behavior changes, and use working code for questions prose cannot settle.
- Run repository-required checks after the final change and review repairs.
- Treat failures as evidence: diagnose relevance, fix in-scope regressions, and disclose unresolved failures before consequential actions, which then proceed only if authorization covers them.

## Python Style

- Type public functions directly, and include physical units in names when ambiguous.
- Leading underscores mark private symbols: create no underscore-prefixed modules and import no private symbols across modules, including tests. Do not maintain `__all__`.
- Prefer namespace packages; add `__init__.py` only for genuine exports. Use `uv` and direnv.

## Development Workflow

- Pi is the fallback harness for basic tasks while Claude and Codex usage limits are exhausted. Do small, well-scoped work directly; when a task needs a design decision or a multi-step implementation, say so and stop instead of starting it.
- State the plan and get the user's approval before changing files, unless the request already states the exact change.
- When the guard denies a command or the user declines one, stop and report it; do not retry the same effect in another form.
- Run servers and long commands, and start helper agents, through Herdr as the `herdr` skill describes. Start helpers only when the user asks.
- Usage is billed per token from API credits: read targeted ranges instead of whole large files, and keep command output short.
