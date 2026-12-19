// Feedback button + dialog, shared by every page. Posts to /api/feedback (write-only).
(function () {
  const css = `.fb-btn{position:fixed;right:14px;bottom:14px;z-index:40;background:#d7141a;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:700 14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.4);cursor:pointer}
  .fb-dlg{border:1px solid #333;border-radius:12px;background:#1a1a1a;color:#eee;max-width:440px;width:calc(100% - 28px);padding:18px;font:15px/1.45 system-ui}
  .fb-dlg::backdrop{background:rgba(0,0,0,.6)} .fb-dlg h2{margin:0 0 4px;font-size:19px} .fb-dlg p{margin:0 0 12px;color:#9a9a9a;font-size:13.5px}
  .fb-dlg select,.fb-dlg textarea,.fb-dlg input{width:100%;box-sizing:border-box;background:#0d0d0d;color:#eee;border:1px solid #444;border-radius:8px;padding:9px;font:inherit;margin-bottom:10px}
  .fb-dlg textarea{min-height:120px;resize:vertical} .fb-row{display:flex;gap:8px;justify-content:flex-end}
  .fb-row button{border-radius:8px;padding:8px 14px;font:700 14px system-ui;cursor:pointer;border:1px solid #444;background:#262626;color:#eee}
  .fb-row .send{background:#d7141a;border-color:#d7141a;color:#fff} .fb-msg{font-size:13.5px;margin:0 0 10px;min-height:1em}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);
  const btn = document.createElement("button"); btn.className = "fb-btn"; btn.textContent = "Feedback"; document.body.append(btn);
  const d = document.createElement("dialog"); d.className = "fb-dlg";
  d.innerHTML = `<form method="dialog"><h2>Tell us what you think</h2>
    <p>Bugs, ideas, or something the AI got wrong. Goes privately to the AVPP team; it isn't shown publicly.</p>
    <select name="category"><option value="idea">Idea or suggestion</option><option value="bug">Something broke</option><option value="content">The AI or the content got something wrong</option><option value="other">Other</option></select>
    <textarea name="text" placeholder="What happened, or what would make this better?" maxlength="4000" required></textarea>
    <input name="contact" placeholder="Email or name if you'd like a reply (optional)" maxlength="200">
    <div class="fb-msg"></div>
    <div class="fb-row"><button value="cancel" formnovalidate>Close</button><button class="send" value="send">Send</button></div></form>`;
  document.body.append(d);
  btn.onclick = () => { d.querySelector(".fb-msg").textContent = ""; d.showModal(); };
  d.querySelector("form").addEventListener("submit", async (e) => {
    if (e.submitter?.value !== "send") return;
    e.preventDefault();
    const f = new FormData(e.target), msg = d.querySelector(".fb-msg");
    const m = location.pathname.match(/^\/s\/(\d{4})/);
    msg.textContent = "Sending…";
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ category: f.get("category"), text: f.get("text"), contact: f.get("contact"), session: m ? m[1] : null, page: location.pathname }) });
      const j = await r.json();
      if (r.ok) { msg.textContent = "Thank you, that's been sent."; e.target.reset(); setTimeout(() => d.close(), 1200); }
      else msg.textContent = j.error || "Couldn't send, sorry.";
    } catch { msg.textContent = "Couldn't send (offline?)."; }
  });
})();
