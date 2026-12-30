"use client";

import Script from "next/script";
import styles from "./sign-in.module.css";
import { useRef, useState } from "react";

type GoogleButton = {
  initialize(config: { client_id: string; callback: (result: {credential: string}) => void }): void;
  renderButton(element: HTMLElement, options: object): void;
};

export default function SignIn({ clientId }: { clientId?: string }) {
  const button = useRef<HTMLDivElement>(null);
  const unavailable = "Google sign-in is unavailable.";
  const [message, setMessage] = useState(clientId ? "" : unavailable);

  async function login({ credential }: { credential: string }) {
    setMessage("Signing in…");
    try {
      const result = await fetch("/api/auth/google", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      if (result.ok) return window.location.replace("/");
      setMessage(result.status === 403 ? "This account doesn’t have access. Choose another Google account." : unavailable);
    } catch {
      setMessage(unavailable);
    }
  }

  function ready() {
    const id = (window as Window & {google?: { accounts: {id: GoogleButton} }}).google?.accounts.id;
    if (!id || !button.current || !clientId) return setMessage(unavailable);
    id.initialize({ client_id: clientId, callback: login });
    id.renderButton(button.current, { theme: "outline", size: "large", width: 256, text: "continue_with" });
  }

  return <main className={styles.screen}>
    <div role="region" className={styles.panel} aria-labelledby="miaki-title">
      <svg className={styles.sky} aria-hidden="true" viewBox="0 0 400 156" fill="none">
        <circle cx="306" cy="58" r="26" fill="#ffdfac" />
        <g fill="#bbdcff">
          {[[38,39],[90,22],[145,63],[258,32],[363,51],[70,70],[326,17],[191,28]].map(([x,y]) =>
            <circle key={x} cx={x} cy={y} r="1.2" />)}
        </g>
        <path d="M-8 94 Q49 55 90 76 C126 95 112 113 94 99 S111 54 199 54" stroke="#a4d3ff" strokeDasharray="4 5" strokeLinecap="round"/>
        <path d="M208 54l-9-11 4-1 12 7 11-4c6-2 8 3 2 6l-11 4-5 13-4 1 1-13-8 2-4 5-3 1 1-8-6-5 3-1 7 3z" fill="#ebf6ff" transform="translate(14 -1)"/>
        <path fill="#817aab" d="M0 116L52 91 100 117 161 81 196 102 252 70 280 89 302 76 375 108 400 94V156H0Z"/>
        <path fill="#54537b" d="M0 103L33 96 103 123 150 105 199 116 260 93 294 107 356 76 400 98V156H0Z"/>
        <path fill="var(--app-surface)" d="M0 110Q50 108 99 128T222 132Q268 118 306 119T400 97V156H0Z"/>
      </svg>
      <h1 id="miaki-title">Miaki</h1>
      <p>Sign in to open your trip planner.</p>
      <div ref={button} className={styles.google} />
      <p role="status">{message}</p>
      {message === unavailable && <button type="button" className={styles.retry} onClick={() => window.location.reload()}>Try again</button>}
      {clientId && <Script src="https://accounts.google.com/gsi/client" onReady={ready} onError={() => setMessage(unavailable)} />}
    </div>
  </main>;
}
