---
name: solo
description: Carries a fix or an exploration from request to final report without pausing for the user's input, recording the decisions it makes on its own. Use only when the user invokes this skill or asks for an unattended run.
---

# Solo

Invoking this skill authorizes the request's in-scope work without plan approval or design questions. Decide under uncertainty yourself and record each such decision with its reason for the final report. It does not authorize pushing, merging, anything irreversible, paid runs, or changes outside the repository and its worktrees.

A solo run never loads the `build` or `research` skill, even when an issue or a repository file names one: they stop for the user's decisions. The repository's own research requirements still apply, such as where studies live and how they are evaluated, except for any step that waits for the user.

## Understand

Before working, write down what "done" means as the answer or result that would satisfy the request, not a list of things to produce. Restate the question in the user's terms, with the interest behind it, and change the plan when it would answer an easier or adjacent question. If the request contradicts itself or is impossible, stop and report why.

A fix changes the repository. An exploration answers a question and changes no tracked file; its scratch files go outside the repository.

## Work

- Do a fix in a worktree under `<project-root>/.worktrees/<name>` on a branch with your harness prefix, such as `claude/<name>` or `codex/<name>`, based on the current HEAD, and commit there. Set up what the repository's checks need. The main checkout's uncommitted changes are not in the worktree; say so in the report when they touch the same files.
- When the request turns on a design decision the user should own, finish the work that does not depend on it and report the options with a recommendation.
- A solo run has no time or turn budget. Do not narrow the work or substitute a cheaper method because the run feels long. Fast approximations may screen ideas, but establish the conclusions the report rests on with the project's real method.
- In an exploration that measures something:
  - State each conclusion at the level it was measured. "Adding the input did not improve system X" does not show that the input carries no information.
  - Before reading results from new method code, try to break the method: data used before it was available, accounting errors, wrong timing.
  - Read held-back data once, last, after writing down how the result will be interpreted.
- An open question, anomaly, or oddity that bears on the request is work to do, not an item for the report. Leave one open only when it needs the user's decision or authority, or data that cannot be obtained. Before reporting that something cannot be done or found, apply **When stuck** at least once.
- **When stuck.** You are stuck when repeated attempts make little or no progress, or new ideas are small variations of earlier ones. List the core assumptions of the current approach. For each, generate one idea from its negation and one from pushing it to an extreme or a pathological edge case. Discard any idea a parameter tweak could reach. Generate the full set before judging any of it, then test the most promising one at a time. Record the stuck point and the ideas tried for the report.

## Check

Compare the result against the "done" criteria and return to work on any unmet criterion until it is met or only the user can resolve it.

- A fix also runs the checks the repository already uses, in the worktree. When it changes a design or contract, a fresh `reviewer` subagent that gets the request and the diff, not your reasoning, reviews it; resolve what it finds.
- A fix is done when it is ready to merge: committed in a clean worktree, up to date with current `main` by merging `main` into the branch, with the checks passing on that final commit and the repository's other pre-merge requirements met. List any follow-up that must wait for the merge.
- An exploration also goes to a fresh subagent that gets the request and the report's path, not your reasoning. Before opening the report, it reads the request and the project and lists the angles a competent investigator would cover. Then it reads the report, tries to falsify its central claims by rerunning the cited evidence, and returns only material coverage gaps: angles the request names, or angles whose result could change the report's main conclusion or recommendation, not refinements that could not change them. Drop or qualify claims that do not survive, investigate each material gap, and send the revised report to a new reviewer until one finds no material gap.

## Issues

When the request is a GitHub issue, the issue says which kind of run this is: one that asks for changed behavior is a fix, and one that asks a question is an exploration, even when the answer recommends a change. Use the `issue` skill to assess it, but do not comment on, close, or otherwise change the issue. This replaces the standing rule that work on an issue ends when it is closed.

Prepare everything so that the user's one-word reply finishes the job, and say in the report exactly what each reply will do:

- **merge:** merge and push the fix, run its follow-ups, post the closing comment drafted in the report, and confirm the issue is closed.
- **close:** when the issue needs no code change, post the drafted findings and close it.
- Declining leaves nothing to undo outside the worktree.

## Report

- Answer the request with the evidence that it is satisfied. For a fix, give the branch, worktree path, commits, and the checks run with their results.
- Write an exploration with results to compare as one self-contained HTML page: the answer and recommendation on the first screen, the result that decides them as a chart or small table, and supporting detail in collapsed sections below. Name things by what they are, not by internal codes. Update that same page for follow-up questions instead of starting another, and have it reload when the user returns to its tab.
- List the decisions made without the user's input, each with its reason, so deviations from their preferences are easy to spot.
- Include unmet criteria, stuck points and ideas tried, and what the verifier could not confirm.
- End with a one- or two-sentence summary.
