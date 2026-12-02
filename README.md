# Numero Ventures Ltd. — Property Sales & CRM

A real estate marketing and sales platform built with React, Vite, Hono, and SQLite.

## Run locally

Requirements: Node.js 24 or newer.

```sh
npm ci
npm run dev
```

The Vite website runs at `http://localhost:8080`; Vite proxies `/api` to the Hono server on port `8787`. SQLite data, uploaded files, and the generated local test credentials are stored under `server/data/`, which is excluded from git.

On first development startup, the API creates a test administrator and a sales agent with randomly generated passwords. It prints the credentials once and saves them in `server/data/test-accounts.local.json`. Keep that file private. Change a password through the profile screen before using the accounts beyond local development.

## Optional integrations

Copy `.env.example` to `.env` to configure optional integrations:

- `MAPBOX_TOKEN` enables the location map.
- `OPENAI_API_KEY` enables the chat assistant and property description helper.
- `OPENAI_MODEL` optionally chooses the OpenAI chat model.

The core API and local database do not need external credentials.

## Data and deployment

The Hono API uses Node's built-in SQLite support and stores uploads on local disk. Production deployment needs a persistent volume for `server/data/` and a Node.js host that runs `node server/index.mjs`; a static-only host cannot run the API. Back up the database and upload directory together.
