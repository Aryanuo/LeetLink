const API_BASE = "https://leetcode-sync-api.leetlink.workers.dev";

const emptyState = document.getElementById("emptyState");
const reviewPanel = document.getElementById("reviewPanel");
const problemTitle = document.getElementById("problemTitle");
const problemSlug = document.getElementById("problemSlug");
const problemLink = document.getElementById("problemLink");
const languageBadge = document.getElementById("languageBadge");
const languageSource = document.getElementById("languageSource");
const languageSelect = document.getElementById("languageSelect");
const codeInput = document.getElementById("code");
const codeCharacterCount = document.getElementById("codeCharacterCount");
const filePathInput = document.getElementById("filePath");
const message = document.getElementById("message");
const saveButton = document.getElementById("saveButton");
const pushButton = document.getElementById("pushButton");
const githubStatus = document.getElementById("githubStatus");
const githubUser = document.getElementById("githubUser");
const connectionDot = document.getElementById("connectionDot");
const connectButton = document.getElementById("connectButton");
const disconnectButton = document.getElementById("disconnectButton");
const repoPanel = document.getElementById("repoPanel");
const repoSelect = document.getElementById("repoSelect");
const refreshReposButton = document.getElementById("refreshReposButton");
const fileStatus = document.getElementById("fileStatus");
const overwriteWarning = document.getElementById("overwriteWarning");
const overwriteWarningText = document.getElementById("overwriteWarningText");
const existingFileLink = document.getElementById("existingFileLink");
const overwriteCheckbox = document.getElementById("overwriteCheckbox");

const LANGUAGE = {
  cpp: { label: "C++", extension: "cpp" },
  python3: { label: "Python3", extension: "py" },
  java: { label: "Java", extension: "java" },
  javascript: { label: "JavaScript", extension: "js" },
  typescript: { label: "TypeScript", extension: "ts" },
  c: { label: "C", extension: "c" },
  csharp: { label: "C#", extension: "cs" },
  golang: { label: "Go", extension: "go" },
  rust: { label: "Rust", extension: "rs" },
  kotlin: { label: "Kotlin", extension: "kt" },
  swift: { label: "Swift", extension: "swift" },
  php: { label: "PHP", extension: "php" },
  ruby: { label: "Ruby", extension: "rb" },
  scala: { label: "Scala", extension: "scala" },
  dart: { label: "Dart", extension: "dart" },
  mysql: { label: "SQL / MySQL", extension: "sql" },
  other: { label: "Other", extension: null },
  unknown: { label: "Language unknown", extension: null }
};

let pending = null;
let githubConfig = null;
let selectedRepo = "";
let repositories = [];
let currentFileInfo = null;
let fileCheckTimer = null;
let isCheckingFile = false;
let isPushing = false;
let isLoadingPreview = false;
let previewLoadSequence = 0;
let fileCheckSequence = 0;

function setHidden(element, hidden) {
  element.hidden = hidden;
  element.classList.toggle("hidden", hidden);
}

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
    data = response.status === 204 ? {} : await response.json();
  } catch {
    throw new Error(`The API returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

function isConnected() {
  return Boolean(githubConfig?.connected && githubConfig?.sessionId);
}

function languageDetails(languageId) {
  return LANGUAGE[languageId] || LANGUAGE.unknown;
}

function updateCodeCount() {
  codeCharacterCount.textContent = `${codeInput.value.length.toLocaleString()} characters`;
}

function currentExtension() {
  return languageDetails(languageSelect.value).extension;
}

function validateFilePath(path) {
  if (!path || path.startsWith("/") || path.includes("\\") || path.length > 240) {
    return false;
  }
  if (path.split("/").some(segment =>
    !segment || segment === "." || segment === ".." || segment.startsWith(".git")
  )) {
    return false;
  }
  if (path.toLowerCase().startsWith(".github/workflows/")) return false;

  const fileName = path.split("/").pop();
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0 || dot === fileName.length - 1) return false;

  const extension = fileName.slice(dot + 1).toLowerCase();
  const expectedExtension = currentExtension();
  if (languageSelect.value === "unknown") return false;
  if (expectedExtension && extension !== expectedExtension) return false;
  return /^[a-z0-9]{1,12}$/.test(extension);
}

function getGeneratedDefaultPath(languageId, slug = pending?.slug) {
  const extension = languageDetails(languageId).extension;
  if (!slug || !extension) return "";
  const folder = ["Easy", "Medium", "Hard"].includes(pending?.difficulty)
    ? pending.difficulty
    : "Easy";
  return `${folder}/${slug}.${extension}`;
}

function pathLooksGenerated(path, slug) {
  if (!path || !slug) return false;
  const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^(Easy|Medium|Hard)/${escapedSlug}\\.[a-zA-Z0-9]{1,12}$`).test(path);
}

