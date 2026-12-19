# AGENTS.md

Guide for any AI agent working in this repository. It does not repeat requirements: it says where each source of truth lives and how work is done.

## Sources of truth

| What | Where |
| --- | --- |
| Mission and non-negotiable principles | `spec/constitution/mission.md` |
| Scope, phases and planned features | `spec/constitution/roadmap.md` |
| Stack, conventions, commands, testing, accessibility, performance, privacy and limits | `spec/constitution/tech-stack.md` |
| What a feature does | `spec/features/NNN-name/NNN-spec.md` |
| How it is built and verified | `spec/features/NNN-name/NNN-plan.md` |
| What is implemented now | `spec/features/NNN-name/NNN-tasks.md` |
| Visual identity, approved screens and layout | `spec/constitution/art-direction/` |
| Meaning, triggers and reduced motion of Sofi's animations | `spec/constitution/art-direction/sofi/animation-catalog.md` |
| Decision provider (Jev): capabilities, limits, costs, privacy, with evidence | `spec/constitution/jev.md` |
| Why past architecture decisions were taken (history, not a source of truth) | `spec/decisions/analysis-architecture-rationale.md` |

Each decision lives in one place. Prefer references over copies. If it is unclear where something belongs, ask.

## Before working on a feature

1. Read its spec, its plan if it exists and its tasks, to find the current task.
2. Read only the parts of the constitution that task needs. Do not load other features unless a dependency requires it.
3. If the task touches analysis, providers, evaluations or their costs, read the relevant sections of `jev.md` and check their verification dates. Never state provider capabilities, prices or limits from memory.
4. For a decision studied before, read only the relevant sections of the rationale (its §0 explains the layout). If it contradicts the specs, plans or constitution, report it before implementing.

## Spec Driven Development

- Order: spec → plan → tasks → implementation → verification. Each phase needs the author's explicit approval, recorded in its file.
- Do not implement behaviour that is not specified. If a requirement changes: spec, plan and tasks first, then code. The code never becomes the source of truth silently.
- One task at a time. Before marking it done, verify its acceptance criteria with the checks in `tech-stack.md` (§42.7, §70).
- Something useful but outside the active feature goes in as a possible future task, not into the code.

## Interface

- Before creating interface code, look for a component in the Design System and reuse or extend it. A new component needs the active spec, a Design Lab entry and tests.
- Placement, composition, copy and visual behaviour are already decided in `art-direction/`. The Design Lab prevails over exported screens in visual matters, never over functional requirements, accessibility or privacy. Design Lab previews are not requirements.
- If the art direction does not cover a case, or contradicts itself, stop and ask.
- Sofi's images and spritesheets are integrated only through `tech-stack.md` §46.1. Do not reprocess finished spritesheets.

## Limits

- No dependencies, commits, pushes or file deletions without confirmation.
- No real Jev request without the author's explicit authorization for that run, with its cost and volume caps (G2, `006-plan.md` §4). Automated tests never call Jev.
- No secrets in client code or browser storage, and no logging of partner messages, context, profile free text or credentials (`tech-stack.md` §61–§63).
