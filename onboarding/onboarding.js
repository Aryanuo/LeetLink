// const API_BASE = "https://leetcode-sync-api.leetlink.workers.dev";
// const connectButton = document.getElementById("connectButton");
// const checkButton = document.getElementById("checkButton");
// const statusNode = document.getElementById("status");

// async function apiRequest(path) {
//   const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
//   const data = await response.json().catch(() => ({}));
//   if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
//   return data;
// }

// async function checkConnection() {
//   const stored = await chrome.storage.local.get(["githubConfig"]);
//   const config = stored.githubConfig;
//   if (!config?.sessionId) {
//     statusNode.textContent = "GitHub is not connected yet. Connect an account to continue.";
//     return;
//   }

//   statusNode.textContent = "Checking the GitHub connection...";
//   try {
//     const result = await apiRequest(`/oauth/status?sessionId=${encodeURIComponent(config.sessionId)}`);
//     if (result.connected) {
//       const currentSessionId = config.sessionId;
//       const previousSessionId = config.previousSessionId;
//       await chrome.storage.local.set({
//         githubConfig: { sessionId: currentSessionId, connected: true, user: result.user || null }
//       });
//       if (previousSessionId && previousSessionId !== currentSessionId) {
//         await fetch(`${API_BASE}/oauth/revoke`, {
//           method: "POST",
//           headers: { "Content-Type": "application/json" },
//           body: JSON.stringify({ sessionId: previousSessionId }),
//           cache: "no-store"
//         }).catch(() => {});
//       }
//       statusNode.textContent = `Connected as ${result.user?.login || "your GitHub account"}. Open LeetCode and submit a solution to begin.`;
//       connectButton.textContent = "Reconnect GitHub";
//       return;
//     }

//     const age = Date.now() - Number(config.authStartedAt || 0);
//     if (config.authStartedAt && age < 10 * 60 * 1000) {
//       statusNode.textContent = "Authorization is still pending. Finish the GitHub tab, then choose Check connection.";
//       return;
//     }

//     if (config.previousSessionId) {
//       const previousStatus = await apiRequest(`/oauth/status?sessionId=${encodeURIComponent(config.previousSessionId)}`).catch(() => ({ connected: false }));
//       if (previousStatus.connected) {
//         await chrome.storage.local.set({
//           githubConfig: { sessionId: config.previousSessionId, connected: true, user: previousStatus.user || null }
//         });
//         statusNode.textContent = "Reconnect did not finish. Your previous GitHub session is still active.";
//         connectButton.textContent = "Reconnect GitHub";
//         return;
//       }
//     }

//     await chrome.storage.local.remove(["githubConfig", "selectedRepo"]);
//     statusNode.textContent = "No active GitHub session was found. Connect again from here or from the extension popup.";
//     connectButton.textContent = "Connect GitHub";
//   } catch (error) {
//     statusNode.textContent = `Could not check the connection: ${error.message}`;
//   }
// }

// async function connectGithub() {
//   connectButton.disabled = true;
//   statusNode.textContent = "Opening GitHub authorization...";
//   try {
//     const result = await apiRequest("/oauth/start");
//     if (!result.authUrl || !result.sessionId) throw new Error("The Worker did not return the authorization details.");
//     const saved = await chrome.storage.local.get(["githubConfig"]);
//     const oldConfig = saved.githubConfig;
//     await chrome.storage.local.set({
//       githubConfig: {
//         sessionId: result.sessionId,
//         connected: false,
//         user: null,
//         authStartedAt: Date.now(),
//         previousSessionId: oldConfig?.connected ? oldConfig.sessionId : oldConfig?.previousSessionId || null
//       }
//     });
//     await chrome.tabs.create({ url: result.authUrl });
//     statusNode.textContent = "Finish authorization in the new tab. Return here and choose Check connection.";
//   } catch (error) {
//     statusNode.textContent = `Could not start GitHub sign-in: ${error.message}`;
//   } finally {
//     connectButton.disabled = false;
//   }
// }

// connectButton.addEventListener("click", connectGithub);
// checkButton.addEventListener("click", checkConnection);
// window.addEventListener("focus", checkConnection);
// checkConnection();


const API_BASE = "https://leetcode-sync-api.leetlink.workers.dev";
const connectButton = document.getElementById("connectButton");
const checkButton = document.getElementById("checkButton");
const statusNode = document.getElementById("status");

async function apiRequest(path, options = {}, sessionId = "") {
  const headers = { ...(options.headers || {}) };
  if (sessionId) headers.Authorization = `Bearer ${sessionId}`;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

async function checkConnection() {
  const stored = await chrome.storage.local.get(["githubConfig"]);
  const config = stored.githubConfig;
  if (!config?.sessionId) {
    statusNode.textContent = "Not connected yet. Click Connect GitHub to install LeetLink and choose which repositories it can access.";
    return;
  }

  statusNode.textContent = "Checking your GitHub installation...";
  try {
    const result = await apiRequest("/install/status", {}, config.sessionId);
    if (result.connected) {
      const user = result.account?.login || result.user?.login || "your GitHub account";
      await chrome.storage.local.set({
        githubConfig: {
          ...config,
          connected: true,
          user: result.account || result.user || config.user,
          authMethod: "github-app-installation"
        }
      });
      statusNode.textContent = `LeetLink is connected to ${user}. Open a LeetCode problem, submit a solution, and review it before publishing.`;
      connectButton.textContent = "Reconfigure GitHub access";
    } else {
      await chrome.storage.local.remove(["githubConfig", "selectedRepo"]);
      statusNode.textContent = "The GitHub installation is unavailable or the session expired. Connect again to continue.";
      connectButton.textContent = "Connect GitHub";
    }
  } catch (error) {
    statusNode.textContent = `Could not check GitHub: ${error.message}`;
  }
}

async function connectGithub() {
  connectButton.disabled = true;
  statusNode.textContent = "Opening GitHub. Choose the account and repositories for LeetLink.";
  try {
    const result = await chrome.runtime.sendMessage({ type: "GITHUB_INSTALL_FLOW" });
    if (!result?.ok) throw new Error(result?.error || "GitHub installation did not complete.");
    statusNode.textContent = `Connected to ${result.account?.login || "GitHub"}. Return to LeetCode and start solving.`;
    connectButton.textContent = "Reconfigure GitHub access";
  } catch (error) {
    statusNode.textContent = `Could not connect GitHub: ${error.message}`;
  } finally {
    connectButton.disabled = false;
  }
}

connectButton.addEventListener("click", connectGithub);
checkButton.addEventListener("click", checkConnection);
window.addEventListener("focus", checkConnection);
checkConnection();