function renderSubmissionState() {
  // Set both the hidden property and class so older styles cannot show both states.
  const hasPending = Boolean(pending && pending.slug && pending.url && typeof pending.code === "string");
  setHidden(emptyState, hasPending);
  setHidden(reviewPanel, !hasPending);

  if (!hasPending) {
    clearFileStatus();
    updatePushButton();
    return;
  }

  problemTitle.textContent = pending.title || "Untitled problem";
  problemSlug.textContent = pending.slug || "";
  problemLink.href = pending.url || "#";
  codeInput.value = pending.code || "";
  updateCodeCount();

  const storedLanguage = LANGUAGE[pending.language] ? pending.language : "unknown";
  languageSelect.value = storedLanguage;
  languageBadge.textContent = languageDetails(storedLanguage).label;
  languageSource.textContent = pending.languageSource === "language-selector"
    ? "Read from editor language selector"
    : pending.languageSource === "code-heuristic"
      ? "Inferred from code, please verify"
      : storedLanguage === "unknown"
        ? "Select the correct language"
        : "Please verify before pushing";

  const currentPath = pending.filePath || "";
  if (!currentPath || pathLooksGenerated(currentPath, pending.slug)) {
    filePathInput.value = getGeneratedDefaultPath(storedLanguage);
    filePathInput.dataset.autoGenerated = filePathInput.value ? "true" : "false";
  } else {
    filePathInput.value = currentPath;
    filePathInput.dataset.autoGenerated = "false";
  }

  message.textContent = "Review the code, language, repository, and file path before pushing.";
  updatePushButton();
}

function updateGithubView() {
  const connected = isConnected();
  connectionDot.classList.toggle("connected", connected);
  githubUser.textContent = connected
    ? `Connected as ${githubConfig.user?.login || "GitHub user"}`
    : "";
  setHidden(githubUser, !connected);
  setHidden(repoPanel, !connected);
  setHidden(disconnectButton, !connected);
  connectButton.textContent = connected ? "Reconnect GitHub" : "Connect GitHub";
  if (!connected) repoSelect.value = "";
  updatePushButton();
}

function clearFileStatus() {
  currentFileInfo = null;
  isCheckingFile = false;
  setHidden(fileStatus, true);
  setHidden(overwriteWarning, true);
  overwriteCheckbox.checked = false;
}

function renderFileStatus() {
  setHidden(fileStatus, false);
  fileStatus.className = `file-status ${currentFileInfo?.exists ? "exists" : currentFileInfo?.error ? "error" : currentFileInfo ? "available" : "checking"}`;
  if (isCheckingFile) {
    fileStatus.textContent = "Checking the selected destination...";
    setHidden(overwriteWarning, true);
    return;
  }
  if (currentFileInfo?.error) {
    fileStatus.textContent = currentFileInfo.error;
    setHidden(overwriteWarning, true);
    return;
  }
  if (currentFileInfo?.exists) {
    fileStatus.textContent = `Existing file found on ${currentFileInfo.branch || "the default branch"}.`;
    overwriteWarningText.textContent = `Pushing will replace the contents of ${currentFileInfo.repo}/${currentFileInfo.filePath} on branch ${currentFileInfo.branch}. Review the current file before continuing.`;
    existingFileLink.href = currentFileInfo.url || "#";
    setHidden(overwriteWarning, false);
  } else if (currentFileInfo) {
    fileStatus.textContent = `No file exists at this path on ${currentFileInfo.branch || "the default branch"}. A new file will be created.`;
    setHidden(overwriteWarning, true);
  }
}

