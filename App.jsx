import { useState, useEffect, useRef, useCallback } from "react";
import { ethers } from "ethers";

function generateAddress() {
  const hex = "0123456789abcdef";
  let a = "0x";
  for (let i = 0; i < 40; i++) a += hex[Math.floor(Math.random() * 16)];
  return a;
}
function generateMnemonic() {
  const words = ["apple","river","stone","forest","tiger","ocean","silver","flame",
    "thunder","crystal","shadow","mirror","castle","dragon","phoenix","storm",
    "golden","ancient","wisdom","spirit","journey","horizon","stellar","cosmic"];
  const picked = [];
  while (picked.length < 12) {
    const w = words[Math.floor(Math.random() * words.length)];
    if (!picked.includes(w)) picked.push(w);
  }
  return picked.join(" ");
}
function shortenAddr(a) { return a.slice(0,6)+"···"+a.slice(-4); }

const COIN_META = [
  { sym:"BTC",  name:"Bitcoin",  icon:"₿", id:"bitcoin",     color:"#f7931a" },
  { sym:"ETH",  name:"Ethereum", icon:"Ξ", id:"ethereum",    color:"#4caf7d" },
  { sym:"SOL",  name:"Solana",   icon:"◎", id:"solana",      color:"#9945ff" },
  { sym:"BNB",  name:"BNB",      icon:"⬡", id:"binancecoin", color:"#f3ba2f" },
  { sym:"USDT", name:"Tether",   icon:"$", id:"tether",      color:"#00c850" },
];

