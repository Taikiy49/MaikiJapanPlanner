"use client";

import Script from "next/script";
import { Plane } from "lucide-react";
import { useRef, useState } from "react";

type GoogleButton = {
  initialize(config: { client_id: string; callback: (result: {credential: string}) => void }): void;
  renderButton(element: HTMLElement, options: object): void;
};

export default function SignIn({ clientId }: { clientId?: string }) {
  const button = useRef<HTMLDivElement>(null);
  const unavailable = "Google sign-in is unavailable. Refresh to try again.";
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
    id.renderButton(button.current, { theme: "outline", size: "large", width: 240 });
  }

  return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#0b1422", color: "#edf4ff", textAlign: "center" }}>
    <section style={{ maxWidth: 340, padding: 20 }}>
      <h1 style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, color: "inherit", fontSize: 32 }}>
        <Plane aria-hidden color="#88c4ff" size={34} /> Miaki
      </h1>
      <p style={{ margin: "12px 0 24px", color: "#b3c4da" }}>Sign in to open your trip planner.</p>
      <div ref={button} style={{ minHeight: 40, display: "grid", justifyContent: "center" }} />
      <p role="status" style={{ marginTop: 16, fontSize: 14 }}>{message}</p>
      {clientId && <Script src="https://accounts.google.com/gsi/client" onReady={ready} onError={() => setMessage(unavailable)} />}
    </section>
  </main>;
}