function updatePushButton() {
  const canPush = Boolean(
    pending &&
    isConnected() &&
    selectedRepo &&
    codeInput.value.trim() &&
    validateFilePath(filePathInput.value.trim()) &&
    !isCheckingFile &&
    currentFileInfo &&
    !currentFileInfo.error &&
    (!currentFileInfo.exists || overwriteCheckbox.checked) &&
    !isPushing
  );
  pushButton.disabled = !canPush;
  saveButton.disabled = !pending || !codeInput.value.trim();
}

async function loadPreview() {
  const sequence = ++previewLoadSequence;
  isLoadingPreview = true;
  try {
    const result = await chrome.storage.local.get(["pendingSubmission"]);
    if (sequence !== previewLoadSequence) return;
    pending = result.pendingSubmission || null;
    renderSubmissionState();
  } catch (error) {
    console.error("[LeetLink] Preview loading failed:", error);
    emptyState.querySelector("h2").textContent = "Unable to load submission";
    emptyState.querySelector("p").textContent = error.message || "Could not read extension storage.";
    setHidden(emptyState, false);
    setHidden(reviewPanel, true);
  } finally {
    if (sequence === previewLoadSequence) isLoadingPreview = false;
  }
}

async function loadRepositories() {
  if (!isConnected()) return;
  refreshReposButton.disabled = true;
  githubStatus.textContent = "Loading repositories...";

  try {
    const data = await apiRequest(
      `/github/repos?sessionId=${encodeURIComponent(githubConfig.sessionId)}`
    );
    repositories = Array.isArray(data.repos) ? data.repos : [];

    const before = selectedRepo;
    repoSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a repository";
    repoSelect.appendChild(placeholder);

    for (const repo of repositories) {
      const option = document.createElement("option");
      option.value = repo.full_name;
      option.textContent = `${repo.full_name}${repo.private ? " · private" : ""}`;
      repoSelect.appendChild(option);
    }

    selectedRepo = repositories.some(repo => repo.full_name === before) ? before : "";
    repoSelect.value = selectedRepo;
    await chrome.storage.local.set({ selectedRepo });

    githubStatus.textContent = `${repositories.length} repositories available.`;
  } catch (error) {
    console.error("[LeetLink] Repository loading failed:", error);
    githubStatus.textContent = `Could not load repositories: ${error.message}`;
  } finally {
    refreshReposButton.disabled = false;
    scheduleFileCheck();
    updatePushButton();
  }
}

async function checkGithubConnection() {
  const saved = await chrome.storage.local.get(["githubConfig", "selectedRepo"]);
  githubConfig = saved.githubConfig || null;
  selectedRepo = saved.selectedRepo || "";

  if (!githubConfig?.sessionId) {
    githubConfig = null;
    updateGithubView();
    githubStatus.textContent = "GitHub is not connected.";
    clearFileStatus();
    return;
  }

  githubStatus.textContent = "Checking GitHub connection...";
  try {
    const status = await apiRequest(
      `/oauth/status?sessionId=${encodeURIComponent(githubConfig.sessionId)}`
    );

    if (status.connected) {
      const previousSessionId = githubConfig.previousSessionId;
      const currentSessionId = githubConfig.sessionId;
      githubConfig = {
        sessionId: currentSessionId,
        connected: true,
        user: status.user || null
      };
      await chrome.storage.local.set({ githubConfig });
      updateGithubView();

      // After a reconnect succeeds, revoke the older server session rather
      // than leaving an unused token alive until its seven-day expiry.
      if (previousSessionId && previousSessionId !== currentSessionId) {
        try {
          await apiRequest("/oauth/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: previousSessionId })
          });
        } catch (error) {
          console.warn("[LeetLink] Previous session cleanup needs review:", error.message);
        }
      }

      await loadRepositories();
      return;
    }

    const authAge = Date.now() - Number(githubConfig.authStartedAt || 0);
    if (githubConfig.authStartedAt && authAge < 10 * 60 * 1000) {
      // A missing session is normal while the GitHub authorization tab is open.
      // Keep the pending session ID so the OAuth callback can finish the flow.
      githubConfig = { ...githubConfig, connected: false };
      updateGithubView();
      githubStatus.textContent = "Authorization is still pending. Finish the GitHub tab, then reopen or refresh this popup.";
      clearFileStatus();
      return;
    }

    if (githubConfig.previousSessionId) {
      const previousSessionId = githubConfig.previousSessionId;
      const previousStatus = await apiRequest(
        `/oauth/status?sessionId=${encodeURIComponent(previousSessionId)}`
      ).catch(() => ({ connected: false }));
      if (previousStatus.connected) {
        githubConfig = {
          sessionId: previousSessionId,
          connected: true,
          user: previousStatus.user || null
        };
        await chrome.storage.local.set({ githubConfig });
        updateGithubView();
        githubStatus.textContent = "Reconnect did not finish. Your previous GitHub session is still active.";
        await loadRepositories();
        return;
      }
    }

    githubConfig = null;
    selectedRepo = "";
    await chrome.storage.local.remove(["githubConfig", "selectedRepo"]);
    updateGithubView();
    githubStatus.textContent = "Session expired or revoked. Connect GitHub again.";
    clearFileStatus();
  } catch (error) {
    console.error("[LeetLink] Connection check failed:", error);
    updateGithubView();
    githubStatus.textContent = `Could not check GitHub: ${error.message}`;
  }
}

