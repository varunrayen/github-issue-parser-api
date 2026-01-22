import { Router } from "express";
import { openDb } from "../db.js";
import { callLlm } from "../services/llm.js";
import { buildIssuesContext } from "../utils/issues.js";

const router = Router();

router.post("/analyze", async (req, res) => {
  console.log("[analyze] request received");
  try {
    const repo = req.body?.repo;
    const prompt = req.body?.prompt;

    if (!repo || typeof repo !== "string" || !repo.includes("/")) {
      return res.status(400).json({ error: "repo must be in 'owner/name' format" });
    }
    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "prompt is required" });
    }

    const db = await openDb();
    const issues = await db.all(
      `
      SELECT id, title, body, html_url, created_at
      FROM issues
      WHERE repo = ?
      ORDER BY datetime(created_at) DESC
      `,
      repo
    );
    await db.close();

    if (!issues || issues.length === 0) {
      return res.status(404).json({
        error: "no_cached_issues",
        message: "No cached issues found. Run /scan first.",
      });
    }

    const maxCharsRaw = process.env.LLM_MAX_CONTEXT_CHARS;
    const maxChars = Number(maxCharsRaw);
    if (maxCharsRaw !== undefined && (!Number.isFinite(maxChars) || maxChars <= 0)) {
      return res.status(500).json({
        error: "invalid_config",
        message: "LLM_MAX_CONTEXT_CHARS must be a positive number.",
      });
    }

    const { context, included } =
      Number.isFinite(maxChars) && maxChars > 0
        ? buildIssuesContext(issues, maxChars)
        : buildIssuesContext(issues);

    if (included === 0) {
      return res.status(400).json({
        error: "context_limit_too_small",
        message: "Context limit too small to include any issues.",
      });
    }

    console.log("[analyze] calling LLM");
    const analysis = await callLlm({ prompt, issuesContext: context });

    console.log("[analyze] request completed");
    return res.json({
      analysis,
    });
  } catch (err) {
    console.error("[analyze] request failed", err);
    return res.status(500).json({
      error: "analysis_failed",
      message: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
