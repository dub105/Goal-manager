import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient.js";

const styles = {
  page: {
    minHeight: "100vh",
    background: "#0F1723",
    color: "#9AA8BD",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "system-ui, sans-serif",
    padding: 16,
  },
  card: {
    background: "#131B2C",
    border: "1px solid #2A3446",
    borderRadius: 12,
    padding: 28,
    width: "100%",
    maxWidth: 340,
  },
  title: { color: "#E6EAF2", fontSize: 18, marginBottom: 6 },
  subtitle: { fontSize: 13, marginBottom: 20, lineHeight: 1.5 },
  input: {
    width: "100%",
    background: "#0F1723",
    border: "1px solid #2A3446",
    borderRadius: 8,
    color: "#E6EAF2",
    padding: "9px 10px",
    fontSize: 14,
    marginBottom: 12,
    boxSizing: "border-box",
  },
  button: {
    width: "100%",
    background: "#4FD1C5",
    border: "none",
    borderRadius: 8,
    color: "#0F1723",
    fontWeight: 600,
    padding: "9px 10px",
    fontSize: 14,
    cursor: "pointer",
  },
  note: { fontSize: 12, marginTop: 14, lineHeight: 1.5 },
  bar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 16px",
    background: "#131B2C",
    borderBottom: "1px solid #2A3446",
    color: "#9AA8BD",
    fontSize: 12.5,
  },
  signOut: {
    background: "none",
    border: "1px solid #2A3446",
    borderRadius: 6,
    color: "#9AA8BD",
    padding: "4px 8px",
    fontSize: 12,
    cursor: "pointer",
  },
};

export default function AuthGate({ children }) {
  // No Supabase project configured: behave exactly like before (local-only).
  if (!supabase) return children;
  return <SupabaseAuthGate>{children}</SupabaseAuthGate>;
}

function SupabaseAuthGate({ children }) {
  const [session, setSession] = useState(undefined); // undefined = loading
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) return null;

  if (!session) {
    const handleSubmit = async (e) => {
      e.preventDefault();
      setError(null);
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (signInError) setError(signInError.message);
      else setSent(true);
    };

    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.title}>ログイン</div>
          <div style={styles.subtitle}>
            メールアドレスでログインすると、同じアカウントでどの端末からでも同じデータが見られます。
          </div>
          {sent ? (
            <div style={styles.note}>
              {email} 宛にログイン用のリンクを送りました。メール内のリンクを開いてください。
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <input
                style={styles.input}
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button style={styles.button} type="submit">
                ログインリンクを送る
              </button>
              {error && <div style={{ ...styles.note, color: "#E57373" }}>{error}</div>}
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={styles.bar}>
        <span>{session.user.email}</span>
        <button style={styles.signOut} onClick={() => supabase.auth.signOut()}>
          ログアウト
        </button>
      </div>
      {children}
    </div>
  );
}
