
(() => {
  
  chrome.runtime.sendMessage({
    type: "CONTENT_SCRIPT_READY",
    url: location.href
  }).then((response) => {
    console.info("[LeetCode Sync] Content script heartbeat:", response);
  }).catch((error) => {
    console.error("[LeetCode Sync] Heartbeat failed:", error);
  });

  if (window.__leetcodeGitHubSyncInstalled) return;
  window.__leetcodeGitHubSyncInstalled = true;

  let lastAcceptedKey = "";
  let observerTimer;

  function getProblem() {
    const match = location.pathname.match(
      /\/problems\/([^/]+)/
    );

    if (!match) return null;

    return {
      slug: match[1],
      title:
        document.querySelector('[data-cy="question-title"]')
          ?.innerText?.trim() ||
        document.title.replace(/\s*-\s*LeetCode.*$/i, "").trim(),
      url: location.origin + "/problems/" + match[1] + "/"
    };
  }

  function getAcceptedResult() {
    const result = document.querySelector(
      '[data-e2e-locator="console-result"]'
    );

    return result?.textContent?.trim() === "Accepted";
  }

  function getEditorCode() {
    const editor = document.querySelector(".monaco-editor");
    if (!editor) return "";

    return [...editor.querySelectorAll(".view-line")]
      .map(line => line.innerText)
      .join("\n")
      .replace(/\u00a0/g, " ")
      .replace(/\u200b/g, "");
  }

  async function detectSubmission() {
    const problem = getProblem();
    if (!problem || !getAcceptedResult()) return;

    const code = getEditorCode();

    if (!code.trim()) {
      console.warn(
        "[LeetCode GitHub Sync] Accepted result found, but editor code is empty."
      );
      return;
    }

    const key = `${problem.slug}:${code}`;

    if (key === lastAcceptedKey) return;
    lastAcceptedKey = key;

    const submission = {
      ...problem,
      language: "cpp",
      code,
      detectedAt: new Date().toISOString(),
      source: "visible-editor"
    };

    try {
      const response = await chrome.runtime.sendMessage({
        type: "LEETCODE_ACCEPTED",
        submission
      });

      console.info(
        "[LeetCode GitHub Sync] Detection response:",
        response
      );
    } catch (error) {
      console.error(
        "[LeetCode GitHub Sync] Could not send submission:",
        error
      );
    }
  }

  function scheduleDetection() {
    clearTimeout(observerTimer);
    observerTimer = setTimeout(detectSubmission, 400);
  }

  const observer = new MutationObserver(scheduleDetection);

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  });

  scheduleDetection();

  console.info("[LeetCode GitHub Sync] Detector installed.");
})();
