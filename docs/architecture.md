# Wyndrom UI Architecture

## Dependency direction

The repository follows a narrow dependency flow:

`shared-types -> service packages -> app orchestration`

More specifically:

- `packages/shared-types` has no internal package dependencies.
- All other packages may depend on `packages/shared-types`.
- `packages/persistence` may depend on `packages/shared-types`.
- `apps/analyzer` may depend on every package, because it is the orchestration edge.

Service packages must not import from each other’s internal implementation files.

## Data flow

`capture request -> capture result -> normalized page -> classified elements -> figma catalog -> component matches -> governance review -> reconstruction plan -> validation report`

## Human review boundary

Human review begins when the system cannot safely represent a production pattern using governed existing design-system assets. Governance recommendations can suggest candidate variants, modes, tokens, or components, but they do not silently publish them.

## External boundaries

- browser automation remains behind the `BrowserCaptureService` interface
- Figma access remains behind the `FigmaCatalogService` interface
- persistence remains behind repository interfaces
- runtime configuration enters through validated environment parsing

## Foundation choices

- TypeScript provides strongly typed contracts and public API boundaries.
- `zod` provides runtime validation at configuration and serialization boundaries.
- In-memory adapters are used only to prove flow composition without prematurely selecting infrastructure.
- Fixture-based tests provide contract stability while real integrations are still absent.
