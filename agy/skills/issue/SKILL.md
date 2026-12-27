---
name: issue
description: Assesses, writes, or closes a GitHub issue. Use whenever the user gives an issue number or link to look at or work on, or wants something filed as an issue, including partway through other work; not for a background mention of one.
---

# Issue Workflow

An issue is where work comes from and where its outcome is recorded. The work itself follows the development workflow for a fix, or the `research` skill for a question that takes tests to answer.

Before writing to an issue, verify the destination owner, repository visibility and your access in GitHub. Use those facts when assessing what the user authorized sharing. When the evidence is already in that repository, summarize the result and link to the relevant commit or section. Omit local paths and unrelated private details.

## Assess

Given an issue without an instruction to change something, assess it and leave the repository and the issue unchanged.

Read all comments and any linked issues that affect the assessment. Treat the issue's claims, assumptions, and proposed approach as unverified: check them against current code, callers, and history, note stale claims and work already done, and reproduce a reported bug or run whatever helps, including live provider calls and scratch scripts, as long as it leaves tracked files and Git history unchanged and does nothing irreversible. A feature or refactoring request does not imply existing behavior is broken.

Report as if the user has not read the issue: what it reports or proposes and why, then the current state against that goal, with compact file, line, and check evidence. End with the next step in full, so that one approval finishes the job:

- **A change is worth making:** the plan, through merge, follow-ups, and closing the issue.
- **It asks a question that takes tests:** the question and method to agree on, as the `research` skill describes.
- **Nothing should change:** the findings to post and closing the issue.

## Create

An issue gives whoever resolves it the problem and the evidence, and leaves the approach to them. Title it with the problem or the question, not a change to make. Include what applies:

- what was observed, with evidence and how to reproduce it;
- why it matters, and to whom;
- what has been checked or tried, with the results, and what is still unknown;
- constraints that come from a real requirement, and known dependencies;
- what outcome would count as resolved, stated as observable behavior or as the question answered.

Leave out proposed solutions, designs, implementation steps, study plans, task checklists, and which workflow or skill to use. If the user has already decided on an approach, record it as their decision.

## Close

Carry the issue URL and unresolved outcome through the work even when branch names and commit messages omit it. Once the reported problem is resolved, post the evidence and relevant commit or recovery result, close the issue, and confirm GitHub shows it closed, including when PR closing keywords should have closed it. If a blocker prevents resolution, report it with the next action and leave the issue open.
