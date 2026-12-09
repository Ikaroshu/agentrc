---
name: solo
description: Carries a fix or an exploration from request to final report without pausing for the user's input, recording the decisions it makes on its own. Use only when the user invokes /solo or asks for an unattended run.
---

# Solo

Invoking this skill authorizes the request's in-scope work without plan approval or design questions. Decide under uncertainty yourself and record each such decision with its reason for the final report. It does not authorize pushing, merging, anything irreversible, paid runs, or changes outside the repository and its worktrees.

## Understand

Before working, write down what "done" means as the answer or result that would satisfy the request, not a list of things to produce. Restate the question in the user's terms, with the interest behind it, and change the plan when it would answer an easier or adjacent question. If the request contradicts itself or is impossible, stop and report why.

A fix changes the repository. An exploration answers a question and changes no tracked file; its scratch files go outside the repository.

## Work

- Do a fix in a worktree under `<project-root>/.worktrees/<name>` on branch `claude/<name>`, based on the current HEAD, and commit there. Set up what the repository's checks need. The main checkout's uncommitted changes are not in the worktree; say so in the report when they touch the same files.
- When the request turns on a design decision the user should own, finish the work that does not depend on it and report the options with a recommendation.
- A solo run has no time or turn budget. Do not narrow the work or substitute a cheaper method because the run feels long. Fast approximations may screen ideas, but establish the conclusions the report rests on with the project's real method.
- An open question, anomaly, or oddity that bears on the request is work to do, not an item for the report. Leave one open only when it needs the user's decision or authority, or data that cannot be obtained. Before reporting that something cannot be done or found, apply **When stuck** at least once.
- **When stuck.** You are stuck when repeated attempts make little or no progress, or new ideas are small variations of earlier ones. List the core assumptions of the current approach. For each, generate one idea from its negation and one from pushing it to an extreme or a pathological edge case. Discard any idea a parameter tweak could reach. Generate the full set before judging any of it, then test the most promising one at a time. Record the stuck point and the ideas tried for the report.

## Check

Compare the result against the "done" criteria and return to work on any unmet criterion until it is met or only the user can resolve it.

- A fix also runs the checks the repository already uses, in the worktree.
- An exploration also goes to a fresh `general-purpose` subagent that gets only the request and the report, not your reasoning, and tries to falsify the report's central claims by rerunning the cited evidence. Drop or qualify claims that do not survive.
- An exploration also goes to a second fresh `general-purpose` subagent, run in parallel, which reviews coverage. It first reads the request and the project, without the report, and lists the angles a competent investigator would cover. Then it reads the report and returns only material gaps: angles the request names, or angles whose result could change the report's main conclusion or recommendation. It omits refinements that could not change them. Investigate each material gap, then run a new coverage review, until a review finds none.

## Report

- Answer the request with the evidence that it is satisfied. For a fix, give the branch, worktree path, commits, and the checks run with their results.
- List the decisions made without the user's input, each with its reason, so deviations from their preferences are easy to spot.
- Include unmet criteria, stuck points and ideas tried, and what the verifier could not confirm.
- End with a one- or two-sentence summary.
