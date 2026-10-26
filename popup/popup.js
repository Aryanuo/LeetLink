
const API_BASE = "https://leetcode-sync-api.leetlink.workers.dev";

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

const githubStatus = document.getElementById("githubStatus");
const githubUser = document.getElementById("githubUser");
const connectButton = document.getElementById("connectButton");
const repoPanel = document.getElementById("repoPanel");
const repoSelect = document.getElementById("repoSelect");
const refreshReposButton = document.getElementById("refreshReposButton");

let pending = null;
let githubConfig = null;
let selectedRepo = "";
let repositories = [];
let isPushing = false;

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {})
    },
    cache: "no-store"
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Worker returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }

  return data;
}

function setGithubMessage(text) {
  githubStatus.textContent = text;
}

function validateFilePath(path) {
  if (!path || path.startsWith("/") || path.includes("\\")) return false;
  if (!path.endsWith(".cpp")) return false;

  const segments = path.split("/");
  return segments.every(segment =>
    segment &&
    segment !== "." &&
    segment !== ".." &&
    !segment.startsWith(".git")
  );
}

function updatePushButton() {
  const canPush =
    Boolean(pending) &&
    Boolean(githubConfig?.connected) &&
    Boolean(githubConfig?.sessionId) &&
    Boolean(selectedRepo) &&
    Boolean(codeInput.value.trim()) &&
    validateFilePath(filePathInput.value.trim()) &&
    !isPushing;

  pushButton.disabled = !canPush;
}

async function loadPreview() {
  try {
    const result = await chrome.storage.local.get(["pendingSubmission"]);

    pending = result.pendingSubmission || null;

    emptyState.classList.toggle("hidden", Boolean(pending));
    reviewPanel.classList.toggle("hidden", !pending);

    if (!pending) {
      const statusText = emptyState.querySelector("p");
      statusText.textContent =
        "Submit a solution on LeetCode and wait for the Accepted result.";
      updatePushButton();
      return;
    }

    problemTitle.textContent = pending.title || "Untitled problem";
    problemSlug.textContent = pending.slug || "";

    problemLink.href = pending.url || "#";

    codeInput.value = pending.code || "";
    filePathInput.value =
      pending.filePath || `Easy/${pending.slug || "solution"}.cpp`;

    message.textContent =
      "Submission detected. Review the code before saving or pushing.";

    updatePushButton();
  } catch (error) {
    console.error("[LeetLink] Loading preview failed:", error);
    message.textContent = `Could not load preview: ${error.message}`;
  }
}

function renderGithubConnection() {
  const connected = Boolean(
    githubConfig?.connected && githubConfig?.sessionId
  );

  repoPanel.classList.toggle("hidden", !connected);
  githubUser.classList.toggle("hidden", !connected);

  if (connected) {
    const login = githubConfig.user?.login || "GitHub user";
    githubUser.textContent = `Connected as ${login}`;
    setGithubMessage("GitHub is connected.");
    connectButton.textContent = "Reconnect GitHub";
  } else {
    githubUser.textContent = "";
    connectButton.textContent = "Connect GitHub";
  }

  updatePushButton();
}

async function loadRepositories() {
  if (!githubConfig?.connected || !githubConfig.sessionId) return;

  refreshReposButton.disabled = true;

  try {
    setGithubMessage("Loading repositories...");

    const data = await apiRequest(
      `/github/repos?sessionId=${encodeURIComponent(githubConfig.sessionId)}`
    );

    repositories = Array.isArray(data.repos) ? data.repos : [];

    const previousSelection = selectedRepo;

    repoSelect.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a repository";
    repoSelect.appendChild(placeholder);

    for (const repo of repositories) {
      const option = document.createElement("option");
      option.value = repo.full_name;
      option.textContent =
        `${repo.full_name}${repo.private ? " (private)" : ""}`;
      repoSelect.appendChild(option);
    }

    const stillExists = repositories.some(
      repo => repo.full_name === previousSelection
    );

    selectedRepo = stillExists ? previousSelection : "";

    repoSelect.value = selectedRepo;

    await chrome.storage.local.set({ selectedRepo });

    setGithubMessage(
      repositories.length
        ? `${repositories.length} repositories loaded.`
        : "No accessible repositories were found."
    );
  } catch (error) {
    console.error("[LeetLink] Repository loading failed:", error);
    setGithubMessage(`Could not load repositories: ${error.message}`);
  } finally {
    refreshReposButton.disabled = false;
    updatePushButton();
  }
}

