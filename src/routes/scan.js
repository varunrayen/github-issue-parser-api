import { Router } from "express";
import { openDb } from "../db.js";
import { fetchAllOpenIssues } from "../services/github.js";

const router = Router();

router.post("/scan", async (req, res) => {
  console.log("[scan] request received");
  try {
    const repo = req.body?.repo;
    if (!repo || typeof repo !== "string" || !repo.includes("/")) {
      return res.status(400).json({ error: "repo must be in 'owner/name' format" });
    }

    console.log("[scan] fetching issues", { repo });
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

    console.log("[scan] cached issues", { repo, count: issues.length });
    return res.json({
      repo,
      issues_fetched: issues.length,
      cached_successfully: true,
    });
  } catch (err) {
    console.error("[scan] request failed", err);
    return res.status(500).json({
      error: "scan_failed",
      message: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
