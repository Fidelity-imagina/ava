"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, useToast } from "@fidelity-imagina/ui";
import { AvaMark } from "@/components/AvaMark";
import { SourceDetail } from "@/components/SourceDetail";
import { KIND_LABEL, ownedBy, type Answer, type Source } from "@/lib/answer";
import { introSeen } from "@/lib/introSeen";

// An answer is kept with its chat, so it reads the same when reopened. A reply with neither an answer nor an error is from
// before 22 Dec 2026, when AVA matched words against sample items; those are gone, and the chat says so.
type AiMsg = { role: "ai"; answer?: Answer; error?: string };
type Msg = { role: "user"; text: string } | AiMsg;
interface Chat { id: string; title: string; updated: number; messages: Msg[] }

// History stays in the browser; if storage is blocked it lives in memory for the visit.
const KEY = "ava-chats-v2";
const store = {
  get(): Chat[] {
    try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as Chat[]) : []; } catch { return []; }
  },
  set(chats: Chat[]) {
    try { localStorage.setItem(KEY, JSON.stringify(chats)); } catch { /* memory only */ }
  },
};

const when = (ts: number) => {
  const a = new Date(ts), b = new Date();
  if (a.toDateString() === b.toDateString()) return "Today";
  if (new Date(b.getTime() - 86400000).toDateString() === a.toDateString()) return "Yesterday";
  return a.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};

const sourcesOf = (m: AiMsg): Source[] => m.answer?.sources ?? [];

/** The chat so far as AVA needs it: questions she answered, and what she said. */
const turnsOf = (messages: Msg[]) => messages.flatMap((m, i) => {
  const reply = messages[i + 1];
  if (m.role !== "user" || reply?.role !== "ai" || !reply.answer) return [];
  return [{ question: m.text, answer: reply.answer.chat || reply.answer.statements.map((s) => s.text).join(" ") || "I don't have that information." }];
}).slice(-6);

async function askAva(question: string, history: { question: string; answer: string }[]): Promise<AiMsg> {
  try {
    const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, history }), signal: AbortSignal.timeout(110_000) });
    const body = (await res.json()) as Answer & { error?: string };
    return res.ok ? { role: "ai", answer: body } : { role: "ai", error: body.error ?? "Something went wrong while looking." };
  } catch {
    return { role: "ai", error: "Something went wrong while looking." };
  }
}

