"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@fidelity-imagina/ui";
import { AvaMark } from "@/components/AvaMark";
import { introSeen } from "@/lib/introSeen";

const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

/** First visit, or "Meet AVA" from the profile menu: centred, one idea per screen, flowing down. */
export function IntroView() {
  const router = useRouter();
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    introSeen.set();
    const els = root.current?.querySelectorAll(".reveal");
    if (!els) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }),
      { root: root.current, threshold: 0.25 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  const chat = () => router.push("/");

  return (
    <main id="main" className="intro enter" ref={root} aria-label="Meet AVA">
      <button className="link intro__skip" onClick={chat}>Skip intro</button>
      <section className="isec isec--hero">
        <span className="rise" style={i(0)}><AvaMark large /></span>
        <h1 className="rise" style={i(1)}>Meet AVA.</h1>
        <p className="rise" style={i(2)}>imagina&apos;s AI colleague. She knows how imagina works, and she&apos;ll tell you when she doesn&apos;t.</p>
        <div className="icue rise" style={i(4)}><span className="meta">Keep scrolling</span><i /></div>
      </section>
      <div className="iline reveal" />
      <section className="isec">
        <span className="label reveal">Her brain</span>
        <h2 className="reveal" style={i(1)}>She knows what we know.</h2>
        <p className="reveal" style={i(2)}>She reads Knowledge Studios, where imagina keeps its knowledge. When something changes there, her answers change with it.</p>
      </section>
      <div className="iline reveal" />
      <section className="isec">
        <span className="label reveal">Her answers</span>
        <h2 className="reveal" style={i(1)}>She shows her working.</h2>
        <p className="reveal" style={i(2)}>Every answer points to where it came from. Open a source and you&apos;ll see who owns it and whether they&apos;ve verified it.</p>
      </section>
      <div className="iline reveal" />
      <section className="isec">
        <span className="label reveal">Her honesty</span>
        <h2 className="reveal" style={i(1)}>She says when she doesn&apos;t know.</h2>
        <p className="reveal" style={i(2)}>No guessing, no padding. If Knowledge Studios doesn&apos;t have it, she&apos;ll say so.</p>
      </section>
      <div className="iline reveal" />
      <section className="isec">
        <span className="label reveal">Her teachers</span>
        <h2 className="reveal" style={i(1)}>People teach her.</h2>
        <p className="reveal" style={i(2)}>Documents are added in Knowledge Studios, and she only uses the ones that have been approved. If one&apos;s withdrawn, she stops using it straight away.</p>
      </section>
      <div className="iline reveal" />
      <section className="isec">
        <span className="label reveal">Her limits</span>
        <h2 className="reveal" style={i(1)}>What she never touches.</h2>
        <ul className="ilist reveal" style={i(2)}>
          <li>Personal records</li>
          <li>Client personal or financial information</li>
          <li>Sensitive People &amp; Culture material</li>
        </ul>
      </section>
      <div className="iline reveal" />
      <section className="isec iend">
        <h2 className="reveal">Ask her something.</h2>
        <p className="reveal" style={i(1)}>She&apos;s ready when you are. You can come back to this any time from your profile.</p>
        <Button variant="primary" size="lg" className="reveal" style={i(2)} onClick={chat}><span>Chat with AVA</span><span aria-hidden="true">&rarr;</span></Button>
        <a className="link reveal" style={i(3)} href="/brain" target="_blank" rel="noreferrer">See what she knows first</a>
      </section>
    </main>
  );
}
