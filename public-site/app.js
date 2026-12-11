(function () {
  const API_BASE = window.location.port === "8080" ? "http://localhost:8000" : "";
  const CACHE_KEY = "drishti_public_cache_v1";
  let lang = localStorage.getItem("drishti_public_lang") || "te";
  let latestGhats = null;
  let latestAlerts = [];

  const I18N = {
    te: {
      title: "DRISHTI — గోదావరి పుష్కరాలు 2027 ఘాట్ స్థితి",
      sub: "ప్రతి 5 సెకన్లకు నవీకరించబడుతుంది (Demo) · 20s prod",
      wait: "సుమారు నిరీక్షణ సమయం",
      mins: "నిమిషాలు",
      emerg: "అత్యవసర సంప్రదింపులు",
      med: "వైద్య కేంద్రాలు & త్రాగునీరు",
      lastKnown: "చివరిగా తెలిసిన స్థితి సమయం",
      banner: "డెమో డేటా — సిమ్యులేషన్ మాత్రమే — నిజమైన అత్యవసర వినియోగానికి కాదు",
    },
    en: {
      title: "DRISHTI — Godavari Pushkaralu 2027 Live Ghat Status",
      sub: "Auto-updates every 5s (demo mode · 20s prod)",
      wait: "Estimated Wait",
      mins: "mins",
      emerg: "Emergency Contacts",
      med: "Medical Points & Drinking Water",
      lastKnown: "Last known status at",
      banner: "DEMO DATA — SIMULATION ONLY — NOT FOR REAL EMERGENCY USE",
    },
    hi: {
      title: "DRISHTI — गोदावरी पुष्करालु 2027 लाइव घाट स्थिति",
      sub: "हर 5 सेकंड में अपडेट (डेमो मोड · 20s prod)",
      wait: "अनुमानित प्रतीक्षा समय",
      mins: "मिनट",
      emerg: "आपातकालीन संपर्क",
      med: "चिकित्सा केंद्र एवं पेयजल",
      lastKnown: "अंतिम ज्ञात स्थिति",
      banner: "डेमो डेटा — केवल सिमुलेशन — वास्तविक आपातकालीन उपयोग के लिए नहीं",
    },
  };

  function statusPictogram(color) {
    if (color === "RED") return "🛑";
    if (color === "ORANGE") return "⚠️";
    return "✅";
  }

  function render() {
    const t = I18N[lang] || I18N.te;
    document.getElementById("page-title").textContent = t.title;
    document.getElementById("page-sub").textContent = t.sub;
    document.getElementById("emerg-title").textContent = t.emerg;
    document.getElementById("med-title").textContent = t.med;
    document.getElementById("demo-banner").textContent = t.banner;

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    const alertsBox = document.getElementById("alerts-box");
    alertsBox.innerHTML = "";
    (latestAlerts || []).forEach((a) => {
      const div = document.createElement("div");
      div.className = "alert-card" + (a.severity === "critical" ? " critical" : "");
      const title = lang === "te" ? a.title_te : lang === "hi" ? a.title_hi : a.title_en;
      const msg = lang === "te" ? a.message_te : lang === "hi" ? a.message_hi : a.message_en;
      div.innerHTML = `<div style="font-weight:700;font-size:15px;">${title}</div><div style="margin-top:4px;font-size:14px;">${msg}</div>`;
      alertsBox.appendChild(div);
    });

    const grid = document.getElementById("ghat-grid");
    grid.innerHTML = "";
    ((latestGhats && latestGhats.ghats) || []).forEach((g) => {
      const name = lang === "te" ? g.name_te : lang === "hi" ? g.name_hi : g.name_en;
      const note = lang === "te" ? g.diversion_note_te : lang === "hi" ? g.diversion_note_hi : g.diversion_note_en;
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:16px;">${statusPictogram(g.color)} ${name}</strong>
          <span class="badge ${g.color}">${g.status}</span>
        </div>
        <div style="margin-top:10px;font-size:14px;">
          ${t.wait}: <strong>${g.estimated_wait_mins} ${t.mins}</strong>
        </div>
        ${note ? `<div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#FFF7DF;border:1px solid #FFB703;font-size:13px;font-weight:600;">${note}</div>` : ""}
        <div style="margin-top:10px;font-size:11px;color:#9B8E83;">
          Updated: ${new Date(g.updated_at).toLocaleTimeString()} · DEMO DATA
        </div>
      `;
      grid.appendChild(card);
    });
  }

  async function poll() {
    const t = I18N[lang] || I18N.te;
    const cachedPill = document.getElementById("cached-pill");
    try {
      const [gRes, aRes] = await Promise.all([
        fetch(`${API_BASE}/api/public/ghats`),
        fetch(`${API_BASE}/api/public/alerts`),
      ]);
      if (!gRes.ok || !aRes.ok) throw new Error("API error");
      latestGhats = await gRes.json();
      latestAlerts = (await aRes.json()).alerts || [];
      const nowStr = new Date().toLocaleTimeString();
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ghats: latestGhats, alerts: latestAlerts, time: nowStr }));
      document.getElementById("updated-at").textContent = `Updated: ${nowStr}`;
      if (latestGhats.cached_mode) {
        cachedPill.style.display = "inline";
        cachedPill.textContent = `${t.lastKnown} ${nowStr}`;
      } else {
        cachedPill.style.display = "none";
      }
      render();
    } catch {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        latestGhats = parsed.ghats;
        latestAlerts = parsed.alerts;
        cachedPill.style.display = "inline";
        cachedPill.textContent = `${t.lastKnown} ${parsed.time}`;
        render();
      }
    }
  }

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      lang = btn.dataset.lang;
      localStorage.setItem("drishti_public_lang", lang);
      render();
    });
  });

  poll();
  setInterval(poll, 5000);
})();