/** Passes on what someone says AVA is missing or has wrong. The error to show, or null when it's saved. */
async function sendGap(gap: { kind: "missing" | "wrong"; question: string; answer: string; sources: string[] }): Promise<string | null> {
  try {
    const res = await fetch("/api/gaps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(gap), signal: AbortSignal.timeout(20_000) });
    return res.ok ? null : ((await res.json()) as { error?: string }).error ?? "That didn't go through. Try again.";
  } catch {
    return "That didn't go through. Try again.";
  }
}

/** The question an answer belongs to: the last thing they said before it. */
const questionFor = (messages: Msg[], i: number) => {
  for (let k = i - 1; k >= 0; k--) { const m = messages[k]; if (m.role === "user") return m.text; }
  return "";
};

/** How an answer is shown: still checking, words arriving, or already settled (an opened chat). */
type Mode = "thinking" | "streaming" | "static";

export function ChatView({ firstName, initialQuestion }: { firstName: string; initialQuestion?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [chats, setChats] = useState<Chat[]>([]);
  const [curId, setCurId] = useState<string | null>(null);
  const [live, setLive] = useState<{ idx: number; mode: "thinking" | "streaming" } | null>(null);
  const [panel, setPanel] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const asked = useRef(false);

  const cur = chats.find((c) => c.id === curId) ?? null;
  const busy = live !== null;

  const scrollDown = useCallback(() => {
    const t = thread.current;
    if (t) t.scrollTop = t.scrollHeight;
  }, []);

  /* Sources are numbered across the whole chat, so a citation in a later answer never reuses a number. */
  const { sources, bases } = useMemo(() => {
    const sources: Source[] = [];
    const bases: Record<number, number> = {};
    cur?.messages.forEach((m, i) => {
      if (m.role !== "ai") return;
      bases[i] = sources.length;
      sources.push(...sourcesOf(m));
    });
    return { sources, bases };
  }, [cur]);

  const save = useCallback((next: Chat[]) => { setChats(next); store.set(next); }, []);

  const ask = useCallback((raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    // If the page closes before AVA answers, this is what the chat keeps.
    const messages: Msg[] = [...(cur?.messages ?? []), { role: "user", text: q }, { role: "ai", error: "The page closed before I finished." }];
    const chat: Chat = cur
      ? { ...cur, messages, updated: Date.now() }
      : { id: "c" + Date.now(), title: q.length > 52 ? q.slice(0, 50) + "…" : q, updated: Date.now(), messages };
    save([chat, ...chats.filter((c) => c.id !== chat.id)]);
    setCurId(chat.id);
    setPanel(null);
    setText("");
    const idx = messages.length - 1;
    setLive({ idx, mode: "thinking" });
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pause = new Promise((r) => setTimeout(r, reduce ? 0 : 900));
    Promise.all([askAva(q, turnsOf(cur?.messages ?? [])), pause]).then(([reply]) => {
      setChats((all) => {
        const next = all.map((c) => (c.id !== chat.id ? c : { ...c, messages: c.messages.map((m, i) => (i === idx ? reply : m)) }));
        store.set(next);
        return next;
      });
      setLive((l) => (l ? { ...l, mode: "streaming" } : l));
    });
  }, [busy, chats, cur, save]);

  /* First load: history from the browser, the first-visit introduction, and a question handed over in the address (?ask=). */
  useEffect(() => {
    if (!initialQuestion && !introSeen.get()) { router.replace("/intro"); return; }
    let stale = false;
    queueMicrotask(() => { if (stale) return; setChats(store.get()); setReady(true); });
    return () => { stale = true; };
    // Once, on arrival: clearing ?ask= after the question is asked must not re-run the first-visit check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !initialQuestion || asked.current) return;
    asked.current = true;
    ask(initialQuestion);
    router.replace("/");
  }, [ready, initialQuestion, ask, router]);

  useEffect(() => { scrollDown(); }, [cur?.messages.length, live?.mode, scrollDown]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 132) + "px";
  }, [text]);

  const start = () => { if (busy) return; setCurId(null); setPanel(null); };
  const open = (id: string) => { if (busy) return; setCurId(id); setPanel(null); if (thread.current) thread.current.scrollTop = 0; };
  const remove = (id: string) => {
    if (busy) return;
    save(chats.filter((c) => c.id !== id));
    if (curId === id) setCurId(null);
    toast({ kind: "info", label: "Deleted", message: "That chat is gone." });
  };

  if (!ready) return null;

  return (
    <div className="chat-app">
      <aside className="rail" aria-label="Your chats">
        <Button variant="ghost" className="rail__new" onClick={start}><span>New chat</span><span aria-hidden="true">+</span></Button>
        <div>
          <span className="label">Your chats</span>
          <div className="hist">
            {chats.length === 0 && <p className="meta hist__empty">Your chats will show up here.</p>}
            {chats.map((c) => {
              const n = c.messages.filter((m) => m.role === "user").length;
              const on = c.id === curId;
              return (
                <div key={c.id} className={`chat-row${on ? " on" : ""}`}>
                  <button className="chat-row__btn" onClick={() => open(c.id)} aria-current={on ? "true" : undefined}>
                    <span className="chat-row__t">{c.title}</span>
                    <span className="meta">{when(c.updated)} &middot; {n} {n === 1 ? "question" : "questions"}</span>
                  </button>
                  <button className="chat-row__x" onClick={() => remove(c.id)} aria-label={`Delete chat: ${c.title}`}>&times;</button>
                </div>
              );
            })}
          </div>
        </div>
        <div className="rail__foot">
          <span className="meta">Answers come from Knowledge Studios</span>
        </div>
      </aside>

      <section id="main" className="chat">
        <div className="thread" ref={thread}>
          <div className="col">
            {!cur && (
              <>
                <div className="rise" style={{ "--i": 0 } as React.CSSProperties}><AvaMark large /></div>
                <h1 className="hero-title rise" style={{ "--i": 1, maxWidth: "none" } as React.CSSProperties}>Hi, {firstName}.</h1>
                <p className="lede rise" style={{ "--i": 2 } as React.CSSProperties}>What would you like to know? Ask me anything about how imagina thinks, works and builds.</p>
                <div className="notes rise" style={{ "--i": 3, marginTop: 24 } as React.CSSProperties}>
                  <a className="link" href="/brain" target="_blank" rel="noreferrer">See what I know, in Knowledge Studios</a>
                </div>
              </>
            )}
            {cur?.messages.map((m, i) => {
              if (m.role === "user") {
                return (
                  <div key={i} className={`msg msg--user${live && i === live.idx - 1 ? " rise" : ""}`}>
                    <span className="label">You</span>
                    <div className="body">{m.text}</div>
                  </div>
                );
              }
              const mode: Mode = live?.idx === i ? live.mode : "static";
              return (
                <AiMessage
                  key={i}
                  msg={m}
                  question={questionFor(cur.messages, i)}
                  base={bases[i] ?? 0}
                  mode={mode}
                  activeSource={panel}
                  onCite={(n) => setPanel((p) => (p === n ? null : n))}
                  onTick={scrollDown}
                  onDone={() => setLive(null)}
                />
              );
            })}
          </div>
        </div>

        <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <div className="box">
            <textarea
              ref={field}
              rows={1}
              value={text}
              placeholder="Ask AVA anything"
              aria-label="Ask AVA a question"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }}
            />
            <Button variant="primary" type="submit" disabled={busy || !text.trim()}>Ask</Button>
          </div>
          <p className="meta">AVA shows her sources. If she doesn&apos;t know, she&apos;ll say so.</p>
        </form>

        <aside className={`src-panel${panel !== null ? " on" : ""}`} aria-label="Source details" aria-hidden={panel === null} inert={panel === null}>
          {panel !== null && sources[panel] && <SourceDetail source={sources[panel]} label={`Source ${panel + 1}`} onClose={() => setPanel(null)} />}
        </aside>
      </section>
    </div>
  );
}

