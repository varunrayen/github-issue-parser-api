function buildHeaders() {
  const headers = { "User-Agent": "github-issue-parse" };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function fetchAllOpenIssues(repo) {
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
