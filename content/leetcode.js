// (() => {
//   if (window.__leetLinkDetectorInstalled) return;
//   window.__leetLinkDetectorInstalled = true;

//   chrome.runtime.sendMessage({
//     type: "CONTENT_SCRIPT_READY",
//     url: location.href
//   }).catch((error) => {
//     console.debug("[LeetLink] Heartbeat unavailable:", error?.message || error);
//   });

//   let lastAcceptedKey = "";
//   let observerTimer = null;

//   const LANGUAGE_LABELS = new Map([
//     ["c++", "cpp"], ["cpp", "cpp"], ["c plus plus", "cpp"],
//     ["python", "python3"], ["python3", "python3"], ["python 3", "python3"],
//     ["java", "java"], ["javascript", "javascript"], ["js", "javascript"],
//     ["typescript", "typescript"], ["ts", "typescript"],
//     ["c", "c"], ["c#", "csharp"], ["c sharp", "csharp"], ["csharp", "csharp"],
//     ["go", "golang"], ["golang", "golang"], ["rust", "rust"], ["kotlin", "kotlin"],
//     ["swift", "swift"], ["php", "php"], ["ruby", "ruby"], ["scala", "scala"],
//     ["dart", "dart"], ["mysql", "mysql"], ["sql", "mysql"], ["mssql", "mysql"],
//     ["ms sql server", "mysql"], ["oracle", "mysql"]
//   ]);

//   function getProblem() {
//     const match = location.pathname.match(/\/problems\/([^/]+)/);
//     if (!match) return null;

//     const slug = match[1];
//     const title =
//       document.querySelector('[data-cy="question-title"]')?.innerText?.trim() ||
//       document.querySelector('[data-testid="question-title"]')?.textContent?.trim() ||
//       document.title.replace(/\s*[-|]\s*LeetCode.*$/i, "").trim();

//     return {
//       slug,
//       title: title || slug.replace(/-/g, " "),
//       url: `${location.origin}/problems/${slug}/`
//     };
//   }

//   function getAcceptedResult() {
//     const selectors = [
//       '[data-e2e-locator="console-result"]',
//       '[data-testid="submission-result"]',
//       '[data-cy="submission-result"]'
//     ];

//     return selectors.some((selector) => {
//       const node = document.querySelector(selector);
//       return node?.textContent?.trim() === "Accepted";
//     });
//   }

//   function getEditorCode() {
//     const editor = document.querySelector(".monaco-editor");
//     if (!editor) return "";

//     return [...editor.querySelectorAll(".view-line")]
//       .map((line) => line.innerText || line.textContent || "")
//       .join("\n")
//       .replace(/\u00a0/g, " ")
//       .replace(/\u200b/g, "");
//   }

//   function normalizeLanguageLabel(value) {
//     return String(value || "")
//       .replace(/\s+/g, " ")
//       .replace(/^language\s*:?\s*/i, "")
//       .trim()
//       .toLowerCase();
//   }

//   function languageFromLabel(label) {
//     const normalized = normalizeLanguageLabel(label);
//     return LANGUAGE_LABELS.get(normalized) || null;
//   }

//   function getLanguageFromSelector() {
//     const selectors = [
//       '[data-cy="lang-select"]',
//       '[data-testid*="language" i]',
//       'button[aria-label*="language" i]',
//       '[role="combobox"]',
//       '.ant-select-selection-item'
//     ];

//     for (const selector of selectors) {
//       for (const node of document.querySelectorAll(selector)) {
//         const language = languageFromLabel(node.innerText || node.textContent);
//         if (language) return language;
//       }
//     }

//     // Fallback: look for a visible button whose entire label is a known language.
//     // Exact matching avoids confusing code samples or explanatory text for the selector.
//     for (const button of document.querySelectorAll("button")) {
//       if (button.getClientRects().length === 0) continue;
//       const language = languageFromLabel(button.innerText || button.textContent);
//       if (language) return language;
//     }

//     return null;
//   }

//   function inferLanguageFromCode(code) {
//     const text = String(code || "").trim();
//     if (!text) return "unknown";

