"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not sign in.");
      router.push("/");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
      setPending(false);
    }
  }

  return <main className="auth-shell"><section className="auth-card" aria-labelledby="login-title">
    <p className="eyebrow">MEALPLAN / PRIVATE HOUSEHOLD</p>
    <h1 id="login-title">Welcome back.</h1>
    <p className="subtitle">Sign in to manage recipes, pantry inventory, and your 10-day plan.</p>
    <form onSubmit={submit}>
      {error && <p className="error" role="alert">{error}</p>}
      <label htmlFor="username">Username<input id="username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
      <label htmlFor="password">Password<input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      <button className="primary" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  </section></main>;
}
