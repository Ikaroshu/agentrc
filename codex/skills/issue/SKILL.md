---
name: issue
description: Writes a GitHub issue, or assesses one and, when asked to work on it, carries the fix through closure. Use for explicit invocation, triage, or a request to create or work on an issue, not a background mention of one.
---

# Issue Workflow

Invoking this skill without asking for a fix, or asking only for triage or investigation, is assessment only: end with an advisory recommendation, and do not start a build, change the repository, or administer the issue. A request to work on, fix, or resolve the issue, or approval after triage, means owning it through the development workflow, any recovery or reruns, verification, and closure.

In a solo run, the `solo` skill's limits on merging, commenting, and closing replace this skill's.

## Create

An issue gives whoever resolves it the problem and the evidence, and leaves the approach to them. Title it with the problem or the question, not a change to make. Include what applies:

- what was observed, with evidence and how to reproduce it;
- why it matters, and to whom;
- what has been checked or tried, with the results, and what is still unknown;
- constraints that come from a real requirement, and known dependencies;
- what outcome would count as resolved, stated as observable behavior or as the question answered.

Leave out proposed solutions, designs, implementation steps, study plans, task checklists, and which workflow or skill to use. If the user has already decided on an approach, record it as their decision.

## Assess

Read all comments and any linked issues that affect the assessment. Treat the issue's claims, assumptions, and proposed approach as unverified: check them against current code, callers, and history, note stale claims and work already done, and reproduce a reported bug or run whatever helps, including live provider calls and scratch scripts, as long as it leaves tracked files and Git history unchanged and does nothing irreversible. A feature or refactoring request does not imply existing behavior is broken.

## Report

Assume the user has not read the issue. First explain what it reports or proposes, the intended outcome, and why. Then assess the current state against that goal, with compact file, line, and check evidence, in terms that fit the issue: a bug still present, a capability already supported, a refactoring goal partly achieved.

## Close

Carry the issue URL and unresolved outcome through implementation and merge even when branch names and commit messages omit it, and include known follow-ups in any approval request. Once the reported problem is resolved, post the evidence and relevant commit or recovery result, close the issue, and confirm GitHub shows it closed, including when PR closing keywords should have closed it. If a blocker prevents resolution, report it with the next action and leave the issue open.
