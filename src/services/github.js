function buildHeaders() {
  const headers = { "User-Agent": "github-issue-parse" };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

function parseLinkHeader(header) {
  if (!header) return {};
  const links = {};
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (match) {
      const url = match[1];
      const rel = match[2];
      links[rel] = url;
    }
  }
  return links;
}

export async function fetchAllOpenIssues(repo) {
  const pagination = (process.env.SCAN_PAGINATION || "rest").toLowerCase();
  if (pagination === "graphql") {
    return fetchAllOpenIssuesGraphql(repo);
  }

  const issues = [];
  let page = 1;
  const maxPagesRaw = process.env.SCAN_MAX_PAGES;
  const maxPages = maxPagesRaw ? Number(maxPagesRaw) : 0;
  if (maxPagesRaw !== undefined && (!Number.isFinite(maxPages) || maxPages <= 0)) {
    throw new Error("SCAN_MAX_PAGES must be a positive number when set.");
  }
  const state = process.env.SCAN_STATE || "open";

  while (true) {
    const url = new URL(`https://api.github.com/repos/${repo}/issues`);
    url.searchParams.set("state", state);
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, { headers: buildHeaders() });
    if (response.status === 422) {
      const body = await response.text();
      throw new Error(
        `GitHub API error 422: ${body} (pagination with page is not supported for this dataset; consider narrowing scope or switching strategies)`
      );
    }
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`GitHub API error ${response.status}: ${body}`);
    }

    const pageItems = await response.json();
    const filtered = pageItems.filter((item) => !item.pull_request);
    issues.push(...filtered);

    const links = parseLinkHeader(response.headers.get("link"));
    if (!links.next || pageItems.length < 100) {
      break;
    }
    if (maxPages > 0 && page >= maxPages) {
      break;
    }

    page += 1;
  }

  return issues;
}

async function fetchAllOpenIssuesGraphql(repo) {
  const [owner, name] = repo.split("/");
  if (!owner || !name) {
    throw new Error("repo must be in 'owner/name' format");
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is required for GraphQL pagination");
  }

  const issues = [];
  const state = (process.env.SCAN_STATE || "open").toUpperCase();
  const maxPagesRaw = process.env.SCAN_MAX_PAGES;
  const maxPages = maxPagesRaw ? Number(maxPagesRaw) : 0;
  if (maxPagesRaw !== undefined && (!Number.isFinite(maxPages) || maxPages <= 0)) {
    throw new Error("SCAN_MAX_PAGES must be a positive number when set.");
  }

  let cursor = null;
  let page = 0;

  while (true) {
    const response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "github-issue-parse",
      },
      body: JSON.stringify({
        query: `
          query($owner: String!, $name: String!, $after: String, $states: [IssueState!]) {
            repository(owner: $owner, name: $name) {
              issues(first: 100, after: $after, states: $states, orderBy: {field: CREATED_AT, direction: DESC}) {
                nodes {
                  id
                  title
                  body
                  url
                  createdAt
                }
                pageInfo {
                  hasNextPage
                  endCursor
                }
              }
            }
          }
        `,
        variables: {
          owner,
          name,
          after: cursor,
          states: [state],
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`GitHub GraphQL error ${response.status}: ${body}`);
    }

    const data = await response.json();
    if (data.errors?.length) {
      throw new Error(`GitHub GraphQL error: ${data.errors[0].message}`);
    }

    const nodes = data?.data?.repository?.issues?.nodes || [];
    for (const node of nodes) {
      issues.push({
        id: node.id,
        title: node.title,
        body: node.body,
        html_url: node.url,
        created_at: node.createdAt,
      });
    }

    page += 1;
    const pageInfo = data?.data?.repository?.issues?.pageInfo;
    if (!pageInfo?.hasNextPage) {
      break;
    }
    if (maxPages > 0 && page >= maxPages) {
      break;
    }
    cursor = pageInfo.endCursor;
  }

  return issues;
}
