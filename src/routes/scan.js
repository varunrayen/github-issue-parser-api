import { Router } from "express";
import { openDb } from "../db.js";

const router = Router();

function buildHeaders() {
  const headers = { "User-Agent": "github-issue-parse" };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchAllOpenIssues(repo) {
  const issues = [];
  let page = 1;

  while (true) {
    const url = new URL(`https://api.github.com/repos/${repo}/issues`);
    url.searchParams.set("state", "open");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, { headers: buildHeaders() });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`GitHub API error ${response.status}: ${body}`);
    }

    const pageItems = await response.json();
    const filtered = pageItems.filter((item) => !item.pull_request);
    issues.push(...filtered);

    if (pageItems.length < 100) {
      break;
    }

    page += 1;
  }

  return issues;
}

router.post("/scan", async (req, res) => {
  try {
    const repo = req.body?.repo;
    if (!repo || typeof repo !== "string" || !repo.includes("/")) {
      return res.status(400).json({ error: "repo must be in 'owner/name' format" });
    }

    const db = await openDb();
    const issues = await fetchAllOpenIssues(repo);
    const fetchedAt = new Date().toISOString();

    const insert = await db.prepare(`
      INSERT OR REPLACE INTO issues (
        repo,
        id,
        title,
        body,
        html_url,
        created_at,
        fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?);
    `);

    try {
      for (const issue of issues) {
        await insert.run(
          repo,
          issue.id,
          issue.title,
          issue.body ?? null,
          issue.html_url,
          issue.created_at,
          fetchedAt
        );
      }
    } finally {
      await insert.finalize();
      await db.close();
    }

    return res.json({
      repo,
      issues_fetched: issues.length,
      cached_successfully: true,
    });
  } catch (err) {
    return res.status(500).json({
      error: "scan_failed",
      message: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
