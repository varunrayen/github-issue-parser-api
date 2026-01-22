const DEFAULT_MAX_CONTEXT_CHARS = 12000;

export function buildIssuesContext(issues, maxChars = DEFAULT_MAX_CONTEXT_CHARS) {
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
