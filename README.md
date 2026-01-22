# GitHub Issue Parse

A simple Node.js service to scan and analyze GitHub issues with an LLM.

## Setup

```bash
npm install
cp example.env .env
```

Fill in `.env` values, at minimum:
- `GITHUB_TOKEN` (required for GraphQL pagination)
- `LLM_API_KEY` / `LLM_MODEL`

## Run

```bash
npm start
```

Or with nodemon:

```bash
npm run dev
```

## Endpoints

### POST /scan

Request:

```json
{
  "repo": "owner/repository-name"
}
```

Response:

```json
{
  "repo": "owner/repository-name",
  "issues_fetched": 42,
  "cached_successfully": true
}
```

### POST /analyze

Request:

```json
{
  "repo": "owner/repository-name",
  "prompt": "Find themes across recent issues and recommend what to fix first"
}
```

Response:

```json
{
  "analysis": "<LLM-generated markdown text>"
}
```

## Postman Collection

A Postman collection is available at `docs/GitHub Issue Parse API.postman_collection.json`.

## Storage Choice (SQLite)

We use SQLite instead of in-memory storage or flat JSON files because it provides:
- Durability across restarts (in-memory would be wiped).
- Simple querying and indexing (hard with JSON files).
- Single-file local storage without an external database server.

## Config/Environment Variable

- `GITHUB_TOKEN`: GitHub API token (required for GraphQL pagination)
- `SCAN_PAGINATION`: `rest` (default) or `graphql`
- `SCAN_STATE`: `open` (default) or `all`
- `SCAN_MAX_PAGES`: 0 = unlimited
- `LLM_API_KEY`: LLM provider key
- `LLM_MODEL`: model name
- `LLM_API_URL`: override chat completions URL
- `LLM_MAX_CONTEXT_CHARS`: max issue context size
- `LLM_MAX_PROMPT_CHARS`: max prompt size
- `PORT`: server port


Prompt used for analysis:
- What are the most common types of issues in this repository?
- Find themes across recent issues and recommend what to fix first
- What are the most important issues to fix next?