async function disconnectGithub(showConfirmation = true) {
  if (!githubConfig?.sessionId) return;
  if (showConfirmation && !window.confirm(
    "Disconnect GitHub from LeetLink? The saved Worker session will be removed and the GitHub token will be revoked when GitHub allows it."
  )) return;

  disconnectButton.disabled = true;
  githubStatus.textContent = "Disconnecting GitHub...";
  const idsToRevoke = [...new Set([githubConfig.sessionId, githubConfig.previousSessionId].filter(Boolean))];
  let revokeWarning = "";

  for (const sessionId of idsToRevoke) {
    try {
      const response = await apiRequest("/oauth/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId })
      });
      if (response.githubRevoked === false) {
        revokeWarning = " GitHub could not confirm token revocation. Check GitHub Settings → Applications.";
      }
    } catch (error) {
      console.error("[LeetLink] Disconnect failed:", error);
      revokeWarning = ` Server-side revocation could not be confirmed (${error.message}). Revoke LeetLink from GitHub Settings → Applications.`;
    }
  }

  githubConfig = null;
  selectedRepo = "";
  repositories = [];
  await chrome.storage.local.remove(["githubConfig", "selectedRepo"]);
  updateGithubView();
  repoSelect.replaceChildren(new Option("Select a repository", ""));
  clearFileStatus();
  githubStatus.textContent = `GitHub disconnected.${revokeWarning}`;
  disconnectButton.disabled = false;
}

async function startGithubLogin() {
  if (isConnected()) {
    const proceed = window.confirm(
      "Reconnect GitHub? Your current LeetLink session will remain available until a new connection is completed."
    );
    if (!proceed) return;
  }

  connectButton.disabled = true;
  githubStatus.textContent = "Starting GitHub authorization...";
  try {
    const result = await apiRequest("/oauth/start");
    if (!result.authUrl || !result.sessionId) {
      throw new Error("The Worker did not return the sign-in URL and session.");
    }

    // The random session identifier is stored locally by this extension only.
    // The GitHub access token is never returned to the browser extension.
    const previousConfig = githubConfig;
    githubConfig = {
      sessionId: result.sessionId,
      connected: false,
      user: null,
      authStartedAt: Date.now(),
      previousSessionId: previousConfig?.connected ? previousConfig.sessionId : previousConfig?.previousSessionId || null
    };
    await chrome.storage.local.set({ githubConfig });
    try {
      await chrome.tabs.create({ url: result.authUrl });
      githubStatus.textContent = "Complete authorization in the new tab, then reopen LeetLink.";
    } catch (tabError) {
      githubConfig = previousConfig;
      await chrome.storage.local.set({ githubConfig: previousConfig });
      throw tabError;
    }
  } catch (error) {
    console.error("[LeetLink] GitHub sign-in failed:", error);
    githubStatus.textContent = `Could not start GitHub sign-in: ${error.message}`;
  } finally {
    connectButton.disabled = false;
    updatePushButton();
  }
}

