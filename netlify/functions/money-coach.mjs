const json = (statusCode, body) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  },
  body: JSON.stringify(body)
});

export async function handler(event) {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const supabaseUrl = process.env.SUPABASE_URL || "https://exbetrwdrbixcsytjice.supabase.co";
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_WbHuTI7l7GyIxWti79itsg_KGpuKCof";
  const geminiKey = process.env.GEMINI_API_KEY;
  const token = event.headers.authorization?.replace(/^Bearer\\s+/i, "");

  if (!supabaseKey || !geminiKey) {
    return json(503, { error: "The AI service is not fully configured yet. Please ask the site administrator to check the server environment variables." });
  }
  if (!token) return json(401, { error: "Please sign in to use MoneyMap Coach." });

  try {
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` }
    });
    if (!authResponse.ok) return json(401, { error: "Your session could not be verified. Please sign in again." });

    const body = JSON.parse(event.body || "{}");
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
    if (!question) return json(400, { error: "Please enter a question." });

    const raw = body.snapshot || {};
    const money = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(Number(value), 1000000000000)) : 0;
    const snapshot = {
      monthlyIncomeKobo: money(raw.income),
      monthlyExpensesKobo: money(raw.expenses),
      totalGoalSavingsKobo: money(raw.saved),
      goals: Array.isArray(raw.goals) ? raw.goals.slice(0, 20).map(goal => ({
        name: String(goal?.name || "Savings goal").slice(0, 80),
        targetKobo: money(goal?.target),
        savedKobo: money(goal?.saved)
      })) : []
    };

    const aiResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: "You are MoneyMap Coach, a friendly budgeting and savings education assistant for users in Nigeria. Use Nigerian naira (NGN). Give practical, kind, simple suggestions based only on the supplied snapshot. Never claim to be a licensed financial adviser, promise returns, recommend investments or loans, or ask for passwords, PINs, OTPs, bank details, or other secrets. Do not shame users. If information is missing, say so. Keep answers concise and easy to understand." }]
        },
        contents: [{ role: "user", parts: [{ text: `My MoneyMap summary (amounts are in kobo): ${JSON.stringify(snapshot)}\\nMy question: ${question}` }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 500 }
      })
    });

    if (!aiResponse.ok) {
      const errorData = await aiResponse.json().catch(() => ({}));
      console.error("Gemini request failed:", aiResponse.status, errorData?.error?.status || "unknown");
      return json(502, { error: "MoneyMap Coach is temporarily unavailable. Please try again in a little while." });
    }
    const aiData = await aiResponse.json();
    const answer = aiData.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!answer) return json(502, { error: "MoneyMap Coach did not return an answer. Please try again." });
    return json(200, { answer });
  } catch (error) {
    console.error("MoneyMap Coach error:", error?.message || "unknown");
    return json(500, { error: "Something went wrong while contacting MoneyMap Coach." });
  }
}
