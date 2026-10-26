
const emptyState = document.getElementById("emptyState");
const reviewPanel = document.getElementById("reviewPanel");

const problemTitle = document.getElementById("problemTitle");
const problemSlug = document.getElementById("problemSlug");
const problemLink = document.getElementById("problemLink");

const codeInput = document.getElementById("code");
const filePathInput = document.getElementById("filePath");

const message = document.getElementById("message");
const saveButton = document.getElementById("saveButton");
const pushButton = document.getElementById("pushButton");

let pending = null;

function updatePushButton(githubConfig) {
  // GitHub pushing is not implemented yet.
  pushButton.disabled = true;
  pushButton.title = githubConfig?.connected
    ? "GitHub push will be enabled after integration is implemented."
    : "Connect GitHub before pushing.";
}

async function loadPreview() {
  try {
    const result = await chrome.storage.local.get([
      "pendingSubmission",
      "githubConfig",
      "contentScriptStatus",
      "contentScriptUrl",
      "contentScriptCheckedAt"
    ]);

    pending = result.pendingSubmission || null;

    emptyState.classList.toggle("hidden", Boolean(pending));
    reviewPanel.classList.toggle("hidden", !pending);

    if (!pending) {
      const statusText = emptyState.querySelector("p");

      if (result.contentScriptStatus === "running") {
        statusText.textContent =
          "Detector is running, but no accepted submission is saved. Submit a solution and wait for Accepted.";
      } else {
        statusText.textContent =
          "No detector heartbeat recorded. Reload the extension, refresh the LeetCode page, and try again.";
      }

      return;
    }

    problemTitle.textContent = pending.title || "Untitled problem";
    problemSlug.textContent = pending.slug || "";
    problemLink.href = pending.url || "#";
    codeInput.value = pending.code || "";
    filePathInput.value =
      pending.filePath || `Easy/${pending.slug || "solution"}.cpp`;

    message.textContent =
      "Submission detected. Review the code before saving.";

    updatePushButton(result.githubConfig);
  } catch (error) {
    console.error("[LeetCode Sync] Popup loading failed:", error);
    emptyState.classList.remove("hidden");
    reviewPanel.classList.add("hidden");
    emptyState.querySelector("h2").textContent = "Unable to load submission";
    emptyState.querySelector("p").textContent =
      error.message || "Could not read extension storage.";
  }
}

saveButton.addEventListener("click", async () => {
  if (!pending) return;

  const code = codeInput.value;
  const filePath = filePathInput.value.trim();

  if (!code.trim()) {
    message.textContent = "The code cannot be empty.";
    return;
  }

  if (!filePath || !filePath.endsWith(".cpp")) {
    message.textContent = "Enter a valid C++ file path ending in .cpp.";
    return;
  }

  try {
    pending = { ...pending, code, filePath };

    await chrome.storage.local.set({
      pendingSubmission: pending,
      lastSyncStatus: "awaiting_review"
    });

    message.textContent = "Preview saved locally. Nothing was uploaded.";
  } catch (error) {
    message.textContent = `Save failed: ${error.message}`;
  }
});

// Refresh the popup if a new submission is saved while it is open.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.pendingSubmission) {
    loadPreview();
  }
});

document.addEventListener("DOMContentLoaded", loadPreview);

// Also call it immediately because this script is loaded at the end of popup.html.
loadPreview();