//     if (/^\s*(SELECT|WITH)\b/i.test(text) && /\b(FROM|JOIN)\b/i.test(text)) return "mysql";
//     if (/\bfunc\s+\w+\s*\([^)]*\)\s*->/.test(text) || /^\s*import\s+Foundation\b/m.test(text)) return "swift";
//     if (/^\s*package\s+main\b/m.test(text) || /^\s*func\s+\w+\s*\(/m.test(text)) return "golang";
//     if (/\bimpl\s+Solution\b|\bfn\s+main\s*\(/m.test(text)) return "rust";
//     if (/^\s*using\s+System\s*;/m.test(text) || /\bnamespace\s+[\w.]+\s*\{/m.test(text)) return "csharp";
//     if (/^\s*public\s+class\s+\w+/m.test(text) || /\bSystem\.out\.print/.test(text) || /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s+(static\s+)?(int|String|boolean|char|long|double|float|void|List|ArrayList|TreeNode|ListNode)\b/.test(text)) return "java";
//     if (/^\s*#include\s*<bits\/stdc\+\+\.h>/m.test(text) || /^\s*using\s+namespace\s+std\s*;/m.test(text) || /\bvector\s*</.test(text) || /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s*:/m.test(text)) return "cpp";
//     if (/^\s*#include\s*<(stdio|stdlib|string|stdbool)\.h>/m.test(text)) return "c";
//     if (/^\s*class\s+Solution\s*:/m.test(text) || /^\s*def\s+\w+\s*\([^\n]*\)\s*:/m.test(text) || /:\s*\n\s{2,}\w/m.test(text)) return "python3";
//     if (/\binterface\s+\w+|:\s*(string|number|boolean|unknown)\b|\btype\s+\w+\s*=/.test(text)) return "typescript";
//     if (/\b(const|let|var)\s+\w+\s*=|\bfunction\s+\w+\s*\(|console\.log\(/.test(text)) return "javascript";
//     if (/^\s*<\?php\b/i.test(text) || /\$this->/.test(text)) return "php";
//     if (/^\s*def\s+\w+\s*\(/m.test(text) || /^\s*puts\s+/m.test(text)) return "ruby";
//     if (/\bfun\s+main\s*\(|\bval\s+\w+\s*=/.test(text)) return "kotlin";
//     return "unknown";
//   }

//   function getLanguage(code) {
//     const selected = getLanguageFromSelector();
//     if (selected) {
//       return { language: selected, languageSource: "language-selector" };
//     }
//     const inferred = inferLanguageFromCode(code);
//     return {
//       language: inferred,
//       languageSource: inferred === "unknown" ? "unknown" : "code-heuristic"
//     };
//   }

//   async function detectSubmission() {
//     const problem = getProblem();
//     if (!problem || !getAcceptedResult()) return;

//     const code = getEditorCode();
//     if (!code.trim()) {
//       console.warn("[LeetLink] Accepted result detected, but editor code is empty.");
//       return;
//     }

//     const detectedLanguage = getLanguage(code);
//     const key = `${problem.slug}:${detectedLanguage.language}:${code}`;
//     if (key === lastAcceptedKey) return;

//     const submission = {
//       ...problem,
//       language: detectedLanguage.language,
//       languageSource: detectedLanguage.languageSource,
//       code,
//       detectedAt: new Date().toISOString(),
//       source: "visible-editor"
//     };

//     try {
//       const response = await chrome.runtime.sendMessage({
//         type: "LEETCODE_ACCEPTED",
//         submission
//       });
//       if (response?.ok) lastAcceptedKey = key;
//       console.info("[LeetLink] Accepted submission detected:", {
//         slug: submission.slug,
//         language: submission.language,
//         languageSource: submission.languageSource,
//         saved: response?.ok === true
//       });
//     } catch (error) {
//       console.error("[LeetLink] Could not send accepted submission:", error);
//     }
//   }

//   function scheduleDetection() {
//     clearTimeout(observerTimer);
//     observerTimer = setTimeout(detectSubmission, 450);
//   }

//   const observer = new MutationObserver(scheduleDetection);
//   observer.observe(document.documentElement, {
//     childList: true,
//     subtree: true,
//     characterData: true
//   });

//   scheduleDetection();
//   console.info("[LeetLink] Detector installed.");
// })();



// // (() => {
  
// //   chrome.runtime.sendMessage({
// //     type: "CONTENT_SCRIPT_READY",
// //     url: location.href
// //   }).then((response) => {
// //     console.info("[LeetCode Sync] Content script heartbeat:", response);
// //   }).catch((error) => {
// //     console.error("[LeetCode Sync] Heartbeat failed:", error);
// //   });

// //   if (window.__leetcodeGitHubSyncInstalled) return;
// //   window.__leetcodeGitHubSyncInstalled = true;

// //   let lastAcceptedKey = "";
// //   let observerTimer;

// //   function getProblem() {
// //     const match = location.pathname.match(
// //       /\/problems\/([^/]+)/
// //     );

// //     if (!match) return null;

// //     return {
// //       slug: match[1],
// //       title:
// //         document.querySelector('[data-cy="question-title"]')
// //           ?.innerText?.trim() ||
// //         document.title.replace(/\s*-\s*LeetCode.*$/i, "").trim(),
// //       url: location.origin + "/problems/" + match[1] + "/"
// //     };
// //   }

// //   function getAcceptedResult() {
// //     const result = document.querySelector(
// //       '[data-e2e-locator="console-result"]'
// //     );

