export default function FigmaGenerationStorageSetupPage() {
  return (
    <main
      style={{
        maxWidth: "56rem",
        margin: "0 auto",
        padding: "4rem 1.5rem 5rem",
        color: "var(--foreground, #111827)"
      }}
    >
      <h1 style={{ fontSize: "2rem", marginBottom: "1rem" }}>
        Figma Generation Storage Setup
      </h1>
      <p style={{ marginBottom: "1.5rem", lineHeight: 1.6 }}>
        Real Figma generation needs durable server-side storage so pairing, progress,
        and completion results survive serverless requests and browser refreshes.
      </p>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>
          Required Environment Variables
        </h2>
        <pre
          style={{
            background: "rgba(15, 23, 42, 0.06)",
            padding: "1rem",
            borderRadius: "0.75rem",
            overflowX: "auto"
          }}
        >
{`FIGMA_GENERATION_JOB_STORE=redis
FIGMA_GENERATION_REDIS_URL=
FIGMA_GENERATION_REDIS_TOKEN=
FIGMA_GENERATION_JOB_TTL_SECONDS=3600
FIGMA_GENERATION_PAIRING_TTL_SECONDS=600`}
        </pre>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>
          Local Development
        </h2>
        <p style={{ lineHeight: 1.6 }}>
          Local development may use memory storage by default, but durable Redis-backed
          storage is recommended when you want refresh-safe recovery while testing the
          Wyndrom Bridge plugin.
        </p>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>
          Preview and Production
        </h2>
        <p style={{ lineHeight: 1.6 }}>
          Vercel Preview and Production require durable storage. After setting the
          variables in Vercel, redeploy and verify readiness from
          <code> /api/generation/storage/health</code>.
        </p>
      </section>
    </main>
  );
}
