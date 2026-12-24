---
name: solo
description: Carries work to a finished result without pausing for the user, recording the decisions made along the way. Use when the user asks for an unattended run or says they will be away or do not want to be asked, including partway through other work; never infer it from the size of a task.
---

# Solo

Solo changes one thing: you do not stop for the user until the final report. Whatever else fits the work still applies, including the `issue`, `research`, and `build` skills and the repository's requirements. Where one of them would wait for the user, make the decision yourself and record it with its reason. Solo ends with the final report; follow-up work is attended again unless the user says otherwise.

It authorizes the request's in-scope work. Unless the user already approved the step, it does not authorize merging, pushing, commenting on or changing an issue, paid runs, anything irreversible, or changes outside the repository and its worktrees. Prepare those steps for the final report instead.

## Work

- Before starting, write down what "done" means as the answer or result that would satisfy the request, in the user's terms and with the interest behind it. Change the plan when it would answer an easier or adjacent question. If the request contradicts itself or is impossible, stop and report why.
- When the request asks a question, answer it and recommend any change instead of making it.
- When the work turns on a design decision the user should own, finish what does not depend on it and report the options with a recommendation.
- There is no time or turn budget. Do not narrow the work or substitute a cheaper method because the run feels long. Fast approximations may screen ideas, but establish the conclusions the report rests on with the project's real method.
- An open question or anomaly that bears on the request is work to do, not an item for the report. Leave one open only when it needs the user's decision or authority, or data that cannot be obtained.
- **When stuck,** meaning repeated attempts make little progress or new ideas are small variations of earlier ones, and before reporting that something cannot be done: list the core assumptions of the current approach. For each, generate one idea from its negation and one from pushing it to an extreme. Discard any idea a parameter tweak could reach. Generate the full set before judging any of it, then test the most promising one at a time.

## Check

Compare the result with what "done" means, and return to work on anything unmet that you can still resolve.

- **A change** is done when it is ready to merge: committed in a clean worktree, up to date with current `main` by merging `main` into the branch, reviewed when it changes a design or contract, and passing the repository's checks on that final commit.
- **An answer from a study** goes to a fresh `reviewer` subagent that gets the request and the study page's path, not your reasoning. Before opening the page, it lists the angles a competent investigator would cover. Then it tries to falsify the page's central claims by rerunning the cited evidence, and returns only errors and the missing angles that could change the main conclusion. Drop or qualify claims that do not survive, investigate each material gap, and send the revision to a new reviewer until one finds none.

## Report

Answer the request first, with the evidence. Then give:

- the decisions made without the user, each with its reason, so departures from their preferences are easy to spot;
- unmet criteria, stuck points and ideas tried, and what the reviewer could not confirm;
- for a change, the branch, worktree, commits, and checks with their results.

End with one request whose approval finishes the job, listing everything it does: the merge and push, follow-ups, the drafted issue comment and closure, and cleanup. Declining must leave nothing to undo outside the worktree and scratch files.