// //     return result?.textContent?.trim() === "Accepted";
// //   }

// //   function getEditorCode() {
// //     const editor = document.querySelector(".monaco-editor");
// //     if (!editor) return "";

// //     return [...editor.querySelectorAll(".view-line")]
// //       .map(line => line.innerText)
// //       .join("\n")
// //       .replace(/\u00a0/g, " ")
// //       .replace(/\u200b/g, "");
// //   }

// //   async function detectSubmission() {
// //     const problem = getProblem();
// //     if (!problem || !getAcceptedResult()) return;

// //     const code = getEditorCode();

// //     if (!code.trim()) {
// //       console.warn(
// //         "[LeetCode GitHub Sync] Accepted result found, but editor code is empty."
// //       );
// //       return;
// //     }

// //     const key = `${problem.slug}:${code}`;

// //     if (key === lastAcceptedKey) return;
// //     lastAcceptedKey = key;

// //     const submission = {
// //       ...problem,
// //       language: "cpp",
// //       code,
// //       detectedAt: new Date().toISOString(),
// //       source: "visible-editor"
// //     };

// //     try {
// //       const response = await chrome.runtime.sendMessage({
// //         type: "LEETCODE_ACCEPTED",
// //         submission
// //       });

// //       console.info(
// //         "[LeetCode GitHub Sync] Detection response:",
// //         response
// //       );
// //     } catch (error) {
// //       console.error(
// //         "[LeetCode GitHub Sync] Could not send submission:",
// //         error
// //       );
// //     }
// //   }

// //   function scheduleDetection() {
// //     clearTimeout(observerTimer);
// //     observerTimer = setTimeout(detectSubmission, 400);
// //   }

// //   const observer = new MutationObserver(scheduleDetection);

// //   observer.observe(document.documentElement, {
// //     childList: true,
// //     subtree: true,
// //     characterData: true
// //   });

// //   scheduleDetection();

