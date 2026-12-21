"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, useToast } from "@fidelity-imagina/ui";
import { AvaMark } from "@/components/AvaMark";
import { ItemDetail } from "@/components/ItemDetail";
import { SourceDetail } from "@/components/SourceDetail";
import { ITEMS, fmt, overdue, type Item } from "@/lib/knowledge";
import { KIND_LABEL, ownedBy, type Answer, type Source as Found } from "@/lib/answer";
import { introSeen } from "@/lib/introSeen";

// An answer is kept with its chat, so it reads the same when reopened. `hits` are chats from before 22 Dec 2026, answered
// from the sample items: still readable, no longer made.
type AiMsg = { role: "ai"; hits?: string[]; answer?: Answer; error?: string };
type Msg = { role: "user"; text: string } | AiMsg;
/** A cited source: something found in Knowledge Studios, or a sample item in an older chat. */
type Source = Item | Found;
const isFound = (s: Source): s is Found => "kind" in s;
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

const sourcesOf = (m: AiMsg): Source[] => m.answer?.sources ?? (m.hits ?? []).flatMap((t) => ITEMS.find((x) => x.title === t) ?? []);
/** What was said, each part with its sources by place in sourcesOf(m). */
const statementsOf = (m: AiMsg): { text: string; sources: number[] }[] =>
  m.answer?.statements ?? sourcesOf(m).map((s, i) => ({ text: isFound(s) ? s.text : s.summary, sources: [i] }));

/** The chat so far as AVA needs it: questions she answered, and what she said. */
const turnsOf = (messages: Msg[]) => messages.flatMap((m, i) => {
  const reply = messages[i + 1];
  if (m.role !== "user" || reply?.role !== "ai" || reply.error) return [];
  return [{ question: m.text, answer: statementsOf(reply).map((s) => s.text).join(" ") || "I don't have that information." }];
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

  /* First load: history from the browser, the first-visit introduction, and a question handed over from the brain page. */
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
                  <button className="link" onClick={() => router.push("/brain")}>See what&apos;s in my brain</button>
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
          {panel !== null && sources[panel] && (isFound(sources[panel])
            ? <SourceDetail source={sources[panel]} label={`Source ${panel + 1}`} onClose={() => setPanel(null)} />
            : <ItemDetail item={sources[panel]} label={`Source ${panel + 1}`} onClose={() => setPanel(null)} />)}
        </aside>
      </section>
    </div>
  );
}

function AiMessage({ msg, base, mode, activeSource, onCite, onTick, onDone }: {
  msg: AiMsg;
  base: number;
  mode: Mode;
  activeSource: number | null;
  onCite: (n: number) => void;
  onTick: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [logged, setLogged] = useState(false);
  const hits = useMemo(() => sourcesOf(msg), [msg]);
  const parts = useMemo(() => {
    const out: ({ t: string } | { c: number })[] = [];
    statementsOf(msg).forEach((s) => { s.text.split(" ").forEach((t) => out.push({ t })); s.sources.forEach((c) => out.push({ c: base + c })); });
    return out;
  }, [msg, base]);
  const missing = msg.answer?.missing;
  const unreachable = msg.answer?.unreachable ?? [];
  const unverified = hits.some((h) => isFound(h) && !h.verified);

  const animated = mode !== "static";
  const [shown, setShown] = useState(animated ? 0 : parts.length);
  const [landed, setLanded] = useState(!animated);
  const after = landed || (mode === "streaming" && !hits.length);

  /* Words arrive one by one while "streaming"; the sources and notes settle in once the last one lands. */
  useEffect(() => {
    if (mode !== "streaming") return;
    if (!hits.length) { onDone(); return; }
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

  const sam = hits.some((h) => !isFound(h) && h.sam);

  return (
    <div className={`msg msg--ai${animated ? " rise" : ""}`}>
      <span className="label"><AvaMark />AVA</span>
      <div className="body">
        {mode === "thinking" && <div className="checking"><span className="meta thinking">Checking what I know</span></div>}
        {mode !== "thinking" && msg.error && <p>I couldn&apos;t look that up just now, so I can&apos;t say either way. Try again in a moment.</p>}
        {mode !== "thinking" && !msg.error && !hits.length && <p>I don&apos;t have that information, and I won&apos;t guess.</p>}
        {mode !== "thinking" && hits.length > 0 && (
          <p>
            {parts.slice(0, shown).map((p, i) =>
              "c" in p ? (
                <button key={i} className={`cite${animated ? " w" : ""}${activeSource === p.c ? " on" : ""}`} onClick={() => onCite(p.c)} aria-label={`Source ${p.c + 1}`}>{p.c + 1}</button>
              ) : (
                <span key={i} className={animated ? "w" : undefined}>{p.t} </span>
              ),
            )}
          </p>
        )}
      </div>
      {mode !== "thinking" && (
        <div className={`after${after ? " on" : ""}`}>
          {msg.error ? (
            <div className="notes"><span className="meta">{msg.error}</span></div>
          ) : !hits.length ? (
            <div className="notes">
              <button
                className="link"
                disabled={logged}
                onClick={() => { setLogged(true); toast({ kind: "success", label: "Gap logged", message: "The team can see what I was missing.", meta: "It joins their review queue." }); }}
              >
                {logged ? "Logged" : "Log this as a gap"}
              </button>
              <span className="meta">The team will see it.</span>
            </div>
          ) : (
            <>
              {missing && <p className="gap"><span className="flag">I don&apos;t have this part:</span> {missing.replace(/\.$/, "")}.</p>}
              {unreachable.length > 0 && <p className="meta gap">I couldn&apos;t reach {unreachable.join(" or ")} just now, so there may be more to this.</p>}
              {unverified && <p className="meta gap">Some of this hasn&apos;t been verified by its owners yet. The sources say which.</p>}
              <div className="sources">
                <span className="label">Sources</span>
                {hits.map((h, k) => (
                  <button key={isFound(h) ? h.id : h.title} className={`src${activeSource === base + k ? " on" : ""}`} onClick={() => onCite(base + k)}>
                    <span className="src__n">{base + k + 1}</span>
                    {isFound(h) ? (
                      <span>
                        <span className="src__t">{h.title}</span>
                        <span className="meta src__m">
                          {KIND_LABEL[h.kind]} &middot; {h.verified ? h.status : <span className="flag">Not yet verified</span>}
                          {h.kind === "catalog" && <> &middot; {ownedBy(h)}</>}
                        </span>
                      </span>
                    ) : (
                      <span>
                        <span className="src__t">{h.title}</span>
                        <span className="meta src__m">
                          {h.cat} &middot; Review by {fmt(h.review)}
                          {overdue(h) && <> <span className="flag">(overdue)</span></>}
                        </span>
                      </span>
                    )}
                    <span className="src__arrow" aria-hidden="true">&rarr;</span>
                  </button>
                ))}
              </div>
              <div className="notes">
                <button className="link" onClick={() => toast({ kind: "success", label: "Flagged", message: "Sent to the people who look after what I know.", meta: "It's in their queue." })}>Flag a gap or inaccuracy</button>
                {sam && <span className="meta">Draws on Sam&apos;s thinking. Voice or attribution use needs his approval.</span>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
