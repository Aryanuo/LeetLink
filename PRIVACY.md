# LeetLink Privacy Policy

**Last updated:** October 26, 2026

## Summary

LeetLink detects visible editor code after an accepted LeetCode result, stores a pending preview locally in Chrome extension storage, and sends code to the GitHub repository you select only after you confirm a push. The GitHub access token stays on the LeetLink Cloudflare Worker and is not embedded in the extension source code.

## Information processed

- **Problem details and code:** problem title, URL/slug, selected or inferred language, and visible editor text are saved locally for review. The visible editor text may not be identical to the historical accepted submission snapshot.
- **GitHub account data:** the Worker processes your GitHub username and access token to list repositories and publish a file after confirmation.
- **Session data:** the extension stores a random session identifier. The Worker stores a hashed form of the identifier as a KV key and keeps the associated access token, optional refresh token, and minimal account display data in a session that expires after seven days without a refresh. When GitHub issues expiring tokens, the access token expires after eight hours and the refresh token is typically valid for six months; the Worker rotates tokens when needed, and revocation removes the session sooner.
- **Abuse prevention:** Cloudflare rate limiting is used. Pre-authorization rate limiting may use the source IP value supplied by Cloudflare. Cloudflare may process request metadata to provide its service.

## How data is used

Data is used to display a review preview, connect GitHub, list accessible repositories, and create or update the destination file after an explicit confirmation. The Worker also uses request throttling to reduce abuse.

## Data destinations

Authentication is handled by GitHub and the LeetLink Worker. Session state is stored using Cloudflare Workers and KV. When you confirm a push, the reviewed code and commit message are sent to GitHub through the GitHub API. GitHub's own policies and retention rules apply to commits and repository contents.

## Retention and controls

The preview remains in Chrome extension storage until replaced or removed. Worker sessions expire after seven days without a token refresh. When expiring tokens are issued, GitHub access tokens last eight hours and refresh tokens are typically valid for six months; refreshed credentials may renew the session while it is active. Use **Disconnect** to request session deletion and GitHub token revocation. If GitHub revocation cannot be confirmed, revoke LeetLink under GitHub Settings. Disconnecting does not delete existing GitHub commits.

## No sale or advertising

LeetLink is not designed to sell personal data, serve advertisements, or collect analytics for advertising. Never place passwords, tokens, or other secrets in solution code or commit messages.

## Security and release contact

The Worker keeps GitHub tokens server-side. Cloudflare's built-in rate limiting is approximate, not a strict global quota. Before release, the maintainer should provide a monitored security/support contact and host this policy at a stable public URL. Replace the contact placeholder with the project support email or a GitHub repository issue URL.

This is a project template, not legal advice. Review it against the actual deployed service before publishing.
