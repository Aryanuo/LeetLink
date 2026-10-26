
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "CONTENT_SCRIPT_READY") {
    chrome.storage.local.set({
      contentScriptStatus: "running",
      contentScriptUrl: message.url || sender.tab?.url || "",
      contentScriptCheckedAt: new Date().toISOString()
    })
      .then(() => {
        sendResponse({ ok: true, status: "running" });
      })
      .catch((error) => {
        console.error("[LeetCode Sync] Heartbeat storage failed:", error);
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

    chrome.storage.local.set({
      pendingSubmission: submission,
      lastSyncStatus: "awaiting_review",
      lastDetectionAt: new Date().toISOString()
    })
      .then(() => {
        console.info(
          "[LeetCode Sync] Pending submission saved:",
          submission.slug
        );
        sendResponse({ ok: true, status: "saved" });
      })
      .catch((error) => {
        console.error("[LeetCode Sync] Storage failed:", error);
        sendResponse({ ok: false, error: error.message });
      });

    return true;
  }

  sendResponse({ ok: false, error: "Unknown message type." });
  return false;
});
