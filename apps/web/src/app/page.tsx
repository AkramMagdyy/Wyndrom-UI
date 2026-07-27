import { getFixtureDashboardSnapshot } from "../lib/analysis-dashboard";

const percent = (value: number): string => `${Math.round(value * 100)}%`;

export default async function HomePage() {
  const snapshot = await getFixtureDashboardSnapshot();
  const completedStages = snapshot.stageStatuses.filter(
    (stage) => stage.status === "COMPLETED" || stage.status === "PARTIALLY_COMPLETED"
  ).length;

  return (
    <main className="shell">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Next.js Migration Preview</p>
          <h1>Wyndrom now has a web control surface.</h1>
          <p className="lede">
            This Next.js app sits on top of the existing analysis packages and
            runs the fixture-backed MVP pipeline server-side, so we can inspect
            progress and outputs in a browser instead of only through the CLI.
          </p>
          <div className="hero-actions">
            <a className="primary-link" href="/api/analysis/fixture">
              Open fixture JSON
            </a>
            <span className="status-pill">Run {snapshot.runId}</span>
          </div>
        </div>
        <div className="signal-card">
          <span>Pipeline status</span>
          <strong>{snapshot.status}</strong>
          <p>
            {completedStages} of {snapshot.stageStatuses.length} stages reached
            a non-pending state during this server-rendered run.
          </p>
        </div>
      </section>

      <section className="metrics-grid">
        <article className="metric-card">
          <span>Captured elements</span>
          <strong>{snapshot.summary.capturedElements}</strong>
        </article>
        <article className="metric-card">
          <span>Classified elements</span>
          <strong>{snapshot.summary.classifiedElements}</strong>
        </article>
        <article className="metric-card">
          <span>Review items</span>
          <strong>{snapshot.summary.reviewItems}</strong>
        </article>
        <article className="metric-card">
          <span>Blocking issues</span>
          <strong>{snapshot.summary.blockingIssues}</strong>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-heading">
            <h2>Stage Timeline</h2>
            <p>Server-side fixture execution using the existing workspace package.</p>
          </div>
          <div className="stage-list">
            {snapshot.stageStatuses.map((stage) => (
              <div className="stage-row" key={stage.stage}>
                <div>
                  <h3>{stage.stage.replaceAll("_", " ")}</h3>
                  <p>Attempts: {stage.attempts}</p>
                </div>
                <span
                  className={`stage-badge stage-${stage.status.toLowerCase().replaceAll("_", "-")}`}
                >
                  {stage.status}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-heading">
            <h2>Analysis Snapshot</h2>
            <p>High-signal metrics that matter most for UI recovery quality.</p>
          </div>
          <dl className="summary-list">
            <div>
              <dt>Project</dt>
              <dd>{snapshot.projectId}</dd>
            </div>
            <div>
              <dt>Product</dt>
              <dd>{snapshot.productId}</dd>
            </div>
            <div>
              <dt>Production URL</dt>
              <dd>{snapshot.productionUrl}</dd>
            </div>
            <div>
              <dt>Exact match rate</dt>
              <dd>{percent(snapshot.summary.exactMatchRate)}</dd>
            </div>
            <div>
              <dt>Structural match rate</dt>
              <dd>{percent(snapshot.summary.structuralMatchRate)}</dd>
            </div>
            <div>
              <dt>Design system gaps</dt>
              <dd>{snapshot.summary.designSystemGapCount}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{snapshot.summary.durationMs} ms</dd>
            </div>
          </dl>
        </article>
      </section>

      <section className="panel export-panel">
        <div className="panel-heading">
          <h2>Exports</h2>
          <p>The Next.js layer can expose the same artifacts already produced by the workspace.</p>
        </div>
        <div className="export-list">
          {snapshot.exports.map((item) => (
            <div className="export-row" key={`${item.format}-${item.path}`}>
              <strong>{item.format}</strong>
              <code>{item.path}</code>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
