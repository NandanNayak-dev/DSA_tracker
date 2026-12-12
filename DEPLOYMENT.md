# Shared tracker deployment

The browser app is static, so it cannot safely connect directly to MongoDB.
Deploy the API as a separate Node.js service and keep all database credentials
and signing secrets in that service's environment variables.

## 1. Secure MongoDB first

The MongoDB password previously shared in chat should be treated as exposed.
Rotate it in MongoDB Atlas before deployment, and use a database user restricted
to read/write access for this tracker database. Never put the connection string
in `api-config.js`, GitHub Pages settings, or committed source files.

## 2. Deploy the API

This repository includes a Render Blueprint in `render.yaml`. In Render, choose
**New > Blueprint**, select this repository, and review the service settings.
Render installs the Node version required by `package.json`, runs `npm ci` and
`npm start`, and checks `/api/health`.

During setup, set these environment variables in Render:

- `MONGODB_URI`: connection string containing the rotated database credential
- `JWT_SECRET`: a private random value of at least 32 characters
- `FRONTEND_ORIGIN`: exact GitHub Pages origin, such as
  `https://your-user.github.io` (no project path and no trailing slash)
- `PORT`: set automatically by most hosts; otherwise use `3000`

The Blueprint generates `JWT_SECRET` automatically and pre-fills the GitHub
Pages origin for this repository. Set `MONGODB_URI` using the URI shape in
`.env.example`, with the rotated database credentials. URL-encode special
characters in the password. Do not put this value in GitHub Pages or a
committed file.

The API health check is available at `/api/health`.

## 3. Point GitHub Pages at the API

Set `window.DSA_API_BASE_URL` in `api-config.js` to the deployed API's HTTPS
origin, with no trailing slash. This URL is public; do not put secrets there.
Commit and deploy that change to GitHub Pages after the API is ready.

## 4. Use the tracker

Enter a name and a password of at least 12 characters on the access screen.
The first use creates that name; later access requires the same password. Names
are unique, but passwords are not required to be globally unique. Each account
has its own progress. The session remains signed in for 12 hours or until logout.

The first new account created in a browser imports that browser's existing
local progress. To migrate your current progress, create your account from the
system where that progress is currently stored. Other people can create their
own accounts from the same access screen.
