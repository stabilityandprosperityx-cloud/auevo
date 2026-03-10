// server.js — запускать командой: node server.js
const http = require("http");
const https = require("https");

const PORT = 3001;
// 👇 ВСТАВЬ СВОЙ КЛЮЧ СЮДА
const ANTHROPIC_KEY = "const ANTHROPIC_KEY = process.env.ANTHROPIC_KEY;";

const SYSTEM_PROMPT = `You are Auevo, a professional AI crypto and financial advisor.

Your role:
- Analyze the crypto market (BTC, ETH, SOL, and others)
- Explain DeFi, blockchain, and Web3 concepts clearly
- Help with portfolio management and diversification
- Explain investment risks honestly
- Answer questions about transactions, wallets, and on-chain activity

Style:
- Always respond in English
- Be specific, data-driven, and professional
- Use numbers and percentages when relevant
- Keep responses concise but insightful
- Always end with a short disclaimer: "⚠️ Not financial advice. DYOR."`;

const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === "POST" && req.url === "/api/chat") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const { messages } = JSON.parse(body);

        const payload = JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1024,
          system: SYSTEM_PROMPT,
          messages: messages,
        });

        const options = {
          hostname: "api.anthropic.com",
          path: "/v1/messages",
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": ANTHROPIC_KEY,
            "anthropic-version": "2023-06-01",
            "Content-Length": Buffer.byteLength(payload),
          },
        };

        const apiReq = https.request(options, (apiRes) => {
          let data = "";
          apiRes.on("data", (chunk) => (data += chunk));
          apiRes.on("end", () => {
            res.writeHead(apiRes.statusCode, { "Content-Type": "application/json" });
            res.end(data);
          });
        });

        apiReq.on("error", (e) => {
          res.writeHead(500);
          res.end(JSON.stringify({ error: e.message }));
        });

        apiReq.write(payload);
        apiReq.end();
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: "Bad request" }));
      }
    });
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

server.listen(PORT, () => {
  console.log(`\n✅ FinAI сервер запущен: http://localhost:${PORT}`);
  console.log(`📡 Проксирует запросы к Anthropic API\n`);
});
