# Security Notes

## Credential handling

- Product and capture models store authentication references, not raw credentials.
- Real credentials belong in environment configuration or a future secret manager integration.
- `.env.example` contains placeholders only.

## Logging redaction

- Authorization headers
- cookies
- tokens
- passwords
- session identifiers
- configured sensitive query parameters

These values are redacted before structured log output.

## Privacy considerations

- Production capture may contain private business data.
- Raw page text can be marked sensitive and redacted in logs.
- Persisted capture artifacts should be reviewed carefully before enabling real production capture.

## Why authentication data must not be persisted

Persisting raw authentication material in domain entities would leak secrets across logs, snapshots, and storage layers. Wyndrom UI keeps authentication as a safe reference so capture adapters can resolve secrets at runtime without embedding them in the workflow record.