async function fetchPrices() {
  const ids = COIN_META.map(c => c.id).join(",");
  const res = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`
  );
  const data = await res.json();
  return COIN_META.map(c => ({
    ...c,
    price:  data[c.id]?.usd || 0,
    change: parseFloat((data[c.id]?.usd_24h_change || 0).toFixed(2)),
  }));
}

const PORTFOLIO = [
  { sym:"ETH",  amount:1.24 },
  { sym:"BTC",  amount:0.031 },
  { sym:"SOL",  amount:12.5 },
  { sym:"USDT", amount:245 },
];

const QUICK_PROMPTS = [
  "Bitcoin outlook this week?",
  "Explain DeFi in simple terms",
  "How to diversify a crypto portfolio?",
  "ETH vs SOL — key differences?",
  "What is gas in Ethereum?",
  "Is now a good time to buy crypto?",
];

async function askAI(messages) {
  const res = await fetch("http://localhost:3001/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.content[0].text;
}

const S = { HOME:"home", CHAT:"chat", WALLET:"wallet", PORTFOLIO:"portfolio", SEND:"send" };

const css = `
  *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
  html, body, #root { height:100%; }
  body {
    font-family: 'DM Sans', sans-serif;
    background: #020b05;
    color: #d0ead8;
    -webkit-font-smoothing: antialiased;
  }
  ::-webkit-scrollbar { width:0; }
  input, button, textarea { font-family:inherit; }
  @keyframes fadeUp {
    from { opacity:0; transform:translateY(10px); }
    to   { opacity:1; transform:translateY(0); }
  }
  @keyframes pulse {
    0%,100% { opacity:.35; transform:scale(.8); }
    50%     { opacity:1;   transform:scale(1.2); }
  }
  @keyframes glow {
    0%,100% { box-shadow: 0 0 18px rgba(0,200,80,.2); }
    50%     { box-shadow: 0 0 36px rgba(0,200,80,.5); }
  }
  @keyframes spin { to { transform:rotate(360deg); } }
  .fade-up   { animation: fadeUp .3s ease both; }
  .fade-up-1 { animation: fadeUp .3s .07s ease both; }
  .fade-up-2 { animation: fadeUp .3s .14s ease both; }
  .fade-up-3 { animation: fadeUp .3s .21s ease both; }
  .fade-up-4 { animation: fadeUp .3s .28s ease both; }
  .dot-1 { animation: pulse 1.3s 0s   infinite; }
  .dot-2 { animation: pulse 1.3s .22s infinite; }
  .dot-3 { animation: pulse 1.3s .44s infinite; }
  .logo-glow { animation: glow 3s ease-in-out infinite; }
  .card-btn { transition: background .15s !important; }
  .card-btn:hover { background: rgba(0,180,60,.1) !important; }
  .nav-btn { transition: color .18s; }
  .nav-btn:hover { color: #00c850 !important; }
`;

export default function App() {
  const [screen, setScreen]     = useState(S.HOME);
  const [wallet, setWallet]     = useState(null);
  const [coins, setCoins]       = useState(COIN_META.map(c => ({...c, price:0, change:0})));
  const [priceLoading, setPriceLoading] = useState(true);
  const [messages, setMessages] = useState([
    { role:"assistant", content:"Hey! I'm Auevo — your personal crypto AI advisor. Ask me anything about the market, portfolio strategies, or blockchain. 🌿" }
  ]);
  const [input, setInput]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [apiError, setApiError] = useState(null);
  const [sendTo, setSendTo]     = useState("");
  const [sendAmt, setSendAmt]   = useState("");
  const [sendCoin, setSendCoin] = useState("ETH");
  const [txDone, setTxDone]     = useState(false);
  const [copied, setCopied]     = useState(false);
  const [mmAccount, setMmAccount]   = useState(null);  // MetaMask address
  const [mmBalance, setMmBalance]   = useState(null);  // ETH balance
  const [mmConnecting, setMmConnecting] = useState(false);
  const [mmError, setMmError]       = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [messages, loading]);

  useEffect(() => {
    async function loadPrices() {
      try {
        const updated = await fetchPrices();
        setCoins(updated);
      } catch(e) {
        console.error("Price fetch failed:", e);
      } finally {
        setPriceLoading(false);
      }
    }
    loadPrices();
    const interval = setInterval(loadPrices, 60000); // refresh every 60s
    return () => clearInterval(interval);
  }, []);

  const totalUSD = PORTFOLIO.reduce((s, p) => {
    const c = coins.find(c => c.sym === p.sym);
    return s + p.amount * (c?.price || 0);
  }, 0);

  const sendMessage = useCallback(async (text) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput("");
    setApiError(null);
    const newMsgs = [...messages, { role:"user", content: msg }];
    setMessages(newMsgs);
    setLoading(true);
    try {
      const reply = await askAI(newMsgs.map(m => ({ role: m.role, content: m.content })));
      setMessages(prev => [...prev, { role:"assistant", content: reply }]);
    } catch (e) {
      setApiError("Could not connect to server. Make sure server.js is running.");
    } finally {
      setLoading(false);
    }
  }, [input, messages, loading]);

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }
  function createWallet() {
    setWallet({ address: generateAddress(), mnemonic: generateMnemonic() });
  }
  function copyAddr() {
    navigator.clipboard.writeText(wallet?.address || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  function handleSend() {
    if (!sendTo || !sendAmt) return;
    setTxDone(true);
    setTimeout(() => { setTxDone(false); setSendTo(""); setSendAmt(""); }, 3500);
  }
  const priceOf = (sym) => coins.find(c => c.sym === sym)?.price || 0;

  async function connectMetaMask() {
    if (!window.ethereum) {
      setMmError("MetaMask not installed. Install it from metamask.io");
      return;
    }
    setMmConnecting(true);
    setMmError(null);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      const address = accounts[0];
      const balance = await provider.getBalance(address);
      setMmAccount(address);
      setMmBalance(parseFloat(ethers.formatEther(balance)).toFixed(4));
    } catch(e) {
      setMmError(e.message?.includes("rejected") ? "Connection rejected." : "Error: " + e.message);
    } finally {
      setMmConnecting(false);
    }
  }

  async function refreshBalance() {
    if (!mmAccount || !window.ethereum) return;
    const provider = new ethers.BrowserProvider(window.ethereum);
    const balance = await provider.getBalance(mmAccount);
    setMmBalance(parseFloat(ethers.formatEther(balance)).toFixed(4));
  }

  return (
    <>
      <style>{css}</style>
      <div style={{ display:"flex", flexDirection:"column", height:"100vh", maxWidth:430,
                    margin:"0 auto", background:"#020b05", position:"relative", overflow:"hidden" }}>

        {/* HEADER */}
        <header style={{ padding:"16px 22px 14px", display:"flex", alignItems:"center",
                         justifyContent:"space-between", borderBottom:"1px solid rgba(0,200,80,.12)",
                         background:"rgba(2,11,5,.97)", backdropFilter:"blur(24px)",
                         position:"sticky", top:0, zIndex:50, flexShrink:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div className="logo-glow" style={{ width:34, height:34, borderRadius:11,
                          background:"linear-gradient(135deg,#00c850,#005f28)",
                          display:"flex", alignItems:"center", justifyContent:"center",
                          fontFamily:"Syne,sans-serif", fontWeight:800, fontSize:15, color:"#fff" }}>A</div>
            <span style={{ fontFamily:"Syne,sans-serif", fontWeight:800, fontSize:18,
                           letterSpacing:"-.5px", color:"#e2f5e8" }}>auevo</span>
          </div>
          {mmAccount
            ? <div onClick={() => setScreen(S.WALLET)}
                style={{ fontSize:12, color:"#00c850", background:"rgba(0,200,80,.1)",
                         border:"1px solid rgba(0,200,80,.3)", padding:"5px 11px",
                         borderRadius:8, cursor:"pointer", fontWeight:600 }}>
                🦊 {shortenAddr(mmAccount)}
              </div>
            : wallet
            ? <div onClick={() => setScreen(S.WALLET)}
                style={{ fontSize:12, color:"rgba(0,200,80,.7)", background:"rgba(0,200,80,.07)",
                         border:"1px solid rgba(0,200,80,.18)", padding:"5px 11px",
                         borderRadius:8, cursor:"pointer" }}>
                {shortenAddr(wallet.address)}
              </div>
            : <button onClick={() => setScreen(S.WALLET)}
                style={{ fontSize:12, fontWeight:600, color:"#00c850",
                         background:"rgba(0,200,80,.07)", border:"1px solid rgba(0,200,80,.25)",
                         borderRadius:8, padding:"5px 13px", cursor:"pointer" }}>
                + Wallet
              </button>
          }
        </header>

        {/* CONTENT */}
        <div style={{ flex:1, overflowY:"auto", paddingBottom:76 }}>

          {/* HOME */}
          {screen === S.HOME && (
            <div>
              <div className="fade-up" style={{ margin:"20px 18px 0",
                   background:"linear-gradient(135deg,rgba(0,200,80,.1),rgba(0,90,35,.18))",
                   border:"1px solid rgba(0,200,80,.22)", borderRadius:24,
                   padding:"24px 22px 20px", boxShadow:"0 8px 40px rgba(0,200,80,.07)" }}>
                <div style={{ fontSize:11, fontWeight:700, letterSpacing:2,
                              color:"rgba(0,200,80,.75)", marginBottom:6 }}>PORTFOLIO</div>
                <div style={{ fontFamily:"Syne,sans-serif", fontSize:42, fontWeight:800,
                              letterSpacing:"-2.5px", marginBottom:4, color:"#e8f5ec" }}>
                  ${totalUSD.toLocaleString("en",{maximumFractionDigits:0})}
                </div>
                <div style={{ fontSize:13, color:"rgba(180,230,195,.38)", marginBottom:20, display:"flex", alignItems:"center", gap:8 }}>
                  4 assets
                  {priceLoading
                    ? <span style={{ fontSize:11, color:"rgba(0,200,80,.5)" }}>Loading prices...</span>
                    : <span style={{ fontSize:11, background:"rgba(0,200,80,.12)", color:"#00c850", padding:"2px 7px", borderRadius:6, fontWeight:600 }}>● LIVE</span>
                  }
                </div>
                <div style={{ display:"flex", gap:10 }}>
                  <button onClick={() => setScreen(S.SEND)} style={btnPrimary}>↗ Send</button>
                  <button onClick={() => setScreen(S.WALLET)} style={btnOutline}>↙ Receive</button>
                </div>
              </div>

              <div className="fade-up-1" style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                   gap:10, margin:"14px 18px 0" }}>
                {[
                  { icon:"🤖", label:"AI Advisor",  sub:"Ask anything",   go: S.CHAT },
                  { icon:"📊", label:"Portfolio",    sub:"My assets",      go: S.PORTFOLIO },
                  { icon:"💼", label:"Wallet",       sub:"Manage keys",    go: S.WALLET },
                  { icon:"🔄", label:"Transactions", sub:"Send & history", go: S.SEND },
                ].map(item => (
                  <button key={item.label} onClick={() => setScreen(item.go)} className="card-btn"
                    style={{ background:"rgba(0,55,20,.55)", border:"1px solid rgba(0,200,80,.1)",
                             borderRadius:18, padding:"18px 15px", textAlign:"left", cursor:"pointer" }}>
                    <div style={{ fontSize:24, marginBottom:9 }}>{item.icon}</div>
                    <div style={{ fontSize:14, fontWeight:600, color:"#dceee2" }}>{item.label}</div>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.38)", marginTop:3 }}>{item.sub}</div>
                  </button>
                ))}
              </div>

              <div className="fade-up-2" style={{ margin:"22px 18px 9px", fontSize:11,
                   fontWeight:700, color:"rgba(0,200,80,.5)", letterSpacing:2,
                   textTransform:"uppercase" }}>Market</div>

              {coins.map((c, i) => (
                <div key={c.sym} className={`fade-up-${Math.min(i+2,4)}`}
                  style={{ display:"flex", alignItems:"center", gap:13, margin:"0 18px 8px",
                           background:"rgba(0,38,14,.75)", border:"1px solid rgba(0,200,80,.09)",
                           borderRadius:16, padding:"14px 16px" }}>
                  <div style={{ width:38, height:38, borderRadius:"50%", flexShrink:0,
                                background:`${c.color}18`, border:`1px solid ${c.color}44`,
                                display:"flex", alignItems:"center", justifyContent:"center",
                                fontSize:16, color:c.color }}>{c.icon}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:"#d8eee0" }}>{c.sym}</div>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.35)" }}>{c.name}</div>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontWeight:700, fontSize:14, color:"#d8eee0" }}>${c.price.toLocaleString()}</div>
                    <div style={{ fontSize:11, fontWeight:600, marginTop:2,
                                  display:"inline-block", padding:"2px 7px", borderRadius:6,
                                  color:  c.change>0?"#00c850":c.change<0?"#ff5c5c":"#555",
                                  background: c.change>0?"rgba(0,200,80,.12)":c.change<0?"rgba(255,92,92,.1)":"rgba(100,100,100,.1)" }}>
                      {c.change>0?"+":""}{c.change}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AI CHAT */}
          {screen === S.CHAT && (
            <div style={{ display:"flex", flexDirection:"column", height:"calc(100vh - 130px)" }}>
              <div style={{ padding:"20px 20px 6px", fontFamily:"Syne,sans-serif",
                            fontSize:20, fontWeight:800, color:"#e0f5e8", flexShrink:0 }}>AI Advisor</div>
              <div style={{ padding:"0 18px 12px", display:"flex", gap:7, overflowX:"auto",
                            flexShrink:0, scrollbarWidth:"none" }}>
                {QUICK_PROMPTS.map(q => (
                  <button key={q} onClick={() => sendMessage(q)}
                    style={{ flexShrink:0, background:"rgba(0,200,80,.07)",
                             border:"1px solid rgba(0,200,80,.2)", color:"rgba(0,200,80,.85)",
                             borderRadius:20, padding:"5px 13px", fontSize:12,
                             cursor:"pointer", whiteSpace:"nowrap", fontWeight:500 }}>{q}</button>
                ))}
              </div>

              <div style={{ flex:1, overflowY:"auto", padding:"0 18px",
                            display:"flex", flexDirection:"column", gap:10 }}>
                {messages.map((m, i) => (
                  <div key={i} style={{
                    alignSelf: m.role==="user" ? "flex-end" : "flex-start",
                    maxWidth:"83%",
                    background: m.role==="user"
                      ? "linear-gradient(135deg,rgba(0,200,80,.18),rgba(0,90,35,.2))"
                      : "rgba(0,45,16,.85)",
                    border: m.role==="user"
                      ? "1px solid rgba(0,200,80,.3)"
                      : "1px solid rgba(0,200,80,.1)",
                    borderRadius: m.role==="user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                    padding:"12px 15px", fontSize:14, lineHeight:1.55, color:"#cce8d4",
                    whiteSpace:"pre-wrap", wordBreak:"break-word",
                    animation:"fadeUp .25s ease both"
                  }}>{m.content}</div>
                ))}
                {loading && (
                  <div style={{ alignSelf:"flex-start", background:"rgba(0,45,16,.85)",
                                border:"1px solid rgba(0,200,80,.1)",
                                borderRadius:"18px 18px 18px 4px",
                                padding:"14px 18px", display:"flex", gap:6, alignItems:"center" }}>
                    {[1,2,3].map(n => (
                      <div key={n} className={`dot-${n}`}
                        style={{ width:7, height:7, borderRadius:"50%", background:"#00c850" }} />
                    ))}
                  </div>
                )}
                {apiError && (
                  <div style={{ background:"rgba(255,80,80,.07)", border:"1px solid rgba(255,80,80,.2)",
                                borderRadius:14, padding:"12px 15px", fontSize:13, color:"rgba(255,160,160,.9)" }}>
                    ❌ {apiError}
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <div style={{ padding:"10px 18px 14px", display:"flex", gap:10, flexShrink:0,
                            borderTop:"1px solid rgba(0,200,80,.1)", background:"rgba(2,11,5,.98)" }}>
                <textarea rows={1} value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about the market, strategies, wallets..."
                  style={{ flex:1, background:"rgba(0,45,16,.7)", border:"1px solid rgba(0,200,80,.18)",
                           borderRadius:13, padding:"11px 14px", color:"#cce8d4",
                           fontSize:14, resize:"none", outline:"none", lineHeight:1.4 }} />
                <button onClick={() => sendMessage()} disabled={loading || !input.trim()}
                  style={{ width:44, height:44, border:"none", borderRadius:13,
                           background: loading||!input.trim()
                             ? "rgba(0,200,80,.12)"
                             : "linear-gradient(135deg,#00c850,#005f28)",
                           cursor: loading||!input.trim() ? "not-allowed" : "pointer",
                           fontSize:18, color:"#fff", display:"flex", alignItems:"center",
                           justifyContent:"center", flexShrink:0, alignSelf:"flex-end",
                           boxShadow: !loading&&input.trim() ? "0 4px 16px rgba(0,200,80,.3)" : "none",
                           transition:"all .2s" }}>
                  {loading
                    ? <div style={{ width:16, height:16, border:"2px solid rgba(255,255,255,.3)",
                                    borderTopColor:"#fff", borderRadius:"50%",
                                    animation:"spin .6s linear infinite" }} />
                    : "↑"}
                </button>
              </div>
            </div>
          )}

          {/* WALLET */}
          {screen === S.WALLET && (
            <div>
              <div style={{ padding:"24px 20px 8px", fontFamily:"Syne,sans-serif",
                            fontSize:20, fontWeight:800, color:"#e0f5e8" }}>Wallet</div>

              {/* MetaMask connect card */}
              <div className="fade-up" style={{ margin:"12px 18px",
                background: mmAccount
                  ? "linear-gradient(135deg,rgba(0,200,80,.12),rgba(0,80,30,.2))"
                  : "rgba(0,38,14,.75)",
                border: mmAccount
                  ? "1px solid rgba(0,200,80,.3)"
                  : "1px solid rgba(0,200,80,.15)",
                borderRadius:20, padding:"20px" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
                  <div style={{ fontSize:28 }}>🦊</div>
                  <div>
                    <div style={{ fontWeight:700, fontSize:15, color:"#e0f5e8" }}>MetaMask</div>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.45)" }}>Connect your existing wallet</div>
                  </div>
                  {mmAccount && (
                    <div style={{ marginLeft:"auto", background:"rgba(0,200,80,.12)",
                                  border:"1px solid rgba(0,200,80,.25)", borderRadius:8,
                                  padding:"4px 10px", fontSize:11, fontWeight:700, color:"#00c850" }}>
                      ● Connected
                    </div>
                  )}
                </div>

                {mmAccount ? (
                  <div>
                    <div style={{ fontFamily:"monospace", fontSize:12, wordBreak:"break-all",
                                  color:"rgba(200,240,210,.65)", background:"rgba(0,0,0,.3)",
                                  padding:"10px 13px", borderRadius:10, marginBottom:10, lineHeight:1.7 }}>
                      {mmAccount}
                    </div>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                                  background:"rgba(0,200,80,.07)", borderRadius:10,
                                  padding:"10px 14px", marginBottom:12 }}>
                      <div>
                        <div style={{ fontSize:11, color:"rgba(180,230,195,.4)" }}>ETH Balance</div>
                        <div style={{ fontWeight:700, fontSize:18, color:"#e0f5e8" }}>{mmBalance} ETH</div>
                        <div style={{ fontSize:11, color:"rgba(0,200,80,.7)" }}>
                          ≈ ${mmBalance ? (parseFloat(mmBalance) * (coins.find(c=>c.sym==="ETH")?.price||0)).toLocaleString("en",{maximumFractionDigits:2}) : "0"} USD
                        </div>
                      </div>
                      <button onClick={refreshBalance} style={{ background:"rgba(0,200,80,.1)",
                        border:"1px solid rgba(0,200,80,.2)", borderRadius:10, padding:"8px 14px",
                        color:"#00c850", fontSize:12, fontWeight:600, cursor:"pointer" }}>
                        ↻ Refresh
                      </button>
                    </div>
                    <button onClick={() => { setMmAccount(null); setMmBalance(null); }} style={btnOutline}>
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <div>
                    {mmError && (
                      <div style={{ background:"rgba(255,80,80,.07)", border:"1px solid rgba(255,80,80,.2)",
                                    borderRadius:10, padding:"10px 14px", fontSize:13,
                                    color:"rgba(255,160,160,.9)", marginBottom:12 }}>
                        ❌ {mmError}
                      </div>
                    )}
                    <button onClick={connectMetaMask} disabled={mmConnecting} style={{ ...btnPrimary,
                      opacity: mmConnecting ? 0.6 : 1, cursor: mmConnecting ? "not-allowed" : "pointer" }}>
                      {mmConnecting ? "Connecting..." : "🦊 Connect MetaMask"}
                    </button>
                  </div>
                )}
              </div>

              {/* Divider */}
              <div style={{ display:"flex", alignItems:"center", gap:12, margin:"4px 18px" }}>
                <div style={{ flex:1, height:1, background:"rgba(0,200,80,.08)" }} />
                <div style={{ fontSize:11, color:"rgba(180,230,195,.3)", fontWeight:600 }}>OR CREATE NEW</div>
                <div style={{ flex:1, height:1, background:"rgba(0,200,80,.08)" }} />
              </div>

              {!wallet ? (
                <div className="fade-up" style={{ margin:"8px 18px",
                  background:"rgba(0,38,14,.6)",
                  border:"1px solid rgba(0,200,80,.12)", borderRadius:20,
                  padding:"22px 22px", textAlign:"center" }}>
                  <div style={{ fontSize:44, marginBottom:12 }}>🔐</div>
                  <div style={{ fontFamily:"Syne,sans-serif", fontWeight:700, fontSize:16,
                                marginBottom:8, color:"#e0f5e8" }}>Non-custodial Wallet</div>
                  <div style={{ fontSize:13, color:"rgba(180,230,195,.42)",
                                marginBottom:20, lineHeight:1.7 }}>
                    Generate a new wallet.<br/>Your keys, your crypto.
                  </div>
                  <button onClick={createWallet} style={btnPrimary}>Create New Wallet</button>
                </div>
              ) : (
                <div>
                  <div className="fade-up" style={{ margin:"12px 18px",
                    background:"rgba(0,38,14,.75)", border:"1px solid rgba(0,200,80,.12)",
                    borderRadius:20, padding:"20px" }}>
                    <div style={{ fontSize:11, fontWeight:700, letterSpacing:2,
                                  color:"rgba(0,200,80,.65)", marginBottom:10 }}>WALLET ADDRESS (EVM)</div>
                    <div style={{ fontFamily:"monospace", fontSize:12, wordBreak:"break-all",
                                  color:"rgba(200,240,210,.6)", background:"rgba(0,0,0,.35)",
                                  padding:"11px 13px", borderRadius:10, marginBottom:14, lineHeight:1.7 }}>
                      {wallet.address}
                    </div>
                    <button onClick={copyAddr} style={btnOutline}>
                      {copied ? "✅ Copied!" : "📋 Copy Address"}
                    </button>
                  </div>
                  <div className="fade-up-1" style={{ margin:"0 18px 10px",
                    background:"rgba(50,35,0,.5)", border:"1px solid rgba(255,180,0,.2)",
                    borderRadius:20, padding:"18px 20px" }}>
                    <div style={{ fontSize:11, fontWeight:700, letterSpacing:1,
                                  color:"rgba(255,200,80,.75)", marginBottom:10 }}>
                      ⚠️ SEED PHRASE — store this somewhere safe, never share it
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:7 }}>
                      {wallet.mnemonic.split(" ").map((w, i) => (
                        <div key={i} style={{ background:"rgba(255,255,255,.04)", borderRadius:8,
                                              padding:"6px 10px", fontSize:12, color:"rgba(210,240,220,.55)" }}>
                          <span style={{ color:"rgba(255,255,255,.18)", marginRight:5 }}>{i+1}.</span>{w}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="fade-up-2" style={{ margin:"0 18px", background:"rgba(0,28,10,.5)",
                    border:"1px solid rgba(0,200,80,.08)", borderRadius:14,
                    padding:"14px 17px", fontSize:13, color:"rgba(180,230,195,.38)", lineHeight:1.7 }}>
                    🔒 Supports Ethereum, Polygon, BNB Chain and all EVM-compatible networks.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PORTFOLIO */}
          {screen === S.PORTFOLIO && (
            <div>
              <div style={{ padding:"24px 20px 8px", fontFamily:"Syne,sans-serif",
                            fontSize:20, fontWeight:800, color:"#e0f5e8" }}>Portfolio</div>
              <div className="fade-up" style={{ margin:"4px 18px 12px",
                background:"linear-gradient(135deg,rgba(0,200,80,.1),rgba(0,70,25,.18))",
                border:"1px solid rgba(0,200,80,.2)", borderRadius:22, padding:"22px" }}>
                <div style={{ fontSize:11, fontWeight:700, letterSpacing:2,
                              color:"rgba(0,200,80,.75)", marginBottom:5 }}>TOTAL VALUE</div>
                <div style={{ fontFamily:"Syne,sans-serif", fontSize:36, fontWeight:800,
                              letterSpacing:"-1.5px", color:"#e8f5ec" }}>
                  ${totalUSD.toLocaleString("en",{maximumFractionDigits:0})}
                </div>
                <div style={{ display:"flex", gap:10, marginTop:16 }}>
                  <div style={{ flex:1, background:"rgba(0,200,80,.08)", borderRadius:12, padding:"11px 14px" }}>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.4)" }}>24h P&L</div>
                    <div style={{ fontWeight:700, color:"#00c850", fontSize:15 }}>+$184.20</div>
                  </div>
                  <div style={{ flex:1, background:"rgba(0,38,14,.7)", borderRadius:12, padding:"11px 14px" }}>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.4)" }}>Assets</div>
                    <div style={{ fontWeight:700, fontSize:15, color:"#d8eee0" }}>4</div>
                  </div>
                </div>
              </div>
              {PORTFOLIO.map((p, i) => {
                const c = coins.find(c => c.sym === p.sym);
                const usd = p.amount * (c?.price||0);
                const pct = Math.round(usd/totalUSD*100);
                return (
                  <div key={p.sym} className={`fade-up-${Math.min(i+1,4)}`}
                    style={{ margin:"0 18px 9px", background:"rgba(0,38,14,.75)",
                             border:"1px solid rgba(0,200,80,.09)", borderRadius:16, padding:"15px 17px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:10 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:11 }}>
                        <div style={{ width:36, height:36, borderRadius:"50%",
                                      background:`${c.color}18`, border:`1px solid ${c.color}44`,
                                      display:"flex", alignItems:"center", justifyContent:"center",
                                      fontSize:15, color:c.color }}>{c.icon}</div>
                        <div>
                          <div style={{ fontWeight:700, fontSize:14, color:"#d8eee0" }}>{p.sym}</div>
                          <div style={{ fontSize:11, color:"rgba(180,230,195,.35)" }}>{p.amount} {p.sym}</div>
                        </div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <div style={{ fontWeight:700, fontSize:14, color:"#d8eee0" }}>
                          ${usd.toLocaleString("en",{maximumFractionDigits:0})}
                        </div>
                        <div style={{ fontSize:11, fontWeight:600,
                                      color:c.change>0?"#00c850":c.change<0?"#ff5c5c":"#555" }}>
                          {c.change>0?"+":""}{c.change}%
                        </div>
                      </div>
                    </div>
                    <div style={{ background:"rgba(255,255,255,.05)", borderRadius:4, height:4 }}>
                      <div style={{ background:`linear-gradient(90deg,#00c850,${c.color})`,
                                    borderRadius:4, height:4, width:`${pct}%` }} />
                    </div>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.3)", marginTop:5 }}>
                      {pct}% of portfolio
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SEND */}
          {screen === S.SEND && (
            <div>
              <div style={{ padding:"24px 20px 8px", fontFamily:"Syne,sans-serif",
                            fontSize:20, fontWeight:800, color:"#e0f5e8" }}>Send</div>
              {txDone ? (
                <div className="fade-up" style={{ margin:"12px 18px", textAlign:"center",
                  background:"linear-gradient(135deg,rgba(0,200,80,.09),rgba(0,70,25,.18))",
                  border:"1px solid rgba(0,200,80,.22)", borderRadius:22, padding:"52px 24px" }}>
                  <div style={{ fontSize:58, marginBottom:18 }}>✅</div>
                  <div style={{ fontFamily:"Syne,sans-serif", fontWeight:700, fontSize:18,
                                marginBottom:8, color:"#e0f5e8" }}>Transaction Sent!</div>
                  <div style={{ fontSize:13, color:"rgba(180,230,195,.45)" }}>
                    Funds will arrive in 1–3 minutes
                  </div>
                </div>
              ) : (
                <div className="fade-up" style={{ margin:"12px 18px",
                  background:"rgba(0,38,14,.75)", border:"1px solid rgba(0,200,80,.1)",
                  borderRadius:22, padding:"22px" }}>
                  <div style={{ marginBottom:18 }}>
                    <div style={labelStyle}>COIN</div>
                    <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                      {coins.map(c => (
                        <button key={c.sym} onClick={() => setSendCoin(c.sym)}
                          style={{ padding:"7px 14px", borderRadius:10, cursor:"pointer",
                                   fontSize:13, fontWeight:600, transition:"all .15s",
                                   border: sendCoin===c.sym ? `1px solid ${c.color}` : "1px solid rgba(0,200,80,.15)",
                                   background: sendCoin===c.sym ? `${c.color}18` : "transparent",
                                   color: sendCoin===c.sym ? c.color : "rgba(180,230,195,.45)" }}>
                          {c.sym}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div style={{ marginBottom:16 }}>
                    <div style={labelStyle}>RECIPIENT ADDRESS</div>
                    <input value={sendTo} onChange={e => setSendTo(e.target.value)}
                      placeholder="0x..." style={inputStyle} />
                  </div>
                  <div style={{ marginBottom:22 }}>
                    <div style={labelStyle}>AMOUNT ({sendCoin})</div>
                    <input value={sendAmt} onChange={e => setSendAmt(e.target.value)}
                      placeholder="0.00" type="number" style={inputStyle} />
                    {sendAmt && (
                      <div style={{ fontSize:12, color:"rgba(180,230,195,.35)", marginTop:5 }}>
                        ≈ ${(parseFloat(sendAmt||0)*priceOf(sendCoin)).toLocaleString("en",{maximumFractionDigits:2})} USD
                      </div>
                    )}
                  </div>
                  <button onClick={handleSend}
                    style={{ ...btnPrimary, opacity:sendTo&&sendAmt?1:.35,
                             cursor:sendTo&&sendAmt?"pointer":"not-allowed" }}>
                    Send {sendCoin}
                  </button>
                </div>
              )}
              <div style={{ margin:"18px 18px 9px", fontSize:11, fontWeight:700,
                            color:"rgba(0,200,80,.5)", letterSpacing:2, textTransform:"uppercase" }}>
                History
              </div>
              {[
                { type:"out", sym:"ETH",  amount:0.05, addr:"0xaBc1···4F23", time:"2h ago" },
                { type:"in",  sym:"USDT", amount:100,  addr:"0x9dE2···8a11", time:"Yesterday" },
                { type:"out", sym:"SOL",  amount:2.5,  addr:"7Hp3···nK9F",   time:"3 days ago" },
              ].map((tx, i) => (
                <div key={i} style={{ display:"flex", alignItems:"center", gap:13,
                  margin:"0 18px 8px", background:"rgba(0,38,14,.75)",
                  border:"1px solid rgba(0,200,80,.09)", borderRadius:15, padding:"13px 16px" }}>
                  <div style={{ width:36, height:36, borderRadius:"50%", flexShrink:0,
                                background:tx.type==="in"?"rgba(0,200,80,.1)":"rgba(255,92,92,.1)",
                                display:"flex", alignItems:"center", justifyContent:"center", fontSize:16 }}>
                    {tx.type==="in"?"↙":"↗"}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:"#d8eee0" }}>
                      {tx.type==="in"?"Received":"Sent"} {tx.sym}
                    </div>
                    <div style={{ fontSize:11, color:"rgba(180,230,195,.35)" }}>{tx.addr} · {tx.time}</div>
                  </div>
                  <div style={{ fontWeight:700, fontSize:14,
                                color:tx.type==="in"?"#00c850":"#ff5c5c" }}>
                    {tx.type==="in"?"+":"-"}{tx.amount} {tx.sym}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* BOTTOM NAV */}
        <nav style={{ position:"absolute", bottom:0, left:0, right:0,
                      background:"rgba(1,8,3,.97)", backdropFilter:"blur(24px)",
                      borderTop:"1px solid rgba(0,200,80,.1)",
                      display:"flex", padding:"8px 0 16px", zIndex:50 }}>
          {[
            { id:S.HOME,      icon:"⌂",  label:"Home" },
            { id:S.PORTFOLIO, icon:"◎",  label:"Portfolio" },
            { id:S.CHAT,      icon:"🤖", label:"AI" },
            { id:S.SEND,      icon:"⇄",  label:"Send" },
            { id:S.WALLET,    icon:"⬡",  label:"Wallet" },
          ].map(tab => (
            <button key={tab.id} onClick={() => setScreen(tab.id)} className="nav-btn"
              style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:4,
                       padding:"7px 4px", background:"none", border:"none", cursor:"pointer",
                       color: screen===tab.id ? "#00c850" : "rgba(160,220,175,.28)",
                       fontSize:10, fontWeight: screen===tab.id ? 700 : 400 }}>
              <span style={{ fontSize:20 }}>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}

const btnPrimary = {
  background:"linear-gradient(135deg,#00c850,#005f28)",
  color:"#fff", border:"none", borderRadius:14,
  padding:"13px 22px", fontWeight:700, fontSize:15,
  cursor:"pointer", width:"100%", letterSpacing:"-.3px",
  boxShadow:"0 4px 20px rgba(0,200,80,.22)", transition:"opacity .2s",
};
const btnOutline = {
  background:"transparent", color:"#00c850",
  border:"1px solid rgba(0,200,80,.35)", borderRadius:12,
  padding:"11px 18px", fontWeight:600, fontSize:13,
  cursor:"pointer", width:"100%", transition:"all .2s",
};
const inputStyle = {
  background:"rgba(0,45,16,.65)", border:"1px solid rgba(0,200,80,.18)",
  borderRadius:12, padding:"12px 15px", color:"#cce8d4",
  fontSize:15, width:"100%", outline:"none",
};
const labelStyle = {
  fontSize:11, fontWeight:700, letterSpacing:2,
  color:"rgba(0,200,80,.5)", textTransform:"uppercase", marginBottom:9,
};