function AiMessage({ msg, question, base, mode, activeSource, onCite, onTick, onDone }: {
  msg: AiMsg;
  /** What was asked, sent along when they report a gap. */
  question: string;
  base: number;
  mode: Mode;
  activeSource: number | null;
  onCite: (n: number) => void;
  onTick: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [logged, setLogged] = useState<"no" | "sending" | "yes">("no");
  const hits = useMemo(() => sourcesOf(msg), [msg]);
  const parts = useMemo(() => {
    const out: ({ t: string } | { c: number })[] = [];
    msg.answer?.chat?.split(/\s+/).forEach((t) => out.push({ t }));
    msg.answer?.statements.forEach((s) => { s.text.split(" ").forEach((t) => out.push({ t })); s.sources.forEach((c) => out.push({ c: base + c })); });
    return out;
  }, [msg, base]);
  const chat = !!msg.answer?.chat;
  const missing = msg.answer?.missing;
  const unreachable = msg.answer?.unreachable ?? [];
  const unverified = hits.some((h) => !h.verified);

  async function report(kind: "missing" | "wrong") {
    setLogged("sending");
    const error = await sendGap({ kind, question, answer: msg.answer?.statements.map((s) => s.text).join(" ") ?? "", sources: hits.map((h) => h.title) });
    setLogged(error ? "no" : "yes");
    if (error) toast({ kind: "error", label: "Not sent", message: error });
    else toast({ kind: "success", label: kind === "missing" ? "Gap logged" : "Flagged", message: "It's with the people who look after what I know." });
  }

  const animated = mode !== "static";
  const [shown, setShown] = useState(animated ? 0 : parts.length);
  const [landed, setLanded] = useState(!animated);
  const after = landed || (mode === "streaming" && !parts.length);

  /* Words arrive one by one while "streaming"; the sources and notes settle in once the last one lands. */
  useEffect(() => {
    if (mode !== "streaming") return;
    if (!parts.length) { onDone(); return; }
    let i = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(() => {
      i = reduce ? parts.length : i + 1;
      setShown(i);
      onTick();
      if (i >= parts.length) { clearInterval(timer); requestAnimationFrame(() => { setLanded(true); onDone(); }); }
    }, 28);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div className={`msg msg--ai${animated ? " rise" : ""}`}>
      <span className="label"><AvaMark />AVA</span>
      <div className="body">
        {mode === "thinking" && <div className="checking"><span className="meta thinking">Checking what I know</span></div>}
        {mode !== "thinking" && msg.error && <p>I couldn&apos;t look that up just now, so I can&apos;t say either way. Try again in a moment.</p>}
        {mode !== "thinking" && !msg.error && !msg.answer && <p>I answered this from sample text I no longer use. Ask me again and I&apos;ll look in Knowledge Studios.</p>}
        {mode !== "thinking" && msg.answer && !parts.length && <p>I&apos;m sorry, I can&apos;t help with that one. It isn&apos;t in the knowledge I have, and I&apos;d rather tell you that than point you the wrong way.</p>}
        {mode !== "thinking" && parts.length > 0 && (
          <p>
            {parts.slice(0, shown).map((p, i) =>
              "c" in p ? (
                <Fragment key={i}><button className={`cite${animated ? " w" : ""}${activeSource === p.c ? " on" : ""}`} onClick={() => onCite(p.c)} aria-label={`Source ${p.c + 1}`}>{p.c + 1}</button>{" "}</Fragment>
              ) : (
                <span key={i} className={animated ? "w" : undefined}>{p.t} </span>
              ),
            )}
          </p>
        )}
      </div>
      {mode !== "thinking" && (
        <div className={`after${after ? " on" : ""}`}>
          {!msg.answer ? (
            msg.error && <div className="notes"><span className="meta">{msg.error}</span></div>
          ) : chat ? null : !hits.length ? (
            <div className="notes">
              <button
                className="link"
                disabled={logged !== "no"}
                onClick={() => void report("missing")}
              >
                {logged === "yes" ? "Logged" : logged === "sending" ? "Sending…" : "Log this as a gap"}
              </button>
              <span className="meta">The team will see it.</span>
            </div>
          ) : (
            <>
              {missing && <p className="gap"><span className="flag">I couldn&apos;t find this part, sorry:</span> {missing.replace(/\.$/, "")}.</p>}
              {unreachable.length > 0 && <p className="meta gap">I couldn&apos;t reach {unreachable.join(" or ")} just now, so there may be more to this.</p>}
              {unverified && <p className="meta gap">Some of this hasn&apos;t been verified by its owners yet. The sources say which.</p>}
              <div className="sources">
                <span className="label">Sources</span>
                {hits.map((h, k) => (
                  <button key={h.id} className={`src${activeSource === base + k ? " on" : ""}`} onClick={() => onCite(base + k)}>
                    <span className="src__n">{base + k + 1}</span>
                    <span>
                      <span className="src__t">{h.title}</span>
                      <span className="meta src__m">
                        {KIND_LABEL[h.kind]} &middot; {h.verified ? h.status : <span className="flag">Not yet verified</span>}
                        {h.kind === "catalog" && <> &middot; {ownedBy(h)}</>}
                      </span>
                    </span>
                    <span className="src__arrow" aria-hidden="true">&rarr;</span>
                  </button>
                ))}
              </div>
              <div className="notes">
                <button className="link" disabled={logged !== "no"} onClick={() => void report("wrong")}>{logged === "yes" ? "Flagged" : logged === "sending" ? "Sending…" : "Flag a gap or inaccuracy"}</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
