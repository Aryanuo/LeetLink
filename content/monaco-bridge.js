
(() => {
  if (window.__leetLinkMonacoBridgeInstalled) return;
  window.__leetLinkMonacoBridgeInstalled = true;

  const REQUEST_SOURCE = "LEETLINK_CONTENT";
  const RESPONSE_SOURCE = "LEETLINK_MONACO_BRIDGE";

  const REQUEST_TYPE = "GET_MONACO_SNAPSHOT";
  const RESPONSE_TYPE = "MONACO_SNAPSHOT_RESULT";

  function findCodeEditor() {
    const monacoApi = window.monaco?.editor;

    if (!monacoApi || typeof monacoApi.getEditors !== "function") {
      return null;
    }

    const editors = monacoApi.getEditors();

    if (!Array.isArray(editors) && !editors?.length) {
      return null;
    }

    const candidates = [];

    for (const editor of editors) {
      try {
        const model = editor.getModel?.();
        const domNode = editor.getDomNode?.();

        if (!model || !domNode || !domNode.isConnected) {
          continue;
        }

        const rect = domNode.getBoundingClientRect();

        if (rect.width <= 0 || rect.height <= 0) {
          continue;
        }

        const code = model.getValue();

        if (typeof code !== "string" || !code.trim()) {
          continue;
        }

        // Prefer the largest visible editor.
        // This normally identifies LeetCode's main solution editor
        // rather than a smaller testcase editor.
        const area = rect.width * rect.height;

        candidates.push({
          editor,
          model,
          code,
          languageId: model.getLanguageId?.() || "unknown",
          lineCount: model.getLineCount?.() || code.split("\n").length,
          area
        });
      } catch (error) {
        console.debug("[LeetLink Bridge] Skipping editor:", error);
      }
    }

    candidates.sort((a, b) => b.area - a.area);

    return candidates[0] || null;
  }

  function sendResponse(requestId, payload) {
    window.postMessage({
      source: RESPONSE_SOURCE,
      type: RESPONSE_TYPE,
      requestId,
      ...payload
    }, window.location.origin);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;

    const data = event.data;

    if (
      !data ||
      data.source !== REQUEST_SOURCE ||
      data.type !== REQUEST_TYPE ||
      typeof data.requestId !== "string"
    ) {
      return;
    }

    try {
      const result = findCodeEditor();

      if (!result) {
        sendResponse(data.requestId, {
          ok: false,
          error:
            "Monaco editor model not found. The editor API may not be exposed yet."
        });
        return;
      }

      if (result.code.length > 1000000) {
        sendResponse(data.requestId, {
          ok: false,
          error: "Solution exceeds the 1 MB capture limit."
        });
        return;
      }

      sendResponse(data.requestId, {
        ok: true,
        code: result.code,
        languageId: result.languageId,
        lineCount: result.lineCount
      });

      console.info("[LeetLink Bridge] Full editor model captured:", {
        lines: result.lineCount,
        characters: result.code.length,
        language: result.languageId
      });

    } catch (error) {
      console.error("[LeetLink Bridge] Capture failed:", error);

      sendResponse(data.requestId, {
        ok: false,
        error: error.message || "Could not read Monaco editor."
      });
    }
  });

  console.info("[LeetLink Bridge] Installed in page context.");
})();
