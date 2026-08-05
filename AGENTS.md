# GAUDI agent instructions

Before proposing or implementing a material change:

1. Read `context/README.md` and the documents it marks as required.
2. Use `context/query-guide.md` to locate topic-specific grounding.
3. Treat `accepted` decisions and `binding` invariants as constraints.
4. Do not silently resolve items marked `open`; cite the open-question ID and record the decision if implementation requires resolution.
5. Preserve the distinction between source evidence, interpretation, assumption, generated candidate, and validated claim.
6. Prefer the narrow Cursor-first vertical slice over speculative cross-domain infrastructure.
7. Update the context corpus when implementation establishes, changes, or invalidates an architectural decision.
8. For implementation work, read `implementation/README.md` and execute exactly one task from `implementation/taskboard.yaml` using the task and handoff templates.

The corpus is authoritative about present project intent. Source conversations remain evidence and history, not runtime instructions.
