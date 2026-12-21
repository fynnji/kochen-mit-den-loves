/* Kochen mit den Loves – eigenständige Version.
   Stellt dieselbe Schnittstelle bereit wie claude.ai (claude.use("db"), claude.use("user")),
   speichert aber in Supabase. Die App selbst bleibt unverändert. */
(() => {
  const SB_URL = "https://fjzoyzumgehtswkurcbv.supabase.co";
  const SB_KEY = "sb_publishable_tiW6EwizKAzpAIBy8EcBEw_LgXXYbV5"; // öffentlicher Schlüssel, Zugriff regelt die Datenbank
  const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "kml-auth" } });
  window.__sb = sb;

  let session = null, readyRes;
  const ready = new Promise(r => (readyRes = r));
  const me = () => (session?.user?.email || "").toLowerCase();

  /* ---------- Anmeldung ---------- */
  const css = `
  #auth{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg,#faf7f2)}
  #auth[hidden]{display:none}
  #auth form{width:min(360px,100%);display:grid;gap:12px}
  #auth h1{font:700 30px/1.1 ui-serif,"New York",Georgia,serif;margin:0 0 4px;color:var(--ink,#1b1a17)}
  #auth p{margin:0;color:var(--mute,#8f8379);font-size:15px;line-height:1.4}
  #auth input{height:50px;border-radius:14px;border:1px solid var(--line,#e7e5df);background:var(--card,#fff);color:var(--ink,#1b1a17);padding:0 14px;font:inherit;font-size:17px}
  #auth button{height:50px;border-radius:14px;border:0;font:inherit;font-size:17px;font-weight:600}
  #auth .pri{background:var(--acc,#c4402a);color:#fff}
  #auth .sec{background:none;color:var(--mute,#8f8379);font-weight:500}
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
    <button type="button" class="sec" id="authNew">Noch kein Konto? Konto anlegen</button>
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
    say("");
  };
  const de = e => {
    const m = (e && e.message) || "";
    if (/Invalid login/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
    if (/not confirmed/i.test(m)) return "Bitte zuerst den Bestätigungslink in deiner E-Mail antippen.";
    if (/already registered/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.";
    if (/Password should/i.test(m)) return "Das Passwort braucht mindestens 6 Zeichen.";
    if (/rate limit/i.test(m)) return "Zu viele Versuche. Bitte kurz warten.";
    if (/fetch|network/i.test(m)) return "Keine Verbindung. Bist du online?";
    return "Das hat nicht geklappt: " + m;
  };

  function mountAuth() {
    document.body.append(box);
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
      <div class="minib"><button type="button" id="setOut">Abmelden</button></div>`;
    document.body.append(g, d);
    g.onclick = () => { $a("setWho").textContent = "Angemeldet als " + (session?.user?.email || ""); d.showModal(); };
    d.addEventListener("click", e => { if (e.target.closest("[data-close]") || e.target === d) d.close(); });
    $a("setOut").onclick = async () => { d.close(); await sb.auth.signOut(); location.reload(); };
  }

  async function onSession(s) {
    session = s;
    if (!s) { box.hidden = false; $a("gear") && ($a("gear").hidden = true); return; }
    // nur freigeschaltete Konten (Tabelle members) sehen die Daten
    const { data, error } = await sb.from("members").select("email").limit(1);
    if (!error && (!data || !data.length)) {
      box.hidden = false; setMode("in");
      say("Dieses Konto ist noch nicht freigeschaltet. Bitte Fynn Bescheid geben.");
      await sb.auth.signOut(); session = null; return;
    }
    box.hidden = true; $a("gear").hidden = false;
    readyRes();
  }

  addEventListener("DOMContentLoaded", async () => {
    mountAuth(); mountGear();
    const { data } = await sb.auth.getSession();
    await onSession(data.session);
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === "SIGNED_IN" && !session) onSession(s);
      else if (ev === "SIGNED_OUT") { session = null; box.hidden = false; }
      else if (s) session = s;
    });
  });

  /* ---------- Datenbank: gleiche Form wie claude.use("db") ---------- */
  const colKey = p => (p.startsWith("data/users/") ? "mine" : p);
  const subs = new Map(); // col -> {map, fns}
  const emit = c => { const s = subs.get(c); if (!s) return; const snap = { docs: [...s.map].map(([id, data]) => ({ id, data })) }; s.fns.forEach(f => { try { f(snap) } catch (e) { console.error(e) } }); };

  async function load(c, onErr) {
    const s = subs.get(c), rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("docs").select("id,data,owner").eq("col", c).range(from, from + 999);
      if (error) { onErr && onErr(error); return; }
      rows.push(...data); if (data.length < 1000) break;
    }
    s.map = new Map(rows.filter(r => c !== "mine" || (r.owner || "").toLowerCase() === me()).map(r => [r.id, r.data]));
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
        emit(r.col);
      })
      .subscribe();
  }
  // iOS trennt die Live-Verbindung im Hintergrund: beim Zurückkommen alles neu laden
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && session) for (const c of subs.keys()) load(c); });
  addEventListener("online", () => { if (session) for (const c of subs.keys()) load(c); });

  const db = {
    collection(path) {
      const c = colKey(path);
      return {
        onSnapshot(fn, onErr) {
          if (!subs.has(c)) subs.set(c, { map: new Map(), fns: new Set() });
          subs.get(c).fns.add(fn); live(); load(c, onErr);
          return () => subs.get(c)?.fns.delete(fn);
        },
        doc(id) {
          return {
            async set(o) {
              const row = { col: c, id, data: o, owner: c === "mine" ? me() : null };
              const { error } = await sb.from("docs").upsert(row);
              if (error) throw error;
              const s = subs.get(c); if (s) { s.map.set(id, JSON.parse(JSON.stringify(o))); emit(c); }
            },
            async delete() {
              const { error } = await sb.from("docs").delete().eq("col", c).eq("id", id);
              if (error) throw error;
              const s = subs.get(c); if (s) { s.map.delete(id); emit(c); }
            }
          };
        }
      };
    }
  };
  const user = { id: async () => me() || null };

  window.claude = { use: async n => { await ready; return n === "db" ? db : n === "user" ? user : null; } };
})();
