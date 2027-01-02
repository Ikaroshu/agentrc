---
name: research
description: Investigates a question that takes tests, data analysis, or experiments to answer, and keeps the evidence on one HTML page the user can follow. Use when the user wants to study, test, or evaluate an idea, or to continue or close a study, whether or not they name this skill; not for lookups, debugging, or questions that reading code or documentation settles.
---

# Research

A study answers one main question by answering smaller questions in turn. The user should always be able to tell which question is being worked on, how it is being tested, and what has been learned, without asking.

Read the research requirements the repository instructions point to, if any, before starting or resuming. Where they conflict with this skill, they win. If they set no workspace location, ask the user for one; it must stay out of version control and survive worktree removal.

## Agree once

Settle in one short proposal:

- the main question, in the user's terms, and what prior work already established;
- the first smaller questions, and for each how it will be tested, what it is compared with, and what result would count as yes;
- scope and constraints, expected time, and any paid runs with their estimated cost.

Ask about what is materially unclear, and do not invent thresholds. The user's go covers the whole study within that scope and cost.

## Keep going

After each answer, choose the next most informative question yourself and continue while it serves the main question. Stop for the user only when:

- the main question is answered, or further tests would not change the answer;
- the direction depends on the user's judgment, such as what to optimize or how much risk to accept;
- the work needs spending or scope beyond the agreement;
- a result changes the main question, or reveals a problem the user would want to know about first, such as a data defect.

Bring the answer and the proposed next step in the same message. When the user redirects the study, record the decision and its reason and carry on.

## Tell the user where you are

Lead updates with the most useful finding or progress. Explain what is being tested and why when the context changes. When waiting, say what the result will tell the user.

- Define a term, rule, or variant in plain words where it first appears, and use that one name for it everywhere.
- When a result favors an option you do not recommend, say so and why beside the recommendation.
- Keep to the numbers the conclusion needs, with the size of difference chance alone produces.

## Study files

- **`study.html`** is the user's main page. It stands on its own and becomes the final report.
- **`log.md`** is the agents' record, from which any session resumes: scope, constraints, spend approved and used, the branch, decisions with their reasons, how many tests were tried, open ideas, and what the study is waiting on.
- **`NN_<name>/`** holds one question's code, results, and `notes.html`. Write the method, exact commands, results, and changes of plan as a self-contained HTML page with a link back to `../study.html`. Preserve past notes and add a dated correction when later evidence disproves one.

### The page

Start it from the [template](study-template.html). Start [serve.py](serve.py) on the study directory as a background command of this session (outside the sandbox so browsers can connect; do not detach it with `&`, `nohup`, `setsid`, or `hc run`) to get its URL, open that URL in the local browser once, and share it with the user so Mac, iPad, and iPhone use the same address; restart it when resuming a study in a new session, because the server stops when the session ends. Edit `study.html` in place: it reloads when the user returns to its tab. Update it when a question starts, when it is answered, and when a decision is needed.

- Lead with the answer in one sentence, then a short paragraph on why, what it means for the decision, and any caveat that could change it. Follow with the one to three charts that carry the answer, such as the main comparison, how it held up over time, and its cost or risk, each with a sentence or two on what it shows.
- Give each question a verdict and a one-line answer. Nest follow-ups under the question that prompted them. Highlight and open the current question.
- List what deserves its own GitHub issue under "Worth an issue", always visible above the questions: unresolved bugs, data errors, tool gaps, worthwhile improvements, and code worth bringing to `main`, including problems outside the study's scope. Add each when you find it and mention it in your next update. Give its type, whether it is confirmed or suspected, and its consequence in one or two sentences, with links to the evidence and to its issue once one exists. Keep each entry's number so the user can refer to it. Leave passed checks and bugs already fixed in the study's own code to the notes, and omit the section when it would be empty.
- By default, show comparisons, trends, and distributions in a labeled chart directly under the answer they support, including inside a question. Use inline SVG or CSS to keep the page self-contained. Explain why the pattern matters without repeating the values. Reserve tables for exact lookups.
- When a question opens, show the test, comparison, result, and limits. Aim for 120 words or fewer, with enough detail to challenge the method. Put supporting detail in the question's `notes.html`, linked as “Method and results”. Use HTML for all linked notes so they open directly in Safari.
- With the questions closed, aim for 450 words or fewer outside "Worth an issue", including in the final report. Fold small questions together instead of letting the list grow past about ten.
- Keep the page easy to scan even below those targets. Give each chart one clear takeaway. If text or labels crowd the page, move secondary detail into the linked notes and preserve readable type and spacing.
- Rewrite instead of appending. Leave out approvals, test counts, file paths, and internal codes such as "C7".

## Evidence

- State each conclusion at the level it was measured, using the repository's claim levels when it defines them. "Adding the input did not improve system X" does not show that the input carries no information.
- Before reading the first results from new method code, have a fresh `reviewer` subagent try to break the method: data used before it was available, accounting errors, wrong timing. Once per method is enough.
- Before a one-time read of held-back data, reproduce earlier results with the read code, then write down how the read will be interpreted.
- Distinguish robust evidence from exploratory or single-run evidence. Negative results are findings; record what they rule out.
- Recheck a number that decides a conclusion only when it is surprising or contradicts earlier evidence.

## Code and delegation

A study that changes tracked code works on a branch `<harness>/research-<name>` in a worktree under `<project-root>/.worktrees/`. Any change the study needs is allowed there without a build plan, test gate, or code review. Bringing code to `main` is separate work under the development workflow.

Do the exploring, choosing, and interpreting yourself. Give the `implementer` subagent work whose inputs and required output are already known, such as building a described harness or running a sweep. Write its task to a file in the question's folder: the goal, inputs, expected outputs and where they go, the checks that show it is right, the files it owns, and its limits, including this section's exception and any paid budget. Judge the result against that definition instead of redoing the work.

## Finish

When the main question is answered, make the page final: the answer and recommendation on top, then "Worth an issue", then the questions, then collapsed sections for limitations and what the repository requires. Code worth bringing to `main` states the validation it still needs. Report the answer and the unfiled "Worth an issue" entries by number, and end with one closing request that lists which of them you recommend filing through the `issue` skill and what would be committed, posted, kept, and deleted.

Approval covers those steps. First check that no job, subagent, or other work still needs what will be deleted. Keep the page, log, notes, scripts, compact results, and inputs that are unique or expensive to rebuild. Record the outcome in `log.md` and mark the page closed. Deleting remote branches or cloud data needs its own explicit approval.
