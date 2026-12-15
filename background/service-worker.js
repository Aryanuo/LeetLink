
const LEETLINK_API_BASE = "https://leetcode-sync-api.leetlink.workers.dev";

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("onboarding/onboarding.html") })
      .catch((error) => console.warn("[LeetLink] Could not open onboarding:", error));
  }
});

async function workerRequest(path, options = {}) {
  const response = await fetch(`${LEETLINK_API_BASE}${path}`, {
    ...options,
    headers: { ...(options.headers || {}) },
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `LeetLink API request failed (${response.status}).`);
  }
  return data;
}

async function startGithubInstallationFlow() {
  if (!chrome.identity?.launchWebAuthFlow || !chrome.identity?.getRedirectURL) {
    throw new Error("Chrome Identity API is unavailable. Reload the extension and confirm the identity permission is enabled.");
  }

  const redirectUri = chrome.identity.getRedirectURL("install");
  const startUrl = new URL(`${LEETLINK_API_BASE}/install/start`);
  startUrl.searchParams.set("redirectUri", redirectUri);

  const start = await workerRequest(`${startUrl.pathname}${startUrl.search}`);
  if (!start.installUrl || !start.sessionId || !start.state) {
    throw new Error("The Worker did not return a complete GitHub installation flow.");
  }

  await chrome.storage.local.set({
    pendingGithubInstall: {
      sessionId: start.sessionId,
      state: start.state,
      startedAt: new Date().toISOString()
    }
  });

  // GitHub installation runs in an identity-managed window. Its final redirect
  // is delivered to this extension only, not exposed as an ordinary callback tab.
  const finalRedirect = await chrome.identity.launchWebAuthFlow({
    url: start.installUrl,
    interactive: true
  });

  if (!finalRedirect) {
    throw new Error("GitHub installation was cancelled or did not return to LeetLink.");
  }

  const callback = new URL(finalRedirect);
  const handoffCode = callback.searchParams.get("code");
  const returnedState = callback.searchParams.get("state");

  if (!handoffCode || !returnedState || returnedState !== start.state) {
    throw new Error("The GitHub installation response could not be verified. Start again.");
  }

  const completed = await workerRequest("/install/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: start.sessionId,
      state: returnedState,
      code: handoffCode
    })
  });

  if (!completed.ok || !completed.account?.login) {
    throw new Error("GitHub installation completed, but LeetLink could not create its session.");
  }

  const existing = await chrome.storage.local.get(["githubConfig"]);
  const oldSessionId = existing.githubConfig?.sessionId;

  const githubConfig = {
    sessionId: start.sessionId,
    connected: true,
    user: completed.account,
    authMethod: "github-app-installation",
    connectedAt: new Date().toISOString()
  };

  await chrome.storage.local.set({
    githubConfig,
    selectedRepo: ""
  });
  await chrome.storage.local.remove(["pendingGithubInstall"]);

  // Revoke only the previous LeetLink Worker session after the new installation
  // has completed. This does not uninstall the GitHub App from the old account.
  if (oldSessionId && oldSessionId !== start.sessionId) {
    workerRequest("/install/revoke", {
      method: "POST",
      headers: { Authorization: `Bearer ${oldSessionId}` }
    }).catch((error) => {
      console.warn("[LeetLink] Previous session cleanup failed:", error.message);
    });
  }

  return { ok: true, account: completed.account };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CONTENT_SCRIPT_READY") {
    chrome.storage.local.set({
      contentScriptStatus: "running",
      contentScriptUrl: message.url || sender.tab?.url || "",
      contentScriptCheckedAt: new Date().toISOString()
    }).then(() => {
      sendResponse({ ok: true, status: "running" });
    }).catch((error) => {
      console.error("[LeetLink] Heartbeat storage failed:", error);
      sendResponse({ ok: false, error: error.message });
    });
    return true;
  }

  if (message.type === "LEETCODE_ACCEPTED") {
    const submission = message.submission;
    if (!submission?.slug || !submission?.url || !submission?.code?.trim()) {
      sendResponse({
        ok: false,
        error: "Submission is missing its problem link, slug, or code."
      });
      return false;
    }

    const language = typeof submission.language === "string"
      ? submission.language
      : "unknown";

    chrome.storage.local.set({
      pendingSubmission: {
        ...submission,
        language,
        languageSource: submission.languageSource || "unknown"
      },
      lastSyncStatus: "awaiting_review",
      lastDetectionAt: new Date().toISOString()
    }).then(() => {
      console.info("[LeetLink] Pending submission saved:", submission.slug, language);
      sendResponse({ ok: true, status: "saved" });
    }).catch((error) => {
      console.error("[LeetLink] Storage failed:", error);
      sendResponse({ ok: false, error: error.message });
    });
    return true;
  }

  if (message.type === "GITHUB_INSTALL_FLOW") {
    startGithubInstallationFlow().then((result) => {
      sendResponse(result);
    }).catch(async (error) => {
      await chrome.storage.local.remove(["pendingGithubInstall"]).catch(() => {});
      console.error("[LeetLink] GitHub installation flow failed:", error);
      sendResponse({ ok: false, error: error.message || "GitHub installation failed." });
    });
    return true;
  }

  sendResponse({ ok: false, error: "Unknown message type." });
  return false;
});
