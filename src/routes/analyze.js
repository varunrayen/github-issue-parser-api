import { Router } from "express";
import { openDb } from "../db.js";

const router = Router();

const DEFAULT_MAX_CONTEXT_CHARS = 12000;

function buildIssuesContext(issues, maxChars) {
  const lines = [];
  let used = 0;
  let included = 0;

  for (const issue of issues) {
    const entry = [
      `ID: ${issue.id}`,
      `Title: ${issue.title}`,
      `Created: ${issue.created_at}`,
      `URL: ${issue.html_url}`,
      `Body: ${issue.body ?? ""}`,
      "----",
    ].join("\n");

    if (used + entry.length > maxChars) {
      break;
    }

    lines.push(entry);
    used += entry.length;
    included += 1;
  }

  return { context: lines.join("\n"), included };
}

async function callLlm({ prompt, issuesContext }) {
  const apiUrl = process.env.LLM_API_URL || "https://api.openai.com/v1/chat/completions";
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  const model = process.env.LLM_MODEL;

  if (!apiKey) {
    throw new Error("Missing LLM_API_KEY (or OPENAI_API_KEY) environment variable");
  }
  if (!model) {
    throw new Error("Missing LLM_MODEL environment variable");
  }

  const payload = {
    model,
    messages: [
      {
        role: "system",
        content:
          "You analyze GitHub issues for themes, priorities, and recommendations. Return the response in Markdown. Be concise but specific.",
      },
      {
        role: "user",
        content: [
          "User prompt:",
          prompt,
          "",
          "Issues:",
          issuesContext,
        ].join("\n"),
      },
    ],
    temperature: 0.2,
  };

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`LLM API error ${response.status}: ${body}`);
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("LLM API returned no content");
  }

  return text.trim();
}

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

    const maxChars = Number(process.env.LLM_MAX_CONTEXT_CHARS) || DEFAULT_MAX_CONTEXT_CHARS;
    const { context, included } = buildIssuesContext(issues, maxChars);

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
