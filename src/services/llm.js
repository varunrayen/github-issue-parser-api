export async function callLlm({ prompt, issuesContext }) {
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
