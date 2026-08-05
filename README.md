# GAUDI

GAUDI is a semantic control plane for preserving intent and provenance as work moves from ambiguous requests to executable artifacts.

The project is currently grounded by the canonical context corpus in [`context/`](context/README.md). Read that corpus before making architectural or product decisions.

The first implementation target is a Cursor-oriented software workflow:

`feature request -> intent clarification -> codebase impact architecture -> implementation context -> acceptance-test derivation -> code change -> validation`

The repository begins with specifications because GAUDI's primary risk is building technically plausible machinery around an underspecified semantic model.
