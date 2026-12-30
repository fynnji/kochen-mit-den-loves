/* Kochen mit den Loves – eigenständige Version.
   Stellt dieselbe Schnittstelle bereit wie claude.ai (claude.use("db"), claude.use("user")),
   speichert aber in Supabase. Die App selbst bleibt unverändert. */
(() => {
  const SB_URL = "https://fjzoyzumgehtswkurcbv.supabase.co";
  const SB_KEY = "sb_publishable_tiW6EwizKAzpAIBy8EcBEw_LgXXYbV5"; // öffentlicher Schlüssel, Zugriff regelt die Datenbank
  const isRecovery = /type=recovery/.test(location.hash); // Link aus der „Passwort vergessen“-Mail
  const recTok = (() => { if (!isRecovery) return null; const h = new URLSearchParams(location.hash.slice(1)); const a = h.get("access_token"), r = h.get("refresh_token"); return a && r ? { access_token: a, refresh_token: r } : null; })();
  const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "kml-auth" } });
  window.__sb = sb;

  let session = null, readyRes;
  const ready = new Promise(r => (readyRes = r));
  const me = () => (session?.user?.email || "").toLowerCase();

  /* ---------- Anmeldung ---------- */
  const css = `
  #auth{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg,#faf7f2)}
  #auth[hidden],#auth form[hidden],#auth [hidden]{display:none}
  #auth form{width:min(360px,100%);display:grid;gap:12px}
  #auth h1{font:700 30px/1.1 ui-serif,"New York",Georgia,serif;margin:0 0 4px;color:var(--ink,#1b1a17)}
  #auth p{margin:0;color:var(--mute,#8f8379);font-size:15px;line-height:1.4}
  #auth input{height:50px;border-radius:14px;border:1px solid var(--line,#e7e5df);background:var(--card,#fff);color:var(--ink,#1b1a17);padding:0 14px;font:inherit;font-size:17px}
  #auth button{height:50px;border-radius:14px;border:0;font:inherit;font-size:17px;font-weight:600}
  #auth .pri{background:var(--acc,#c4402a);color:#fff}
  #auth .sec{background:none;color:var(--mute,#8f8379);font-weight:500}
  #pwX{position:absolute;top:calc(env(safe-area-inset-top) + 10px);right:12px;width:40px;height:40px;border:0;background:none;font-size:28px;line-height:1;color:var(--mute,#8f8379);padding:0}
  #auth .msg{min-height:1.4em;color:var(--acc,#c4402a)}
  #gear{position:fixed;top:calc(env(safe-area-inset-top) + 10px);right:12px;z-index:6;width:34px;height:34px;border:0;border-radius:17px;background:none;color:var(--mute,#8f8379);display:grid;place-items:center;padding:0;min-height:0}
  #gear svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #gear[hidden]{display:none}
  #dSet .who{margin:8px 0 14px;color:var(--mute,#8f8379);font-size:15px;word-break:break-all}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);

  const box = document.createElement("div");
  box.id = "auth"; box.hidden = true;
  box.innerHTML = `<form id="authF" novalidate>
    <h1>Kochen mit den Loves</h1>
    <p id="authP">Bitte melde dich an.</p>
    <input id="authE" type="email" autocomplete="username" inputmode="email" placeholder="E-Mail" autocapitalize="none" required>
    <input id="authW" type="password" autocomplete="current-password" placeholder="Passwort" required minlength="6">
    <div class="msg" id="authM" role="status"></div>
    <button class="pri" id="authGo">Anmelden</button>
    <button type="button" class="sec" id="authForgot">Passwort vergessen?</button>
    <button type="button" class="sec" id="authNew">Noch kein Konto? Konto anlegen</button>
  </form>
  <button type="button" id="pwX" aria-label="Schließen" hidden>×</button>
  <form id="pwF" novalidate hidden>
    <h1>Neues Passwort</h1>
    <p>Lege ein neues Passwort fest (mind. 6 Zeichen).</p>
    <input id="pwW" type="password" autocomplete="new-password" placeholder="Neues Passwort" required minlength="6">
    <div class="msg" id="pwM" role="status"></div>
    <button class="pri" id="pwGo">Passwort speichern</button>
  </form>`;
  let mode = "in";
  const $a = id => document.getElementById(id);
  const say = t => ($a("authM").textContent = t);
  const setMode = m => {
    mode = m;
    $a("authGo").textContent = m === "in" ? "Anmelden" : "Konto anlegen";
    $a("authNew").textContent = m === "in" ? "Noch kein Konto? Konto anlegen" : "Ich habe schon ein Konto";
    $a("authW").autocomplete = m === "in" ? "current-password" : "new-password";
    $a("authP").textContent = m === "in" ? "Bitte melde dich an." : "Lege dein Konto mit E-Mail und einem Passwort an (mind. 6 Zeichen).";
    $a("authForgot").hidden = m !== "in";
    say("");
  };
  const de = e => {
    const m = (e && e.message) || "";
    if (/Invalid login/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
    if (/not confirmed/i.test(m)) return "Bitte zuerst den Bestätigungslink in deiner E-Mail antippen.";
    if (/already registered/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.";
    if (/Password should/i.test(m)) return "Das Passwort braucht mindestens 6 Zeichen.";
    if (/rate limit|security purposes/i.test(m)) return "Zu viele Versuche. Bitte etwas warten und es dann noch einmal probieren.";
    if (/different from the old|same password/i.test(m)) return "Bitte ein anderes Passwort als das bisherige wählen.";
    if (/fetch|network/i.test(m)) return "Keine Verbindung. Bist du online?";
    if (/session missing|expired|invalid.*(token|link)/i.test(m)) return "Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt. Bitte in der App noch einmal auf „Passwort vergessen?“ tippen und den neuen Link gleich öffnen.";
    return "Das hat nicht geklappt: " + m;
  };

  function showPwForm() {
    box.hidden = false; $a("authF").hidden = true; $a("pwF").hidden = false;
    setTimeout(() => $a("pwW").focus(), 50);
  }
  function mountAuth() {
    document.body.append(box);
    $a("pwX").onclick = () => { $a("pwX").hidden = true; $a("pwF").hidden = true; $a("authF").hidden = false; box.hidden = true; };
    $a("authForgot").onclick = async () => {
      const email = $a("authE").value.trim();
      if (!email) { say("Bitte zuerst oben deine E-Mail eintragen, dann noch einmal auf „Passwort vergessen?“ tippen."); $a("authE").focus(); return; }
      $a("authForgot").disabled = true; say("");
      try {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
        if (error) throw error;
        say("Wir haben dir eine E-Mail geschickt. Tippe auf den Link darin und lege ein neues Passwort fest. Danach meldest du dich hier mit dem neuen Passwort an.");
      } catch (err) { say(de(err)); }
      finally { $a("authForgot").disabled = false; }
    };
    $a("pwF").onsubmit = async e => {
      e.preventDefault();
      const pw = $a("pwW").value, m = t => ($a("pwM").textContent = t);
      if ($a("pwF").dataset.done) { $a("pwX").hidden = true; $a("pwF").hidden = true; $a("authF").hidden = false; recovering = false; if (session) onSession(session); else setMode("in"); return; }
      if (pw.length < 6) { m("Das Passwort braucht mindestens 6 Zeichen."); return; }
      $a("pwGo").disabled = true; m("");
      try {
        let cur = null; try { cur = (await sb.auth.getSession()).data.session; } catch (e) {}
        if (!cur && recTok) { const r = await sb.auth.setSession(recTok); if (r.error) throw r.error; }
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) throw error;
        $a("pwF").dataset.done = "1"; $a("pwW").hidden = true; $a("pwGo").textContent = "Weiter";
        $a("pwF").querySelector("p").textContent = "";
        m(navigator.standalone === true ? "Neues Passwort gespeichert." : "Neues Passwort gespeichert. Wenn du die App über das Symbol auf dem Home-Bildschirm nutzt, melde dich dort jetzt mit dem neuen Passwort an.");
      } catch (err) { m(de(err)); }
      finally { $a("pwGo").disabled = false; }
    };
    $a("authNew").onclick = () => setMode(mode === "in" ? "up" : "in");
    $a("authF").onsubmit = async e => {
      e.preventDefault();
      const email = $a("authE").value.trim(), password = $a("authW").value;
      if (!email || password.length < 6) { say("Bitte E-Mail und Passwort (mind. 6 Zeichen) eingeben."); return; }
      $a("authGo").disabled = true; say("");
      try {
        if (mode === "in") {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
        } else {
          const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } });
          if (error) throw error;
          if (!data.session) { setMode("in"); $a("authE").value = email; say("Fast geschafft: Tippe auf den Link in der E-Mail, die du gleich bekommst, und melde dich dann hier an."); }
        }
      } catch (err) { say(de(err)); }
      finally { $a("authGo").disabled = false; }
    };
  }

  /* kleines Zahnrad oben rechts: Konto und Abmelden */
  function mountGear() {
    const g = document.createElement("button");
    g.id = "gear"; g.type = "button"; g.setAttribute("aria-label", "Einstellungen"); g.hidden = true;
    g.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
    const d = document.createElement("dialog");
    d.id = "dSet"; d.className = "mini";
    d.innerHTML = `<div class="mhead"><p><b>Einstellungen</b></p><button type="button" class="x" data-close aria-label="Schließen">×</button></div>
      <div class="who" id="setWho"></div>
      <div class="minib"><button type="button" id="setPw">Passwort ändern</button><button type="button" id="setOut">Abmelden</button></div>`;
    document.body.append(g, d);
    g.onclick = () => { $a("setWho").textContent = "Angemeldet als " + (session?.user?.email || ""); d.showModal(); };
    d.addEventListener("click", e => { if (e.target.closest("[data-close]") || e.target === d) d.close(); });
    $a("setPw").onclick = () => {
      d.close(); const f = $a("pwF"); delete f.dataset.done; $a("pwW").hidden = false; $a("pwW").value = ""; $a("pwM").textContent = "";
      $a("pwGo").textContent = "Passwort speichern"; f.querySelector("p").textContent = "Lege ein neues Passwort fest (mind. 6 Zeichen).";
      showPwForm(); $a("pwX").hidden = false;
    };
    $a("setOut").onclick = async () => { d.close(); try { await flush(); } catch (e) {} Object.keys(localStorage).filter(k => k.startsWith("kml-cache:") || k.startsWith("kml-outbox:")).forEach(k => localStorage.removeItem(k)); await sb.auth.signOut(); location.reload(); };
  }

  let recovering = isRecovery;
  async function onSession(s) {
    session = s;
    if (recovering && s) { showPwForm(); return; }
    if (!s) { box.hidden = false; $a("gear") && ($a("gear").hidden = true); return; }
    // nur freigeschaltete Konten (Tabelle members) sehen die Daten
    let data = null, error = true;
    if (navigator.onLine) { try { ({ data, error } = await sb.from("members").select("email").limit(1)); } catch (e) { error = e; } }
    if (!error && (!data || !data.length)) {
      box.hidden = false; setMode("in");
      say("Dieses Konto ist noch nicht freigeschaltet. Bitte Fynn Bescheid geben.");
      await sb.auth.signOut(); session = null; return;
    }
    box.hidden = true; $a("gear").hidden = false;
    readyRes();
  }

  // ohne Netz: die zuletzt gespeicherte Anmeldung weiterverwenden
  const storedSession = () => { try { const j = JSON.parse(localStorage.getItem("kml-auth") || "null"); return j && j.user && j.user.email ? j : null; } catch (e) { return null; } };

  // Freigabe im Hintergrund prüfen (blockiert den Start nicht)
  async function memberCheck() {
    if (!navigator.onLine) return;
    let data = null, error = true;
    try { ({ data, error } = await sb.from("members").select("email").limit(1)); } catch (e) { error = e; }
    if (!error && (!data || !data.length)) { await sb.auth.signOut(); location.reload(); }
  }
  // neue App-Version: beim nächsten Öffnen (zurück aus dem Hintergrund) still neu laden
  let upd = false;
  navigator.serviceWorker?.addEventListener("message", e => { if (e.data && e.data.kml === "update") upd = true; });
  addEventListener("visibilitychange", () => { if (upd && document.visibilityState === "visible") location.reload(); });

  addEventListener("DOMContentLoaded", async () => {
    mountAuth(); mountGear();
    // Schnellstart: mit gespeicherter Anmeldung sofort loslegen, Rest im Hintergrund
    const st0 = storedSession();
    if (st0 && !recovering) {
      session = st0; box.hidden = true; $a("gear").hidden = false; readyRes();
      let s = null;
      try { const { data } = await sb.auth.getSession(); s = data.session; } catch (e) {}
      if (s) { session = s; memberCheck(); }
      else if (navigator.onLine) { try { await fetch(SB_URL + "/auth/v1/health", { method: "HEAD" }); box.hidden = false; setMode("in"); $a("gear").hidden = true; session = null; } catch (e) {} }
      sb.auth.onAuthStateChange((ev, s) => {
        if (ev === "PASSWORD_RECOVERY") { recovering = true; session = s; showPwForm(); }
        else if (ev === "SIGNED_IN" && !session) { session = s; box.hidden = true; location.reload(); }
        else if (ev === "SIGNED_OUT") { session = null; box.hidden = false; }
        else if (s) session = s;
      });
      return;
    }
    let s = null;
    try { const { data } = await sb.auth.getSession(); s = data.session; } catch (e) {}
    if (!s && !navigator.onLine) s = storedSession();
    if (!s) { const st = storedSession(); if (st) { try { const r = await fetch(SB_URL + "/auth/v1/health", { method: "HEAD" }); void r; } catch (e) { s = st; } } }
    await onSession(s);
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === "PASSWORD_RECOVERY") { recovering = true; session = s; showPwForm(); }
      else if (ev === "SIGNED_IN" && !session) onSession(s);
      else if (ev === "SIGNED_OUT") { session = null; box.hidden = false; }
      else if (s) session = s;
    });
  });

  /* ---------- Datenbank: gleiche Form wie claude.use("db") ---------- */
  const colKey = p => (p.startsWith("data/users/") ? "mine" : p);
  const subs = new Map(); // col -> {map, fns}
  /* Zwischenspeicher auf dem Gerät, damit die App auch ohne Netz (Flugmodus) alles zeigt */
  const ck = c => "kml-cache:" + me() + ":" + c;
  const saveCache = c => { try { const s = subs.get(c); localStorage.setItem(ck(c), JSON.stringify([...s.map])); } catch (e) {} };
  const readCache = c => { try { const j = localStorage.getItem(ck(c)); return j ? new Map(JSON.parse(j)) : null; } catch (e) { return null; } };
  /* Änderungen ohne Netz: hier sammeln und später nachschicken */
  const OB = () => "kml-outbox:" + me();
  const outbox = () => { try { return JSON.parse(localStorage.getItem(OB()) || "[]"); } catch (e) { return []; } };
  const setOutbox = a => { try { localStorage.setItem(OB(), JSON.stringify(a)); } catch (e) {} };
  const queue = op => { const a = outbox().filter(o => !(o.col === op.col && o.id === op.id)); a.push(op); setOutbox(a); };
  const applyPending = (c, map) => { for (const o of outbox()) if (o.col === c) { if (o.del) map.delete(o.id); else map.set(o.id, o.data); } };
  let flushing = false;
  async function flush() {
    if (flushing || !session || !navigator.onLine) return;
    flushing = true;
    try {
      for (const o of outbox()) {
        const r = o.del
          ? await sb.from("docs").delete().eq("col", o.col).eq("id", o.id)
          : await sb.from("docs").upsert({ col: o.col, id: o.id, data: o.data, owner: o.col === "mine" ? me() : null });
        if (r.error) { if (/fetch|network/i.test(r.error.message || "")) break; }
        setOutbox(outbox().filter(x => !(x.col === o.col && x.id === o.id && x.t === o.t)));
      }
    } catch (e) {} finally { flushing = false; }
  }
  const netErr = e => !navigator.onLine || /fetch|network|load failed/i.test((e && e.message) || String(e || ""));
  const emit = c => { const s = subs.get(c); if (!s) return; const snap = { docs: [...s.map].map(([id, data]) => ({ id, data })) }; s.fns.forEach(f => { try { f(snap) } catch (e) { console.error(e) } }); };

  async function load(c, onErr) {
    const s = subs.get(c), rows = [];
    for (let from = 0; ; from += 1000) {
      let data, error;
      try { ({ data, error } = await sb.from("docs").select("id,data,owner").eq("col", c).range(from, from + 999)); } catch (e) { error = e; }
      if (error) { if (!(s.cached && netErr(error))) onErr && onErr(error); return; }
      rows.push(...data); if (data.length < 1000) break;
    }
    s.map = new Map(rows.filter(r => c !== "mine" || (r.owner || "").toLowerCase() === me()).map(r => [r.id, r.data]));
    applyPending(c, s.map); s.cached = true; saveCache(c);
    emit(c);
  }

  let chan = null;
  function live() {
    if (chan) return;
    chan = sb.channel("docs-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "docs" }, pl => {
        const del = pl.eventType === "DELETE", r = del ? pl.old : pl.new;
        if (!r || !subs.has(r.col)) return;
        if (!del && r.col === "mine" && (r.owner || "").toLowerCase() !== me()) return;
        const s = subs.get(r.col);
        if (del) s.map.delete(r.id); else s.map.set(r.id, r.data);
        saveCache(r.col); emit(r.col);
      })
      .subscribe();
  }
  // iOS trennt die Live-Verbindung im Hintergrund: beim Zurückkommen alles neu laden
  const resync = async () => { if (!session || !navigator.onLine) return; live(); await flush(); for (const c of subs.keys()) load(c); };
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") resync(); });
  addEventListener("online", async () => {
    if (session && !session.access_token) { try { const { data } = await sb.auth.getSession(); if (data.session) session = data.session; } catch (e) {} }
    resync();
  });

  const db = {
    collection(path) {
      const c = colKey(path);
      return {
        onSnapshot(fn, onErr) {
          if (!subs.has(c)) {
            const m = readCache(c), s = { map: m || new Map(), fns: new Set(), cached: !!m };
            if (m) applyPending(c, s.map);
            subs.set(c, s);
          }
          const s = subs.get(c); s.fns.add(fn);
          if (s.cached) setTimeout(() => { if (s.fns.has(fn)) try { fn({ docs: [...s.map].map(([id, data]) => ({ id, data })) }) } catch (e) { console.error(e) } }, 0);
          if (navigator.onLine) { live(); flush().then(() => load(c, onErr)); }
          else if (!s.cached) onErr && onErr(new Error("offline"));
          return () => subs.get(c)?.fns.delete(fn);
        },
        doc(id) {
          return {
            async set(o) {
              const data = JSON.parse(JSON.stringify(o));
              const local = () => { const s = subs.get(c); if (s) { s.map.set(id, data); saveCache(c); emit(c); } };
              if (navigator.onLine) {
                let error;
                try { ({ error } = await sb.from("docs").upsert({ col: c, id, data, owner: c === "mine" ? me() : null })); } catch (e) { error = e; }
                if (!error) { local(); return; }
                if (!netErr(error)) throw error;
              }
              queue({ col: c, id, data, t: Date.now() }); local();
            },
            async delete() {
              const local = () => { const s = subs.get(c); if (s) { s.map.delete(id); saveCache(c); emit(c); } };
              if (navigator.onLine) {
                let error;
                try { ({ error } = await sb.from("docs").delete().eq("col", c).eq("id", id)); } catch (e) { error = e; }
                if (!error) { local(); return; }
                if (!netErr(error)) throw error;
              }
              queue({ col: c, id, del: true, t: Date.now() }); local();
            }
          };
        }
      };
    }
  };
  const user = { id: async () => me() || null };

  /* Tägliche Sicherung: Wer die App am Tag zuerst öffnet, legt eine Kopie aller gemeinsamen Daten ab (col "backup", id = Datum).
     Die letzten 30 Tage bleiben erhalten. „Nur ich“-Einträge kommen nicht hinein. */
  let backedUp = false;
  async function dailyBackup() {
    if (backedUp || !session || !navigator.onLine) return; backedUp = true;
    try {
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const ex = await sb.from("docs").select("id").eq("col", "backup").eq("id", day);
      if (ex.error || (ex.data && ex.data.length)) return;
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from("docs").select("col,id,data").in("col", ["recipes", "ingredients", "plan", "items", "sections"]).range(from, from + 999);
        if (error) return; rows.push(...data); if (data.length < 1000) break;
      }
      if (!rows.length) return;
      await sb.from("docs").upsert({ col: "backup", id: day, data: { at: d.toISOString(), by: me(), rows }, owner: null });
      const old = new Date(d); old.setDate(old.getDate() - 30);
      const cut = `${old.getFullYear()}-${String(old.getMonth() + 1).padStart(2, "0")}-${String(old.getDate()).padStart(2, "0")}`;
      await sb.from("docs").delete().eq("col", "backup").lt("id", cut);
    } catch (e) { backedUp = false; }
  }
  ready.then(() => setTimeout(dailyBackup, 8000));
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { backedUp = false; setTimeout(dailyBackup, 8000); } });

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

  window.claude = { use: async n => { await ready; return n === "db" ? db : n === "user" ? user : null; } };
})();