async function savePreview() {
  if (!pending) return;
  if (languageSelect.value === "unknown") {
    message.textContent = "Choose the solution language before saving the preview.";
    return;
  }

  const code = codeInput.value;
  const filePath = filePathInput.value.trim();
  if (!code.trim()) {
    message.textContent = "The solution code cannot be empty.";
    return;
  }
  if (!validateFilePath(filePath)) {
    message.textContent = `Use a relative path ending in .${currentExtension() || "a valid extension"} for the selected language.`;
    return;
  }

  pending = {
    ...pending,
    code,
    language: languageSelect.value,
    filePath,
    source: pending.source || "visible-editor"
  };
  try {
    await chrome.storage.local.set({ pendingSubmission: pending, lastSyncStatus: "awaiting_review" });
    message.textContent = "Preview saved locally. Nothing was uploaded.";
    scheduleFileCheck();
  } catch (error) {
    message.textContent = `Save failed: ${error.message}`;
  }
}

function scheduleFileCheck() {
  clearTimeout(fileCheckTimer);
  const sequence = ++fileCheckSequence;
  currentFileInfo = null;
  isCheckingFile = false;
  overwriteCheckbox.checked = false;
  if (!pending || !isConnected() || !selectedRepo || !validateFilePath(filePathInput.value.trim())) {
    setHidden(fileStatus, true);
    setHidden(overwriteWarning, true);
    updatePushButton();
    return;
  }

  isCheckingFile = true;
  renderFileStatus();
  updatePushButton();
  fileCheckTimer = setTimeout(() => checkTargetFile(sequence), 350);
}

async function checkTargetFile(sequence = null) {
  const activeSequence = sequence ?? ++fileCheckSequence;
  if (!pending || !isConnected() || !selectedRepo) return;
  const path = filePathInput.value.trim();
  const repo = selectedRepo;
  if (!validateFilePath(path)) {
    if (activeSequence === fileCheckSequence) clearFileStatus();
    updatePushButton();
    return;
  }

  isCheckingFile = true;
  currentFileInfo = null;
  renderFileStatus();
  updatePushButton();

  try {
    const params = new URLSearchParams({
      sessionId: githubConfig.sessionId,
      repo,
      filePath: path,
      language: languageSelect.value
    });
    const result = await apiRequest(`/github/check-file?${params.toString()}`);
    // Ignore stale results if the user changed the repository/path mid-request.
    if (activeSequence !== fileCheckSequence || selectedRepo !== repo || path !== filePathInput.value.trim()) return;
    currentFileInfo = result;
  } catch (error) {
    if (activeSequence !== fileCheckSequence) return;
    currentFileInfo = { error: `Could not check destination: ${error.message}` };
  } finally {
    if (activeSequence === fileCheckSequence) {
      isCheckingFile = false;
      renderFileStatus();
      updatePushButton();
    }
  }
}

