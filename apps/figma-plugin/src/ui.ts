export const createPluginUiHtml = (): string => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Wyndrom Bridge</title>
    <style>
      :root { color-scheme: dark; font-family: Inter, system-ui, sans-serif; }
      body { margin: 0; background: #0f1220; color: #eef2ff; }
      .app { padding: 16px; display: grid; gap: 14px; }
      .card { border: 1px solid rgba(255,255,255,.08); border-radius: 16px; padding: 14px; background: rgba(255,255,255,.04); }
      h1 { margin: 0 0 6px; font-size: 18px; }
      p { margin: 0; color: #cbd5e1; font-size: 13px; line-height: 1.5; }
      .field { display: grid; gap: 6px; }
      label { font-size: 12px; color: #cbd5e1; }
      input { width: 100%; box-sizing: border-box; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(15,18,32,.8); color: #fff; padding: 10px 12px; }
      .actions { display: flex; gap: 10px; }
      button { flex: 1; border: 0; border-radius: 12px; padding: 11px 12px; font-weight: 600; cursor: pointer; }
      button.primary { background: linear-gradient(135deg, #6d7cff, #4cc9f0); color: #0b1020; }
      button.secondary { background: rgba(255,255,255,.08); color: #eef2ff; }
      button:disabled { opacity: .5; cursor: default; }
      .meta { display: grid; gap: 4px; font-size: 12px; color: #a5b4fc; }
      .status { font-size: 13px; color: #e2e8f0; }
      .progress { font-size: 12px; color: #cbd5e1; }
      .mono { font-family: ui-monospace, SFMono-Regular, monospace; word-break: break-word; }
    </style>
  </head>
  <body>
    <div class="app">
      <section class="card">
        <h1>Wyndrom Bridge</h1>
        <p>Connect this destination Figma file to the pending Wyndrom generation job.</p>
      </section>

      <section class="card">
        <div class="field">
          <label for="baseUrl">Wyndrom URL</label>
          <input id="baseUrl" type="url" placeholder="http://localhost:3000" />
        </div>
        <div class="field">
          <label for="pairingCode">Pairing code</label>
          <input id="pairingCode" type="text" placeholder="ABCD1234" />
        </div>
      </section>

      <section class="card">
        <div class="meta">
          <div id="connectionStatus">Not connected</div>
          <div id="fileStatus">Validating destination file after claim.</div>
          <div id="jobSummary" class="mono">No pending generation job claimed yet.</div>
        </div>
      </section>

      <section class="card">
        <div id="liveStatus" class="status">Enter the pairing code from Wyndrom.</div>
        <div id="liveProgress" class="progress">Progress will appear here.</div>
      </section>

      <div class="actions">
        <button id="claimButton" class="secondary">Connect</button>
        <button id="startButton" class="primary" disabled>Generate design</button>
      </div>
    </div>
    <script>
      const baseUrlInput = document.getElementById("baseUrl");
      const pairingCodeInput = document.getElementById("pairingCode");
      const claimButton = document.getElementById("claimButton");
      const startButton = document.getElementById("startButton");
      const connectionStatus = document.getElementById("connectionStatus");
      const fileStatus = document.getElementById("fileStatus");
      const jobSummary = document.getElementById("jobSummary");
      const liveStatus = document.getElementById("liveStatus");
      const liveProgress = document.getElementById("liveProgress");

      const state = { job: null, payload: null };

      const setStatus = (message, progress) => {
        liveStatus.textContent = message;
        if (progress) liveProgress.textContent = progress;
      };

      window.onmessage = (event) => {
        const pluginMessage = event.data.pluginMessage;
        if (!pluginMessage) return;
        if (pluginMessage.type === "bootstrap") {
          baseUrlInput.value = pluginMessage.baseUrl || "";
          fileStatus.textContent = pluginMessage.fileName
            ? "Current file: " + pluginMessage.fileName
            : "Current destination file opened in Figma.";
        }
        if (pluginMessage.type === "claimed") {
          state.payload = pluginMessage.payload;
          connectionStatus.textContent = "Connected to Wyndrom";
          jobSummary.textContent =
            pluginMessage.payload.destination.proposedSectionName + " · " +
            pluginMessage.payload.confirmationSummary.linkedInstancesPlanned + " linked instances";
          setStatus("Generation ready.", "Confirm to start writing the editable design.");
          startButton.disabled = false;
        }
        if (pluginMessage.type === "progress") {
          setStatus(pluginMessage.message, pluginMessage.progress || "");
        }
        if (pluginMessage.type === "failed") {
          setStatus(pluginMessage.message, "Review Wyndrom for safe diagnostics.");
          startButton.disabled = true;
        }
        if (pluginMessage.type === "completed") {
          setStatus("Completed.", pluginMessage.message);
          startButton.disabled = true;
        }
      };

      claimButton.onclick = () => {
        parent.postMessage(
          {
            pluginMessage: {
              type: "claim-job",
              baseUrl: baseUrlInput.value,
              pairingCode: pairingCodeInput.value
            }
          },
          "*"
        );
        setStatus("Claiming generation job...", "Waiting for Wyndrom to validate the pairing code.");
      };

      startButton.onclick = () => {
        if (!state.payload) return;
        parent.postMessage(
          {
            pluginMessage: {
              type: "start-generation"
            }
          },
          "*"
        );
        startButton.disabled = true;
        setStatus("Generating design...", "Executing the Reconstruction Manifest in this file.");
      };
    </script>
  </body>
</html>`;
