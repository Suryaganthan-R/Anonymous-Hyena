# Anonymous Hyena

## OAuth setup

1. Create a Google OAuth client ID for a web application. Add `http://localhost:5173/auth/google/callback` as an authorized redirect URI.
2. Copy `.env.example` to `.env`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` for Google sign-in.
4. To enable GitHub account linking, create a GitHub OAuth App with callback URL `http://localhost:5173/auth/github/callback` and set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env`.
5. To enable approved-project organization synchronization, set `GITHUB_ORG` and a server-only `GITHUB_ORG_TOKEN` in `.env`. The token must belong to an organization member authorized to create repositories and write repository contents. Organization synchronization creates a public repository with a metadata README; it does not copy the submitted repository.
6. Optionally set `GITHUB_READ_TOKEN` to a token with no private repository access. Commit history and project date refreshes work without it, but GitHub then allows only 60 requests an hour.
7. Start the frontend and auth server together with `npm run dev`.

Users sign in to Anonymous Hyena with Google, then connect GitHub separately while signed in. Provider secrets and OAuth tokens stay server-side; GitHub account details are stored with the local application database. For deployment, replace `APP_URL` and register the matching HTTPS callback URLs with each provider.

## Frontend

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:


## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Contributions and Staff Access

Only signed-in users can see projects. Each project page draws the commit history of the repository's default branch, which the server reads from GitHub and caches for ten minutes.

Signed-in users can submit public GitHub repositories owned by their connected GitHub account. Submissions remain private to staff while pending and are listed to signed-in users only after approval. Review notes on approvals or rejections are delivered to the submitter in the navbar notifications. Staff can hide or restore approved projects without deleting them, or permanently delete an approved project.

Signed-in users can like a project and register interest in contributing with their name, email and GitHub profile link. Those details are sent only to the project's submitter, who gets a navbar notification and sees the list on the project page. Users can withdraw their interest.

### Pages, profiles and discovery

Project pages, profiles and **My projects** have their own addresses (`#/projects/…`, `#/people/…`, `#/my-projects`), and notifications open the page they are about. Submitters can edit or withdraw their projects; edits to a published project are public at once and notify staff. Owners can list the skills they need, which visitors can filter by, and mark interest requests as contacted or accepted. Signed-in users can view a contributor's profile, which shows their name, about text, skills, GitHub account and published projects, but no email address.

Project pages show stars, contributors, open issues and pull requests, languages and the README, read from GitHub and cached in the database for six hours.

Sign-in sessions are stored in the database for 30 days, so restarting the server does not sign anyone out.

### Email alerts (optional)

Set `SMTP_URL` and `MAIL_FROM` to email a project owner when someone is interested, and staff when a project is submitted. Without both, no email is sent. The same alert is sent at most once a day.

The server refreshes each published project's last push date every 15 minutes, which drives the **Most recent** sort and the **Updated** date. With `GITHUB_READ_TOKEN` it checks up to 100 projects each time; without it, 5, taking turns.

Signed-in users can edit their display name, contact email, and profile bio. The verified Google sign-in email is read-only.

User roles and submissions persist in SQLite at `server/data/anonymous-hyena.sqlite`; this file is excluded from Git. Back up that file when deploying with persistent storage. The server uses Node's built-in `node:sqlite` module and requires Node.js 22.5 or newer.
