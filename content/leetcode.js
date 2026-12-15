
(() => {
  if (window.__leetLinkDetectorInstalled) return;
  window.__leetLinkDetectorInstalled = true;

  chrome.runtime.sendMessage({
    type: "CONTENT_SCRIPT_READY",
    url: location.href
  }).catch((error) => {
    console.debug("[LeetLink] Heartbeat unavailable:", error?.message || error);
  });

  let lastAcceptedKey = "";
  let acceptedSnapshotLocked = false;
  let observerTimer = null;

  const LANGUAGE_LABELS = new Map([
    ["c++", "cpp"], ["cpp", "cpp"], ["c plus plus", "cpp"],
    ["python", "python3"], ["python3", "python3"], ["python 3", "python3"],
    ["java", "java"], ["javascript", "javascript"], ["js", "javascript"],
    ["typescript", "typescript"], ["ts", "typescript"],
    ["c", "c"], ["c#", "csharp"], ["c sharp", "csharp"],
    ["csharp", "csharp"], ["go", "golang"], ["golang", "golang"],
    ["rust", "rust"], ["kotlin", "kotlin"], ["swift", "swift"],
    ["php", "php"], ["ruby", "ruby"], ["scala", "scala"],
    ["dart", "dart"], ["mysql", "mysql"], ["sql", "mysql"],
    ["mssql", "mysql"], ["ms sql server", "mysql"], ["oracle", "mysql"]
  ]);

  const MONACO_LANGUAGE_MAP = new Map([
    ["cpp", "cpp"],
    ["c++", "cpp"],
    ["python", "python3"],
    ["python3", "python3"],
    ["java", "java"],
    ["javascript", "javascript"],
    ["typescript", "typescript"],
    ["c", "c"],
    ["csharp", "csharp"],
    ["go", "golang"],
    ["golang", "golang"],
    ["rust", "rust"],
    ["kotlin", "kotlin"],
    ["swift", "swift"],
    ["php", "php"],
    ["ruby", "ruby"],
    ["scala", "scala"],
    ["dart", "dart"],
    ["sql", "mysql"],
    ["mysql", "mysql"]
  ]);

  function getProblem() {
    const match = location.pathname.match(/\/problems\/([^/]+)/);
    if (!match) return null;

    const slug = match[1];

    const title =
      document.querySelector('[data-cy="question-title"]')
        ?.innerText?.trim() ||
      document.querySelector('[data-testid="question-title"]')
        ?.textContent?.trim() ||
      document.title.replace(/\s*[-|]\s*LeetCode.*$/i, "").trim();

    return {
      slug,
      title: title || slug.replace(/-/g, " "),
      url: `${location.origin}/problems/${slug}/`
    };
  }

  function getAcceptedResultState() {
    const result = document.querySelector(
      '[data-e2e-locator="console-result"]'
    );

    if (!result) return null;

    return result.textContent?.trim() === "Accepted";
  }

  function requestMonacoSnapshot() {
    return new Promise((resolve, reject) => {
      const requestId =
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      let completed = false;

      const cleanup = () => {
        window.removeEventListener("message", handleResponse);
        clearTimeout(timeout);
      };

      const finish = (callback, value) => {
        if (completed) return;
        completed = true;
        cleanup();
        callback(value);
      };

      const handleResponse = (event) => {
        if (event.source !== window) return;
        if (event.origin !== location.origin) return;

        const data = event.data;

        if (
          !data ||
          data.source !== "LEETLINK_MONACO_BRIDGE" ||
          data.type !== "MONACO_SNAPSHOT_RESULT" ||
          data.requestId !== requestId
        ) {
          return;
        }

        if (!data.ok) {
          finish(reject, new Error(data.error || "Monaco capture failed."));
          return;
        }

        if (typeof data.code !== "string" || !data.code.trim()) {
          finish(reject, new Error("Monaco returned empty solution code."));
          return;
        }

        finish(resolve, {
          code: data.code,
          languageId: data.languageId || "unknown",
          lineCount: data.lineCount || data.code.split("\n").length
        });
      };

      const timeout = setTimeout(() => {
        finish(
          reject,
          new Error("Monaco bridge did not respond. Refresh LeetCode and retry.")
        );
      }, 3000);

      window.addEventListener("message", handleResponse);

      window.postMessage({
        source: "LEETLINK_CONTENT",
        type: "GET_MONACO_SNAPSHOT",
        requestId
      }, location.origin);
    });
  }

  function normalizeLanguageLabel(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/^language\s*:?\s*/i, "")
      .trim()
      .toLowerCase();
  }

  function languageFromLabel(label) {
    return LANGUAGE_LABELS.get(normalizeLanguageLabel(label)) || null;
  }

  function getLanguageFromSelector() {
    const selectors = [
      '[data-cy="lang-select"]',
      '[data-testid*="language" i]',
      'button[aria-label*="language" i]',
      '[role="combobox"]',
      ".ant-select-selection-item"
    ];

    for (const selector of selectors) {
      for (const node of document.querySelectorAll(selector)) {
        const language = languageFromLabel(node.innerText || node.textContent);
        if (language) return language;
      }
    }

    for (const button of document.querySelectorAll("button")) {
      if (button.getClientRects().length === 0) continue;

      const language = languageFromLabel(button.innerText || button.textContent);
      if (language) return language;
    }

    return null;
  }

  function inferLanguageFromCode(code) {
    const text = String(code || "").trim();
    if (!text) return "unknown";

    if (/^\s*(SELECT|WITH)\b/i.test(text) && /\b(FROM|JOIN)\b/i.test(text)) return "mysql";
    if (/\bfunc\s+\w+\s*\([^)]*\)\s*->/.test(text) || /^\s*import\s+Foundation\b/m.test(text)) return "swift";
    if (/^\s*package\s+main\b/m.test(text) || /^\s*func\s+\w+\s*\(/m.test(text)) return "golang";
    if (/\bimpl\s+Solution\b|\bfn\s+main\s*\(/m.test(text)) return "rust";
    if (/^\s*using\s+System\s*;/m.test(text) || /\bnamespace\s+[\w.]+\s*\{/.test(text)) return "csharp";

    if (
      /^\s*public\s+class\s+\w+/m.test(text) ||
      /\bSystem\.out\.print/.test(text) ||
      /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s+(static\s+)?(int|String|boolean|char|long|double|float|void|List|ArrayList|TreeNode|ListNode)\b/.test(text)
    ) return "java";

    if (
      /^\s*#include\s*<bits\/stdc\+\+\.h>/m.test(text) ||
      /^\s*using\s+namespace\s+std\s*;/m.test(text) ||
      /\bvector\s*</.test(text) ||
      /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s*:/.test(text)
    ) return "cpp";

    if (/^\s*#include\s*<(stdio|stdlib|string|stdbool)\.h>/m.test(text)) return "c";
    if (/^\s*class\s+Solution\s*:/m.test(text) || /^\s*def\s+\w+\s*\([^\n]*\)\s*:/m.test(text)) return "python3";
    if (/\binterface\s+\w+|:\s*(string|number|boolean|unknown)\b|\btype\s+\w+\s*=/.test(text)) return "typescript";
    if (/\b(const|let|var)\s+\w+\s*=|\bfunction\s+\w+\s*\(|console\.log\(/.test(text)) return "javascript";
    if (/^\s*<\?php\b/i.test(text) || /\$this->/.test(text)) return "php";
    if (/^\s*def\s+\w+\s*\(/m.test(text) || /^\s*puts\s+/m.test(text)) return "ruby";
    if (/\bfun\s+main\s*\(|\bval\s+\w+\s*=/.test(text)) return "kotlin";

    return "unknown";
  }

  function getLanguage(code, modelLanguageId) {
    const modelLanguage = MONACO_LANGUAGE_MAP.get(
      normalizeLanguageLabel(modelLanguageId)
    );

    if (modelLanguage) {
      return {
        language: modelLanguage,
        languageSource: "monaco-model"
      };
    }

    const selected = getLanguageFromSelector();

    if (selected) {
      return {
        language: selected,
        languageSource: "language-selector"
      };
    }

    const inferred = inferLanguageFromCode(code);

    return {
      language: inferred,
      languageSource: inferred === "unknown" ? "unknown" : "code-heuristic"
    };
  }

  async function detectSubmission() {
    const problem = getProblem();
    if (!problem) return;

    const acceptedState = getAcceptedResultState();

    // Do not recapture edits while the same Accepted result remains visible.
    if (acceptedState === false) {
      acceptedSnapshotLocked = false;
      lastAcceptedKey = "";
      return;
    }

    if (acceptedState !== true || acceptedSnapshotLocked) {
      return;
    }

    let snapshot;

    try {
      snapshot = await requestMonacoSnapshot();
    } catch (error) {
      console.warn("[LeetLink] Full source capture failed:", error.message);
      // No DOM fallback here. Saving a partial solution is worse than
      // asking the user to refresh and retry.
      return;
    }

    // Recheck the result after awaiting the bridge.
    if (getAcceptedResultState() !== true || acceptedSnapshotLocked) {
      return;
    }

    const code = snapshot.code;
    if (!code.trim()) return;

    const detectedLanguage = getLanguage(code, snapshot.languageId);

    const key = `${problem.slug}:${detectedLanguage.language}:${code}`;

    if (key === lastAcceptedKey) {
      acceptedSnapshotLocked = true;
      return;
    }

    const submission = {
      ...problem,
      language: detectedLanguage.language,
      languageSource: detectedLanguage.languageSource,
      code,
      lineCount: snapshot.lineCount,
      detectedAt: new Date().toISOString(),
      source: "monaco-model"
    };

    // Lock before saving so DOM mutations cannot replace the accepted code.
    acceptedSnapshotLocked = true;
    lastAcceptedKey = key;

    try {
      const response = await chrome.runtime.sendMessage({
        type: "LEETCODE_ACCEPTED",
        submission
      });

      if (!response?.ok) {
        acceptedSnapshotLocked = false;
        lastAcceptedKey = "";
        console.error("[LeetLink] Snapshot storage failed:", response?.error);
      }

      console.info("[LeetLink] Accepted solution captured:", {
        slug: submission.slug,
        language: submission.language,
        lines: submission.lineCount,
        characters: submission.code.length,
        saved: response?.ok === true
      });

    } catch (error) {
      acceptedSnapshotLocked = false;
      lastAcceptedKey = "";

      console.error("[LeetLink] Could not save accepted snapshot:", error);
    }
  }

  function scheduleDetection() {
    clearTimeout(observerTimer);
    observerTimer = setTimeout(detectSubmission, 450);
  }

  const observer = new MutationObserver(() => {
    const acceptedState = getAcceptedResultState();

    if (acceptedState === false) {
      acceptedSnapshotLocked = false;
      lastAcceptedKey = "";
    }

    scheduleDetection();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  });

  scheduleDetection();

  console.info("[LeetLink] Monaco-based detector installed.");
})();
