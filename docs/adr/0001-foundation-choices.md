# ADR 0001: Foundation Choices

Date: 2026-07-27

## Status

Accepted

## Context

Wyndrom UI is starting from a greenfield repository and needs a stable foundation before any real browser capture, Figma integration, or AI-assisted analysis is introduced.

## Decision

- Use a TypeScript workspace as the shared implementation language.
- Use `zod` for runtime validation.
- Keep domain contracts in a dedicated shared package.
- Use in-memory adapters for persistence and fixture-driven service adapters until real infrastructure is selected.
- Model future recovery work as an explicit workflow with validated transitions.

## Consequences

- Future branches can extend clear boundaries without restructuring the repository.
- Runtime validation happens at configuration and serialized payload boundaries.
- Real integrations still need to be implemented in later branches, but their public contracts are already stable enough for incremental delivery.