async function checkGithubConnection() {
  const stored = await chrome.storage.local.get([
    "githubConfig",
    "selectedRepo"
  ]);

  githubConfig = stored.githubConfig || null;
  selectedRepo = stored.selectedRepo || "";

  if (!githubConfig?.sessionId) {
    githubConfig = null;
    renderGithubConnection();
    setGithubMessage("GitHub is not connected.");
    return;
  }

  try {
    setGithubMessage("Checking GitHub connection...");

    const status = await apiRequest(
      `/oauth/status?sessionId=${encodeURIComponent(githubConfig.sessionId)}`
    );

    githubConfig = {
      ...githubConfig,
      connected: Boolean(status.connected),
      user: status.user || null
    };

    await chrome.storage.local.set({ githubConfig });

    renderGithubConnection();

    if (githubConfig.connected) {
      await loadRepositories();
    } else {
      setGithubMessage(
        "Authorization is not complete. Finish the GitHub tab, then reopen this popup."
      );
    }
  } catch (error) {
    console.error("[LeetLink] Connection check failed:", error);
    renderGithubConnection();
    setGithubMessage(`Could not check GitHub: ${error.message}`);
  }
}

async function startGithubLogin() {
  connectButton.disabled = true;

  try {
    setGithubMessage("Starting GitHub authorization...");

    const result = await apiRequest("/oauth/start");

    if (!result.authUrl || !result.sessionId) {
      throw new Error("Worker did not return the sign-in URL and session.");
    }

    // Keep the session ID in extension storage, not in a URL.
    githubConfig = {
      sessionId: result.sessionId,
      connected: false,
      user: null
    };

    await chrome.storage.local.set({ githubConfig });

    // The popup closes when Chrome opens the new tab. After authorizing,
    // reopen the extension popup to check the connection.
    await chrome.tabs.create({ url: result.authUrl });

    setGithubMessage(
      "Complete authorization in the new tab, then reopen LeetLink."
    );
  } catch (error) {
    console.error("[LeetLink] GitHub sign-in failed:", error);
    setGithubMessage(`Could not start GitHub sign-in: ${error.message}`);
  } finally {
    connectButton.disabled = false;
  }
}

async function savePreview() {
  if (!pending) return;

  const code = codeInput.value;
  const filePath = filePathInput.value.trim();

  if (!code.trim()) {
    message.textContent = "The code cannot be empty.";
    return;
  }

  if (!validateFilePath(filePath)) {
    message.textContent =
      "Use a relative C++ file path, such as Easy/two-sum.cpp.";
    return;
  }

  try {
    pending = { ...pending, code, filePath };

    await chrome.storage.local.set({
      pendingSubmission: pending,
      lastSyncStatus: "awaiting_review"
    });

    message.textContent = "Preview saved locally. Nothing was uploaded.";
    updatePushButton();
  } catch (error) {
    message.textContent = `Save failed: ${error.message}`;
  }
}

async function pushToGithub() {
  if (!pending || !githubConfig?.sessionId || !selectedRepo) {
    message.textContent =
      "Connect GitHub and select a repository before pushing.";
    return;
  }

  const code = codeInput.value;
  const filePath = filePathInput.value.trim();

  if (!code.trim() || !validateFilePath(filePath)) {
    message.textContent = "Check your code and file path before pushing.";
    return;
  }

  const confirmed = window.confirm(
    `Push this solution to ${selectedRepo}/${filePath}?\n\n` +
    "This creates a GitHub commit or updates that file."
  );

  if (!confirmed) return;

  isPushing = true;
  pushButton.textContent = "Pushing...";
  updatePushButton();

  try {
    // Save the exact code and destination that were reviewed.
    pending = { ...pending, code, filePath };

    await chrome.storage.local.set({
      pendingSubmission: pending,
      selectedRepo
    });

    message.textContent = "Sending the reviewed solution to GitHub...";

    const result = await apiRequest("/github/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        sessionId: githubConfig.sessionId,
        repo: selectedRepo,
        filePath,
        code,
        message: `Add LeetCode solution: ${pending.slug || filePath}`
      })
    });

    message.textContent = "Push successful. Your solution is on GitHub.";

    const resultUrl = result.commit || result.url;
    if (resultUrl) {
      await chrome.tabs.create({ url: resultUrl });
    }

    await chrome.storage.local.set({
      lastSyncStatus: "pushed",
      lastPushAt: new Date().toISOString(),
      lastPushedRepo: selectedRepo,
      lastPushedFilePath: filePath
    });
  } catch (error) {
    console.error("[LeetLink] Push failed:", error);
    message.textContent = `Push failed: ${error.message}`;
  } finally {
    isPushing = false;
    pushButton.textContent = "Confirm and Push";
    updatePushButton();
  }
}

connectButton.addEventListener("click", startGithubLogin);
refreshReposButton.addEventListener("click", loadRepositories);
saveButton.addEventListener("click", savePreview);
pushButton.addEventListener("click", pushToGithub);

repoSelect.addEventListener("change", async () => {
  selectedRepo = repoSelect.value;
  await chrome.storage.local.set({ selectedRepo });
  updatePushButton();
});

codeInput.addEventListener("input", updatePushButton);
filePathInput.addEventListener("input", updatePushButton);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.pendingSubmission) {
    loadPreview();
  }
});

async function init() {
  await loadPreview();
  await checkGithubConnection();
}

document.addEventListener("DOMContentLoaded", init, { once: true });
