const STANDBY_HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Clementine Web Remote • Bekleme Modu</title>
  <meta name="description" content="Clementine Web Remote uzaktan kumanda bekleme ekranı. Host PC çevrimdışı olduğunda otomatik bekleme moduna geçer.">
  <meta name="theme-color" content="#0a0e17">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23ea580c'%3E%3Cpath d='M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14.5v-9l6 4.5-6 4.5z'/%3E%3C/svg%3E">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: rgba(18, 24, 38, 0.75);
      --card-border: rgba(255, 255, 255, 0.08);
      --primary: #f97316;
      --primary-glow: rgba(249, 115, 22, 0.25);
      --primary-hover: #ea580c;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    body {
      background-color: var(--bg);
      background-image: 
        radial-gradient(circle at 50% 15%, rgba(249, 115, 22, 0.15), transparent 45%),
        radial-gradient(circle at 10% 90%, rgba(30, 41, 59, 0.5), transparent 40%),
        radial-gradient(circle at 90% 80%, rgba(249, 115, 22, 0.08), transparent 35%);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.5rem 1rem;
      overflow-x: hidden;
    }
    .container {
      width: 100%;
      max-width: 480px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      animation: fadeIn 0.8s ease-out;
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .logo-container {
      position: relative;
      width: 88px;
      height: 88px;
      margin-bottom: 1.5rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .logo-glow {
      position: absolute;
      inset: -10px;
      background: radial-gradient(circle, var(--primary) 0%, transparent 70%);
      opacity: 0.35;
      filter: blur(14px);
      border-radius: 50%;
      animation: pulseGlow 3s ease-in-out infinite alternate;
    }
    @keyframes pulseGlow {
      0% { transform: scale(0.9); opacity: 0.25; }
      100% { transform: scale(1.15); opacity: 0.45; }
    }
    .logo-badge {
      position: relative;
      width: 84px;
      height: 84px;
      background: linear-gradient(135deg, #1e293b, #0f172a);
      border: 1px solid rgba(249, 115, 22, 0.3);
      border-radius: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.35rem 0.9rem;
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.3);
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #fbbf24;
      margin-bottom: 1rem;
      letter-spacing: 0.02em;
    }
    .pulse-dot {
      width: 7px;
      height: 7px;
      background-color: #f59e0b;
      border-radius: 50%;
      box-shadow: 0 0 8px #f59e0b;
      animation: blink 1.8s infinite;
    }
    @keyframes blink {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(0.75); }
    }
    h1 {
      font-size: 1.65rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin-bottom: 0.4rem;
      background: linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      font-size: 0.9rem;
      color: var(--text-muted);
      margin-bottom: 1.5rem;
      line-height: 1.45;
    }
    .main-card {
      width: 100%;
      background: var(--card-bg);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid var(--card-border);
      border-radius: 20px;
      padding: 1.5rem;
      box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.6);
      margin-bottom: 1.5rem;
    }
    .reconnect-box {
      background: rgba(15, 23, 42, 0.7);
      border: 1px solid rgba(255, 255, 255, 0.05);
      border-radius: 14px;
      padding: 1rem;
      margin-bottom: 1.25rem;
    }
    .reconnect-text {
      font-size: 0.85rem;
      color: var(--text-muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.6rem;
    }
    .timer-val {
      color: var(--primary);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .progress-bar {
      width: 100%;
      height: 4px;
      background: rgba(255, 255, 255, 0.06);
      border-radius: 999px;
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #f97316, #fb923c);
      transition: width 1s linear;
    }
    .status-topology {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.75rem 0.5rem;
      margin-bottom: 1.25rem;
      gap: 0.5rem;
    }
    .topo-node {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
      flex: 1;
    }
    .topo-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .topo-icon.active {
      border-color: rgba(16, 185, 129, 0.4);
      color: var(--success);
      box-shadow: 0 0 10px rgba(16, 185, 129, 0.15);
    }
    .topo-icon.standby {
      border-color: rgba(245, 158, 11, 0.4);
      color: var(--warning);
      box-shadow: 0 0 10px rgba(245, 158, 11, 0.15);
    }
    .topo-name {
      font-size: 0.72rem;
      font-weight: 600;
      color: #e2e8f0;
    }
    .topo-status {
      font-size: 0.65rem;
      color: var(--text-muted);
    }
    .topo-line {
      height: 1px;
      flex: 0.8;
      background: linear-gradient(90deg, rgba(16, 185, 129, 0.4), rgba(245, 158, 11, 0.4));
      margin-bottom: 1.2rem;
    }
    .btn-primary {
      width: 100%;
      padding: 0.85rem 1.25rem;
      background: linear-gradient(135deg, #f97316, #ea580c);
      color: #ffffff;
      border: none;
      border-radius: 12px;
      font-size: 0.92rem;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      transition: all 0.2s ease;
      box-shadow: 0 4px 15px rgba(234, 88, 12, 0.35);
    }
    .btn-primary:hover {
      background: linear-gradient(135deg, #fb923c, #ea580c);
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(234, 88, 12, 0.45);
    }
    .btn-primary:active {
      transform: translateY(1px);
    }
    .btn-primary:disabled {
      opacity: 0.65;
      cursor: not-allowed;
      transform: none;
    }
    .btn-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-top-color: #ffffff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      display: none;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .quick-links {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }
    .quick-links-title {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 0.25rem;
      text-align: left;
      padding-left: 0.5rem;
    }
    .links-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }
    .link-chip {
      background: rgba(18, 24, 38, 0.6);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 0.75rem 0.85rem;
      text-decoration: none;
      color: #e2e8f0;
      font-size: 0.8rem;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      transition: all 0.2s;
    }
    .link-chip:hover {
      background: rgba(30, 41, 59, 0.8);
      border-color: rgba(255, 255, 255, 0.15);
      color: #ffffff;
      transform: translateY(-1px);
    }
    .link-chip span {
      font-size: 1.05rem;
    }
    .footer-note {
      font-size: 0.75rem;
      color: #64748b;
      line-height: 1.5;
    }
    .footer-note code {
      color: #94a3b8;
      background: rgba(255, 255, 255, 0.05);
      padding: 0.1rem 0.3rem;
      border-radius: 4px;
    }
    #statusAlert {
      margin-top: 0.75rem;
      font-size: 0.8rem;
      padding: 0.5rem;
      border-radius: 8px;
      display: none;
    }
    #statusAlert.show-warn {
      display: block;
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.3);
    }
    #statusAlert.show-success {
      display: block;
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo-container">
      <div class="logo-glow"></div>
      <div class="logo-badge">
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Clementine Orange Fruit Icon -->
          <circle cx="12" cy="13.5" r="7.5" fill="#f97316"/>
          <ellipse cx="12" cy="13.5" rx="5.5" ry="5.8" fill="#ea580c" opacity="0.65"/>
          <circle cx="9.5" cy="11.5" r="0.8" fill="#fed7aa" opacity="0.8"/>
          <circle cx="14" cy="12" r="0.8" fill="#fed7aa" opacity="0.8"/>
          <circle cx="11.5" cy="15" r="0.8" fill="#fed7aa" opacity="0.8"/>
          <path d="M12 6V3.5C12 3.5 13.5 2 16 3C16 3 15.5 5 13.5 5.8" stroke="#22c55e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 6C10.5 4.5 9 5 8 5.5" stroke="#16a34a" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </div>
    </div>

    <div class="badge">
      <span class="pulse-dot"></span> PC Çevrimdışı • Bekleme Modunda
    </div>

    <h1>Clementine Web Remote</h1>
    <p class="subtitle">
      Ana bilgisayar veya Clementine Music Player kapalı olduğunda servis otomatik olarak bekleme moduna geçer.
    </p>

    <div class="main-card">
      <div class="status-topology">
        <div class="topo-node">
          <div class="topo-icon active">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>
          </div>
          <span class="topo-name">Tarayıcı</span>
          <span class="topo-status" style="color:#10b981;">Bağlı</span>
        </div>
        <div class="topo-line"></div>
        <div class="topo-node">
          <div class="topo-icon active">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
          </div>
          <span class="topo-name">Cloudflare</span>
          <span class="topo-status" style="color:#10b981;">Aktif (Edge)</span>
        </div>
        <div class="topo-line"></div>
        <div class="topo-node">
          <div class="topo-icon standby">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
          </div>
          <span class="topo-name">Host PC</span>
          <span class="topo-status" style="color:#f59e0b;">Uyku / Kapalı</span>
        </div>
      </div>

      <div class="reconnect-box">
        <div class="reconnect-text">
          <span>Otomatik Kontrol</span>
          <span><span class="timer-val" id="countdown">10</span> saniye</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" id="progressFill"></div>
        </div>
      </div>

      <button id="retryBtn" class="btn-primary" onclick="checkConnection(true)">
        <span class="btn-spinner" id="btnSpinner"></span>
        <svg id="btnIcon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
        <span id="btnText">Şimdi Yeniden Dene</span>
      </button>

      <div id="statusAlert"></div>
    </div>

    <div class="quick-links">
      <div class="quick-links-title">Aktif Diğer Servisler</div>
      <div class="links-grid">
        <a class="link-chip" href="https://weather.mertpehlivan.co.uk" target="_blank" rel="noopener">
          <span>⛅</span>
          <div>
            <div>Hava Durumu</div>
            <small style="color:#94a3b8;font-size:0.68rem;">Global Serverless</small>
          </div>
        </a>
        <a class="link-chip" href="https://okur.mertpehlivan.co.uk" target="_blank" rel="noopener">
          <span>📚</span>
          <div>
            <div>Okur v9.3.4</div>
            <small style="color:#94a3b8;font-size:0.68rem;">Kitap Takip PWA</small>
          </div>
        </a>
        <a class="link-chip" href="https://gezi.mertpehlivan.co.uk" target="_blank" rel="noopener">
          <span>🧭</span>
          <div>
            <div>Seyahat Rotası</div>
            <small style="color:#94a3b8;font-size:0.68rem;">Orta Avrupa Gezisi</small>
          </div>
        </a>
        <a class="link-chip" href="https://music.mertpehlivan.co.uk" target="_blank" rel="noopener">
          <span>🎵</span>
          <div>
            <div>Navidrome</div>
            <small style="color:#94a3b8;font-size:0.68rem;">Müzik Arşivi</small>
          </div>
        </a>
        <a class="link-chip" href="https://mertpehlivan.co.uk" target="_blank" rel="noopener">
          <span>🌐</span>
          <div>
            <div>mertpehlivan.co.uk</div>
            <small style="color:#94a3b8;font-size:0.68rem;">Portfolyo</small>
          </div>
        </a>
      </div>
    </div>

    <p class="footer-note">
      Host PC açılıp Clementine başlatıldığında Cloudflare Tunnel otomatik eşleşir ve sayfa anında uzaktan kumandaya geçer.
    </p>
  </div>

  <script>
    let timeLeft = 10;
    const totalTime = 10;
    const countdownEl = document.getElementById("countdown");
    const progressEl = document.getElementById("progressFill");
    const retryBtn = document.getElementById("retryBtn");
    const btnSpinner = document.getElementById("btnSpinner");
    const btnIcon = document.getElementById("btnIcon");
    const btnText = document.getElementById("btnText");
    const statusAlert = document.getElementById("statusAlert");

    function updateProgress() {
      const percentage = (timeLeft / totalTime) * 100;
      progressEl.style.width = percentage + "%";
    }

    async function checkConnection(isManual = false) {
      if (isManual) {
        retryBtn.disabled = true;
        btnSpinner.style.display = "inline-block";
        btnIcon.style.display = "none";
        btnText.textContent = "Kontrol ediliyor...";
      }

      try {
        const resp = await fetch("/__clementine_ping", {
          cache: "no-store",
          headers: { "X-Standby-Ping": "1" }
        });

        if (resp.ok) {
          const data = await resp.json();
          if (data.online) {
            statusAlert.className = "show-success";
            statusAlert.textContent = "Bağlantı kuruldu! Clementine açılıyor...";
            setTimeout(() => {
              window.location.reload();
            }, 800);
            return;
          }
        }
      } catch (err) {
        // Still offline
      }

      if (isManual) {
        statusAlert.className = "show-warn";
        statusAlert.textContent = "PC henüz çevrimdışı. Lütfen bilgisayarınızı kontrol edin.";
        setTimeout(() => {
          retryBtn.disabled = false;
          btnSpinner.style.display = "none";
          btnIcon.style.display = "inline-block";
          btnText.textContent = "Şimdi Yeniden Dene";
        }, 1200);
      }

      // Reset timer
      timeLeft = totalTime;
      updateProgress();
      countdownEl.textContent = timeLeft;
    }

    setInterval(() => {
      timeLeft--;
      if (timeLeft <= 0) {
        countdownEl.textContent = "0";
        updateProgress();
        checkConnection(false);
      } else {
        countdownEl.textContent = timeLeft;
        updateProgress();
      }
    }, 1000);

    updateProgress();
  </script>