// //   console.info("[LeetCode GitHub Sync] Detector installed.");
// // })();
(() => {
  if (window.__leetLinkDetectorInstalled) return;
  window.__leetLinkDetectorInstalled = true;

  chrome.runtime.sendMessage({
    type: "CONTENT_SCRIPT_READY",
    url: location.href
  }).catch((error) => {
    console.debug(
      "[LeetLink] Heartbeat unavailable:",
      error?.message || error
    );
  });

  let lastAcceptedKey = "";
  let acceptedSnapshotLocked = false;
  let observerTimer = null;

  const LANGUAGE_LABELS = new Map([
    ["c++", "cpp"],
    ["cpp", "cpp"],
    ["c plus plus", "cpp"],
    ["python", "python3"],
    ["python3", "python3"],
    ["python 3", "python3"],
    ["java", "java"],
    ["javascript", "javascript"],
    ["js", "javascript"],
    ["typescript", "typescript"],
    ["ts", "typescript"],
    ["c", "c"],
    ["c#", "csharp"],
    ["c sharp", "csharp"],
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
    ["mysql", "mysql"],
    ["sql", "mysql"],
    ["mssql", "mysql"],
    ["ms sql server", "mysql"],
    ["oracle", "mysql"]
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

  // Use LeetCode's original console-result selector.
  // null means no result panel is present.
  function getAcceptedResultState() {
    const result = document.querySelector(
      '[data-e2e-locator="console-result"]'
    );

    if (!result) return null;

    return result.textContent?.trim() === "Accepted";
  }

  // Preserve the earlier extraction method that was working for you.
  function getEditorCode() {
    const editor = document.querySelector(".monaco-editor");
    if (!editor) return "";

    return [...editor.querySelectorAll(".view-line")]
      .map((line) => line.innerText)
      .join("\n")
      .replace(/\u00a0/g, " ")
      .replace(/\u200b/g, "");
  }

  function normalizeLanguageLabel(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/^language\s*:?\s*/i, "")
      .trim()
      .toLowerCase();
  }

  function languageFromLabel(label) {
    return LANGUAGE_LABELS.get(
      normalizeLanguageLabel(label)
    ) || null;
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
        const language = languageFromLabel(
          node.innerText || node.textContent
        );

        if (language) return language;
      }
    }

    // Fallback: check visible buttons for an exact language label.
    for (const button of document.querySelectorAll("button")) {
      if (button.getClientRects().length === 0) continue;

      const language = languageFromLabel(
        button.innerText || button.textContent
      );

      if (language) return language;
    }

    return null;
  }

  function inferLanguageFromCode(code) {
    const text = String(code || "").trim();

    if (!text) return "unknown";

    if (
      /^\s*(SELECT|WITH)\b/i.test(text) &&
      /\b(FROM|JOIN)\b/i.test(text)
    ) {
      return "mysql";
    }

    if (
      /\bfunc\s+\w+\s*\([^)]*\)\s*->/.test(text) ||
      /^\s*import\s+Foundation\b/m.test(text)
    ) {
      return "swift";
    }

    if (
      /^\s*package\s+main\b/m.test(text) ||
      /^\s*func\s+\w+\s*\(/m.test(text)
    ) {
      return "golang";
    }

    if (
      /\bimpl\s+Solution\b|\bfn\s+main\s*\(/m.test(text)
    ) {
      return "rust";
    }

    if (
      /^\s*using\s+System\s*;/m.test(text) ||
      /\bnamespace\s+[\w.]+\s*\{/.test(text)
    ) {
      return "csharp";
    }

    if (
      /^\s*public\s+class\s+\w+/m.test(text) ||
      /\bSystem\.out\.print/.test(text) ||
      /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s+(static\s+)?(int|String|boolean|char|long|double|float|void|List|ArrayList|TreeNode|ListNode)\b/.test(text)
    ) {
      return "java";
    }

    if (
      /^\s*#include\s*<bits\/stdc\+\+\.h>/m.test(text) ||
      /^\s*using\s+namespace\s+std\s*;/m.test(text) ||
      /\bvector\s*</.test(text) ||
      /\bclass\s+Solution\s*\{[\s\S]*?\bpublic\s*:/.test(text)
    ) {
      return "cpp";
    }

    if (
      /^\s*#include\s*<(stdio|stdlib|string|stdbool)\.h>/m.test(text)
    ) {
      return "c";
    }

    if (
      /^\s*class\s+Solution\s*:/m.test(text) ||
      /^\s*def\s+\w+\s*\([^\n]*\)\s*:/m.test(text) ||
      /:\s*\n\s{2,}\w/m.test(text)
    ) {
      return "python3";
    }

    if (
      /\binterface\s+\w+|:\s*(string|number|boolean|unknown)\b|\btype\s+\w+\s*=/.test(text)
    ) {
      return "typescript";
    }

    if (
      /\b(const|let|var)\s+\w+\s*=|\bfunction\s+\w+\s*\(|console\.log\(/.test(text)
    ) {
      return "javascript";
    }

    if (
      /^\s*<\?php\b/i.test(text) ||
      /\$this->/.test(text)
    ) {
      return "php";
    }

    if (
      /^\s*def\s+\w+\s*\(/m.test(text) ||
      /^\s*puts\s+/m.test(text)
    ) {
      return "ruby";
    }

    if (
      /\bfun\s+main\s*\(|\bval\s+\w+\s*=/.test(text)
    ) {
      return "kotlin";
    }

    return "unknown";
  }

  function getLanguage(code) {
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
      languageSource:
        inferred === "unknown"
          ? "unknown"
          : "code-heuristic"
    };
  }

  async function detectSubmission() {
    const problem = getProblem();
    if (!problem) return;

    const acceptedState = getAcceptedResultState();

    // A non-Accepted result allows the next submission to be captured.
    // Editing the code while the old Accepted result remains visible
    // does not unlock or replace the captured snapshot.
    if (acceptedState === false) {
      acceptedSnapshotLocked = false;
      lastAcceptedKey = "";
      return;
    }

    if (acceptedState !== true || acceptedSnapshotLocked) {
      return;
    }

    const code = getEditorCode();

    if (!code.trim()) {
      console.warn(
        "[LeetLink] Accepted result detected, but editor code is empty."
      );
      return;
    }

    const detectedLanguage = getLanguage(code);

    const key =
      `${problem.slug}:${detectedLanguage.language}:${code}`;

    if (key === lastAcceptedKey) {
      acceptedSnapshotLocked = true;
      return;
    }

    const submission = {
      ...problem,
      language: detectedLanguage.language,
      languageSource: detectedLanguage.languageSource,
      code,
      detectedAt: new Date().toISOString(),
      source: "visible-editor"
    };

    // Lock before awaiting storage so subsequent mutations cannot
    // replace this captured snapshot while Accepted remains visible.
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
      }

      console.info("[LeetLink] Accepted snapshot capture:", {
        slug: submission.slug,
        language: submission.language,
        languageSource: submission.languageSource,
        saved: response?.ok === true
      });
    } catch (error) {
      acceptedSnapshotLocked = false;
      lastAcceptedKey = "";

      console.error(
        "[LeetLink] Could not save accepted snapshot:",
        error
      );
    }
  }

  function scheduleDetection() {
    clearTimeout(observerTimer);
    observerTimer = setTimeout(detectSubmission, 450);
  }

  const observer = new MutationObserver(() => {
    // Re-arm only when LeetCode displays a non-Accepted result.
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

  console.info("[LeetLink] Detector installed.");
})();