async function pushToGithub() {
  if (!pending || !isConnected() || !selectedRepo) {
    message.textContent = "Connect GitHub and select a repository before pushing.";
    return;
  }
  if (languageSelect.value === "unknown") {
    message.textContent = "Choose the correct solution language before pushing.";
    return;
  }

  const code = codeInput.value;
  const filePath = filePathInput.value.trim();
  if (!code.trim() || !validateFilePath(filePath)) {
    message.textContent = "Check the code, selected language, and file path before pushing.";
    return;
  }

  message.textContent = "Checking the target file one last time...";
  await checkTargetFile();
  if (!currentFileInfo || currentFileInfo.error) {
    message.textContent = currentFileInfo?.error || "Could not verify the destination. Try again.";
    return;
  }

  if (currentFileInfo.exists && !overwriteCheckbox.checked) {
    message.textContent = "This path already exists. Review the current file and explicitly confirm overwrite first.";
    return;
  }

  const targetLabel = `${selectedRepo}/${filePath}`;
  const promptText = currentFileInfo.exists
    ? `OVERWRITE EXISTING FILE?\n\n${targetLabel}\n\nThe existing file contents will be replaced on ${currentFileInfo.branch}.\n\nContinue only if you reviewed the current file and checked the overwrite box.`
    : `Create this file on GitHub?\n\n${targetLabel}\n\nA commit will be added to ${currentFileInfo.branch || "the default branch"}.`;
  if (!window.confirm(promptText)) return;

  isPushing = true;
  pushButton.textContent = "Publishing...";
  updatePushButton();
  message.textContent = "Sending the reviewed solution to GitHub...";

  try {
    const result = await apiRequest("/github/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: githubConfig.sessionId,
        repo: selectedRepo,
        filePath,
        language: languageSelect.value,
        code,
        overwriteConfirmed: Boolean(currentFileInfo.exists && overwriteCheckbox.checked),
        expectedSha: currentFileInfo.exists ? currentFileInfo.sha : null,
        message: `Add LeetCode solution: ${pending.slug || filePath}`
      })
    });

    pending = { ...pending, code, language: languageSelect.value, filePath };
    await chrome.storage.local.set({
      pendingSubmission: pending,
      lastSyncStatus: "pushed",
      lastPushAt: new Date().toISOString(),
      lastPushedRepo: selectedRepo,
      lastPushedFilePath: filePath
    });
    message.textContent = `Published successfully to ${targetLabel}.`;
    overwriteCheckbox.checked = false;

    if (result.commit || result.url) {
      const resultUrl = result.commit || result.url;
      const openCommit = window.confirm("Publish succeeded. Open the GitHub commit now?");
      if (openCommit) await chrome.tabs.create({ url: resultUrl });
    }
    await checkTargetFile();
  } catch (error) {
    console.error("[LeetLink] Push failed:", error);
    message.textContent = `Push failed: ${error.message}`;
    if (error.status === 409) {
      overwriteCheckbox.checked = false;
      await checkTargetFile();
    }
  } finally {
    isPushing = false;
    pushButton.textContent = "Confirm and Push";
    updatePushButton();
  }
}

connectButton.addEventListener("click", startGithubLogin);
disconnectButton.addEventListener("click", () => disconnectGithub(true));
refreshReposButton.addEventListener("click", loadRepositories);
saveButton.addEventListener("click", savePreview);
pushButton.addEventListener("click", pushToGithub);

overwriteCheckbox.addEventListener("change", updatePushButton);
repoSelect.addEventListener("change", async () => {
  selectedRepo = repoSelect.value;
  await chrome.storage.local.set({ selectedRepo });
  overwriteCheckbox.checked = false;
  scheduleFileCheck();
});

languageSelect.addEventListener("change", async () => {
  const previousExt = languageDetails(pending?.language || "unknown").extension;
  const nextExt = currentExtension();
  const currentPath = filePathInput.value.trim();
  const currentFileName = currentPath.split("/").pop() || "";
  const currentExt = currentFileName.includes(".") ? currentFileName.split(".").pop().toLowerCase() : "";
  if (nextExt && (filePathInput.dataset.autoGenerated === "true" || !currentExt || currentExt === previousExt)) {
    const basePath = currentPath.includes("/") ? currentPath.slice(0, currentPath.lastIndexOf("/")) : "Easy";
    const baseName = currentFileName.includes(".") ? currentFileName.slice(0, currentFileName.lastIndexOf(".")) : currentFileName;
    filePathInput.value = `${basePath || "Easy"}/${baseName || pending?.slug || "solution"}.${nextExt}`;
    filePathInput.dataset.autoGenerated = "true";
  }
  languageBadge.textContent = languageDetails(languageSelect.value).label;
  languageSource.textContent = "Manually selected. Verify it matches the code.";
  if (pending) {
    pending = {
      ...pending,
      language: languageSelect.value,
      code: codeInput.value,
      filePath: filePathInput.value.trim()
    };
    await chrome.storage.local.set({ pendingSubmission: pending }).catch(console.error);
  }
  scheduleFileCheck();
});

codeInput.addEventListener("input", () => {
  updateCodeCount();
  updatePushButton();
});
filePathInput.addEventListener("input", () => {
  filePathInput.dataset.autoGenerated = "false";
  scheduleFileCheck();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.pendingSubmission) {
    loadPreview();
  }
});

async function init() {
  await loadPreview();
  await checkGithubConnection();
  scheduleFileCheck();
}

init();