</body>
</html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Health Ping Endpoint for standby auto-polling
    if (url.pathname === "/__clementine_ping") {
      try {
        // Make a lightweight subrequest to origin
        const checkReq = new Request(url.origin + "/", {
          headers: request.headers,
          method: "GET"
        });
        const originResp = await fetch(checkReq);
        if (originResp.status < 500 && originResp.status !== 404) {
          return new Response(JSON.stringify({ online: true, status: originResp.status }), {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store, no-cache"
            }
          });
        }
      } catch (e) {}
      return new Response(JSON.stringify({ online: false }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store, no-cache"
        }
      });
    }

    // 2. WebSocket pass-through
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader && upgradeHeader.toLowerCase() === "websocket") {
      try {
        return await fetch(request);
      } catch (err) {
        return new Response("Clementine WebSocket is currently offline.", { status: 503 });
      }
    }

    // 3. Normal HTTP Requests: Attempt to fetch from origin (Tunnel / Port 8000)
    try {
      const response = await fetch(request);

      // Cloudflare origin error codes when Tunnel or PC is unreachable:
      // 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout,
      // 520-527 Origin Down / Cloudflare Error, 530 Cloudflare DNS/Tunnel Error
      const isOriginDown = [502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 530].includes(response.status);

      if (isOriginDown) {
        const accept = request.headers.get("Accept") || "";
        if (url.pathname.startsWith("/api/") || accept.includes("application/json")) {
          return new Response(JSON.stringify({
            standby: true,
            online: false,
            message: "Clementine Host PC is offline.",
            statusCode: response.status
          }), {
            status: 503,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store, no-cache"
            }
          });
        }

        // Return the custom Standby screen with HTTP 200 so the browser displays it gracefully!
        return new Response(STANDBY_HTML, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "X-Clementine-Mode": "Standby"
          }
        });
      }

      // Origin is online and healthy! Pass through unmodified response
      return response;
    } catch (err) {
      // Fetch threw network error (e.g., origin completely unreachable)
      const accept = request.headers.get("Accept") || "";
      if (url.pathname.startsWith("/api/") || accept.includes("application/json")) {
        return new Response(JSON.stringify({
          standby: true,
          online: false,
          message: "Clementine Host PC is offline.",
          error: String(err)
        }), {
          status: 503,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store, no-cache"
          }
        });
      }

      return new Response(STANDBY_HTML, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "X-Clementine-Mode": "Standby"
        }
      });
    }
  }
};
