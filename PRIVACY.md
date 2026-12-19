# LeetLink Privacy Policy

**Last updated:** December 15, 2026

## Summary

LeetLink detects your visible editor code after an accepted LeetCode submission, stores a pending preview locally in Chrome extension storage, and sends code to the GitHub repository you select only after you explicitly confirm a push. GitHub OAuth tokens and GitHub App credentials stay on the LeetLink Cloudflare Worker and are never embedded in the extension source code.

## Information processed

- **Problem details and code:** Problem title, URL/slug, difficulty-based default path, selected or inferred language, and visible Monaco editor code are saved locally in `chrome.storage.local` for review. Because the extension reads the visible editor at detection time, the snapshot may differ if you edit the code afterward.
- **GitHub account and installation data:** When you install and authorize the LeetLink GitHub App, the Worker verifies your GitHub App installation ID and processes your GitHub user profile (`login`, `id`, `name`, `avatar_url`, `html_url`) along with a user-to-server OAuth access token (and optional refresh token) to list repositories granted to the installation, check destination paths, and commit files under your GitHub account after confirmation.
- **Session data:** The extension stores a random 256-bit session identifier locally. The Worker stores a SHA-256 hash of that identifier as the Cloudflare KV key and retains the linked installation ID, minimal user display profile, and OAuth tokens for up to **30 days** without a refresh (or until disconnected/revoked). When GitHub issues expiring user tokens, access tokens expire after 8 hours and refresh tokens are typically valid for 6 months; the Worker refreshes active sessions automatically when needed.
- **Abuse prevention:** Cloudflare rate limiting is enforced on authentication, API, and push endpoints. Rate limiting uses the source IP supplied by Cloudflare (`CF-Connecting-IP`) and, when authenticated, the session identifier. Cloudflare may process request metadata as part of operating the Workers platform.

## How data is used

Data is used solely to:
- Display your accepted LeetCode solution in the extension popup for manual review.
- Authenticate your GitHub App installation and list repositories you granted LeetLink access to.
- Check whether the target file already exists on the repository's default branch.
- Create or update the chosen file under your GitHub account when you confirm a push.
- Throttle excessive requests and protect the Worker from abuse.

## Data destinations

Authentication and repository requests are routed through the LeetLink Cloudflare Worker (`leetcode-sync-api.leetlink.workers.dev`) and stored in Cloudflare KV for session management. When you confirm a push, the reviewed code, file path, and commit message are sent to GitHub via the GitHub REST API. GitHub's own privacy policy and retention rules govern commits and files stored in your repositories.

## Retention and controls

- Pending previews remain in `chrome.storage.local` until replaced by a newer submission or cleared by removing the extension or clearing extension storage.
- Worker sessions expire after 30 days without a refresh (with 8-hour access tokens and 6-month refresh tokens when expiring tokens are enabled).
- Clicking **Disconnect** in the popup deletes the Worker KV session and requests revocation of the GitHub user OAuth access token (`DELETE /applications/{client_id}/token`). Existing GitHub commits are not deleted.
- To remove repository access completely, uninstall the **leetlinks** GitHub App under **GitHub Settings → Applications → Installed GitHub Apps**.

## No sale or advertising

LeetLink does not sell personal data, serve advertisements, or collect advertising/behavioral analytics. Never place passwords, API keys, or other secrets inside solution code or commit messages.

## Contact

For questions, bug reports, or privacy requests, please open an issue on the [LeetLink GitHub repository](https://github.com/Aryanuo/LeetLink/issues).
