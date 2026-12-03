import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { backend } from "@/lib/backend";
import { toast } from "@/hooks/use-toast";
import { Eye, EyeOff, LockKeyhole, LogIn, ShieldCheck, UserRound } from "lucide-react";
import { Seo } from "@/components/Seo";

/**
 * Sizing model: everything is measured in a single unit `--u`, which is derived from
 * the viewport HEIGHT (dvh) and WIDTH (vw), capped for big screens. Because the whole
 * layout is built from `--u`, it scales as one piece and always fits inside the screen,
 * so the page never needs to scroll.
 *
 *  - Normal screens (phone / tablet / laptop / desktop): stacked layout like the design.
 *  - Short screens (<= 560px tall): icon + subtitle are hidden to save space.
 *  - Short landscape screens (phones on their side): header on the left, card on the right.
 */
const css = `
.sl-root{
  --u:min(1.2vh,2.2vw,11px);
  position:fixed;inset:0;width:100%;height:100vh;
  display:grid;grid-template-rows:minmax(0,1fr) auto;
  padding:0 calc(var(--u)*1.6);
  overflow:hidden;overscroll-behavior:none;isolation:isolate;
  background:#eaf4ff;
}
@supports (height:1dvh){.sl-root{height:100dvh;--u:min(1.2dvh,2.2vw,11px)}}

:where(.sl-root h1,.sl-root h2,.sl-root p){margin:0}
.sl-bg,.sl-tint{position:absolute;inset:0;pointer-events:none}
.sl-bg{z-index:-20;background-size:cover;background-position:center 54%}
.sl-tint{z-index:-10;background:linear-gradient(180deg,rgba(219,238,255,.64) 0%,rgba(255,255,255,.82) 48%,rgba(197,224,255,.72) 100%)}

.sl-stage{position:relative;z-index:10;min-height:0;display:flex;align-items:center;justify-content:center}
.sl-content{display:flex;flex-direction:column;align-items:center;width:100%;max-width:calc(var(--u)*56)}

/* header */
.sl-header{display:flex;flex-direction:column;align-items:center;text-align:center;width:100%;margin-bottom:calc(var(--u)*2)}
.sl-logo{width:calc(var(--u)*9);height:calc(var(--u)*9);border-radius:9999px;object-fit:contain;filter:drop-shadow(0 2px 4px rgba(0,0,0,.18))}
.sl-title{margin-top:calc(var(--u)*.3);font-size:max(17px,calc(var(--u)*3.4));line-height:1.15;font-weight:700;color:#0a3c86}
.sl-portal{display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*2);width:100%;margin-top:calc(var(--u)*.2)}
.sl-portal p{font-size:max(13px,calc(var(--u)*2.2));font-weight:600;font-style:italic;color:#0a3c86;line-height:1.3;white-space:nowrap}
.sl-line{flex:1 1 0;max-width:calc(var(--u)*14);height:2px;background:#d21520}

/* card */
.sl-card{
  width:100%;box-sizing:border-box;
  padding:calc(var(--u)*3) calc(var(--u)*3.2) calc(var(--u)*2.6);
  border:1px solid rgba(255,255,255,.95);
  border-radius:calc(var(--u)*3);
  background:rgba(255,255,255,.95);
  -webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);
  box-shadow:inset 0 max(2px,calc(var(--u)*.3)) 0 #d21520,0 22px 65px rgba(16,54,112,.24);
}
.sl-identity{text-align:center;margin-bottom:calc(var(--u)*2.4)}
.sl-icon{display:block;margin:0 auto calc(var(--u)*.8);width:calc(var(--u)*7);height:calc(var(--u)*4.4);fill:#1676d2}
.sl-h2{font-size:max(19px,calc(var(--u)*3.4));line-height:1.15;font-weight:700;color:#0a3c86}
.sl-sub{margin-top:calc(var(--u)*.4);font-size:max(14px,calc(var(--u)*1.9));color:#385a89}

.sl-field{position:relative;height:max(44px,calc(var(--u)*5.4));margin-bottom:calc(var(--u)*1.4)}
.sl-ico{position:absolute;left:calc(var(--u)*1.9);top:50%;transform:translateY(-50%);width:calc(var(--u)*2.3);height:calc(var(--u)*2.3);min-width:18px;min-height:18px;color:#0a3c86;fill:#0a3c86;pointer-events:none}
.sl-input{
  box-sizing:border-box;width:100%;height:100%;
  padding:0 calc(var(--u)*5.4);
  font:inherit;font-size:max(16px,calc(var(--u)*1.9)); /* >=16px stops iOS zoom-on-focus */
  color:#172b49;background:#fff;color-scheme:light;
  border:1px solid #cbd7e6;border-radius:calc(var(--u)*1.9);
  box-shadow:inset 0 1px 2px rgba(20,45,80,.04);
  outline:none;transition:border-color .15s,box-shadow .15s;
}
.sl-input::placeholder{color:#71819a}
.sl-input:focus-visible{border-color:#1676d2;box-shadow:0 0 0 4px rgba(22,118,210,.12)}
.sl-input:disabled{opacity:.7}
.sl-input:-webkit-autofill,
.sl-input:-webkit-autofill:hover,
.sl-input:-webkit-autofill:focus,
.sl-input:autofill,
.sl-input:-moz-autofill{
  color:#172b49!important;
  -webkit-text-fill-color:#172b49!important;
  caret-color:#172b49!important;
  background:#fff!important;
  background-color:#fff!important;
  background-image:linear-gradient(#fff,#fff)!important;
  -webkit-box-shadow:0 0 0 1000px #fff inset!important;
  box-shadow:0 0 0 1000px #fff inset!important;
  filter:none!important;
  transition:background-color 5000s ease-in-out 0s;
}
.sl-eye{
  position:absolute;right:0;top:0;height:100%;aspect-ratio:1;display:grid;place-items:center;
  background:none;border:0;cursor:pointer;color:#0a3c86;border-radius:calc(var(--u)*1.9);
}
.sl-eye:hover{color:#1676d2}
.sl-eye:focus-visible{outline:2px solid #1676d2;outline-offset:-4px}
.sl-eye svg{width:calc(var(--u)*2.3);height:calc(var(--u)*2.3);min-width:18px;min-height:18px}

.sl-row{display:flex;align-items:center;justify-content:space-between;gap:calc(var(--u)*1.2);margin:calc(var(--u)*.4) 0 calc(var(--u)*1.6);font-size:max(13px,calc(var(--u)*1.7))}
.sl-remember{display:flex;align-items:center;gap:calc(var(--u)*1);min-height:24px;cursor:pointer;font-weight:500;color:#183c72}
.sl-remember input{width:max(16px,calc(var(--u)*2.1));height:max(16px,calc(var(--u)*2.1));accent-color:#0a5fc4;cursor:pointer}
.sl-forgot{font-weight:600;color:#c41420;text-decoration:none;white-space:nowrap}
.sl-forgot u{text-underline-offset:2px}
.sl-forgot:focus-visible,.sl-remember input:focus-visible{outline:2px solid #1676d2;outline-offset:2px}

.sl-submit{
  display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*1);
  width:100%;height:max(44px,calc(var(--u)*5.8));
  font:inherit;font-size:max(16px,calc(var(--u)*2));font-weight:600;color:#fff;
  background:#d10d13;border:0;border-radius:calc(var(--u)*1.9);cursor:pointer;
  box-shadow:0 8px 20px rgba(209,13,19,.2);transition:background-color .15s;
}
.sl-submit:hover:not(:disabled){background:#b10d17}
.sl-submit:disabled{opacity:.75;cursor:not-allowed}
.sl-submit:focus-visible{outline:3px solid #1676d2;outline-offset:2px}
.sl-submit svg{width:calc(var(--u)*2.2);height:calc(var(--u)*2.2);min-width:18px;min-height:18px}

.sl-secure{display:flex;align-items:center;gap:calc(var(--u)*1.2);margin-top:calc(var(--u)*1.6);color:#45658f}
.sl-secure span{flex:1;height:1px;background:#cbd9eb}
.sl-secure p{display:flex;align-items:center;gap:calc(var(--u)*.8);font-size:max(12px,calc(var(--u)*1.6));font-weight:600}
.sl-secure svg{width:calc(var(--u)*2);height:calc(var(--u)*2);min-width:16px;min-height:16px;fill:#0a58ad;color:#fff}

/* footer + wave */
.sl-footer{position:relative;z-index:10;display:flex;align-items:flex-end;justify-content:center;text-align:center;height:calc(var(--u)*10.5);padding-bottom:calc(var(--u)*7.6)}
.sl-footer p{font-size:max(11px,calc(var(--u)*1.7));font-weight:600;color:#0a3c86;text-shadow:0 0 6px #fff,0 0 10px #fff}
.sl-wave{position:absolute;left:0;right:0;bottom:0;z-index:0;width:100%;height:calc(var(--u)*7);pointer-events:none}

/* short screens: drop the decorative icon + subtitle */
@media (max-height:560px){
  .sl-icon,.sl-sub{display:none}
  .sl-identity{margin-bottom:calc(var(--u)*1.8)}
}

/* short landscape (phones on their side): header left, card right */
@media (max-height:520px) and (min-aspect-ratio:11/10){
  .sl-root{--u:min(1.9vh,1.4vw,11px)}
  @supports (height:1dvh){.sl-root{--u:min(1.9dvh,1.4vw,11px)}}
  .sl-content{flex-direction:row;align-items:center;justify-content:center;gap:calc(var(--u)*5);max-width:calc(var(--u)*112)}
  .sl-header{flex:1 1 0;min-width:0;margin-bottom:0}
  .sl-logo{width:calc(var(--u)*12);height:calc(var(--u)*12)}
  .sl-card{flex:0 0 calc(var(--u)*50);width:calc(var(--u)*50);padding-top:calc(var(--u)*2.4);padding-bottom:calc(var(--u)*2.2)}
  .sl-footer{height:calc(var(--u)*8);padding-bottom:calc(var(--u)*5.2)}
  .sl-wave{height:calc(var(--u)*5)}
}
`;

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // No client-side registration: admins are provisioned in Hono API
  const navigate = useNavigate();

  // Guarantee no page scroll while this screen is mounted
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = { h: html.style.overflow, b: body.style.overflow };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev.h;
      body.style.overflow = prev.b;
    };
  }, []);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();

    if (!email.trim() || !password.trim()) {
      toast({ title: "Missing fields", description: "Please enter email and password", variant: "destructive" });
      return;
    }

    if (password.length < 6) {
      toast({ title: "Password too short", description: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      // Sign in existing user (admins should be provisioned in Hono API)
      const { data, error } = await backend.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      });

      if (error) {
        console.error("[admin-login] sign in error", error);
        throw error;
      }

      // The Hono API sets the session cookie; the app uses normal browser routes.
      const doNavigate = () => navigate("/staff", { replace: true });

      if (data?.session) {
        toast({ title: "Welcome back!", description: "Logged in successfully" });
        doNavigate();
        return;
      }

      // Poll for session up to 3 seconds
      const start = Date.now();
      let found = false;
      while (Date.now() - start < 3000) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const s = await backend.auth.getSession();
          if (s?.data?.session) { found = true; break; }
        } catch {
          // ignore and retry
        }
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 250));
      }

      if (found || data?.user) {
        toast({ title: "Welcome back!", description: "Logged in successfully" });
        doNavigate();
        return;
      }

      toast({
        title: "Check your email",
        description: "Sign-in did not create a session. Check your email for a confirmation link or complete any required steps.",
        variant: "destructive",
      });
    } catch (err: unknown) {
      console.error("Auth error:", err);
      const message = err instanceof Error ? err.message : String(err);
      toast({ title: "Login failed", description: message || "An error occurred", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const base = import.meta.env.BASE_URL;

  return (
    <>
      <Seo title="Staff Portal Login | Numero Ventures Ltd." description="Secure staff sign-in for Numero Ventures Ltd." path="/staff/login" noindex />
      <style>{css}</style>

      <main className="sl-root">
        {/* Background photo by Siebe Vanderhaeghen, used under the Unsplash License. */}
        <div aria-hidden="true" className="sl-bg" style={{ backgroundImage: `url(${base}staff-login-bg.webp)` }} />
        <div aria-hidden="true" className="sl-tint" />

        <div className="sl-stage">
          <div className="sl-content">
            <header className="sl-header">
              <img src={`${base}numero-ventures-logo.webp`} alt="Numero Ventures LTD" width={100} height={100} fetchPriority="high" decoding="async" className="sl-logo" />
              <h1 className="sl-title font-display">Numero Ventures LTD</h1>
              <div className="sl-portal">
                <span className="sl-line" />
                <p className="font-display">Staff Portal</p>
                <span className="sl-line" />
              </div>
            </header>

            <section className="sl-card">
              <div className="sl-identity">
                <svg aria-hidden="true" className="sl-icon" viewBox="0 0 64 40">
                  <circle cx="32" cy="10" r="8" />
                  <path d="M16 39c0-9 7-15 16-15s16 6 16 15z" />
                  <g id="side"><circle cx="11" cy="17" r="5.5" /><path d="M1 37c0-5.5 4.5-9.5 10-9.5 1.7 0 3.3.4 4.7 1.2C13.5 31 12 34 11.5 37z" /></g>
                  <use href="#side" transform="translate(64 0) scale(-1 1)" />
                </svg>
                <h2 className="sl-h2 font-display">Staff Login</h2>
                <p className="sl-sub">Access your staff dashboard</p>
              </div>

              <form onSubmit={handleAuth} noValidate={false}>
                <div className="sl-field">
                  <label htmlFor="staff-email" className="sr-only">Email</label>
                  <UserRound aria-hidden="true" className="sl-ico" />
                  <input id="staff-email" type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} className="sl-input" disabled={loading} autoComplete="username" required />
                </div>

                <div className="sl-field">
                  <label htmlFor="staff-password" className="sr-only">Password</label>
                  <LockKeyhole aria-hidden="true" className="sl-ico" />
                  <input id="staff-password" type={showPassword ? "text" : "password"} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} className="sl-input" disabled={loading} autoComplete="current-password" required />
                  <button type="button" className="sl-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOff /> : <Eye />}
                  </button>
                </div>

                <div className="sl-row">
                  <label className="sl-remember">
                    <input type="checkbox" />
                    Remember me
                  </label>
                  <a className="sl-forgot" href="mailto:admin@numeroventuresltd.co.ke?subject=Staff%20password%20reset">
                    Forgot <u>password?</u>
                  </a>
                </div>

                <button type="submit" className="sl-submit" disabled={loading}>
                  <LogIn aria-hidden="true" />
                  {loading ? "Signing in…" : "Sign In"}
                </button>
              </form>

              <div className="sl-secure">
                <span />
                <p><ShieldCheck aria-hidden="true" />Secure Access</p>
                <span />
              </div>
            </section>
          </div>
        </div>

        <footer className="sl-footer">
          <p className="font-display">© {new Date().getFullYear()} Numero Ventures LTD. All rights reserved.</p>
        </footer>

        <svg aria-hidden="true" viewBox="0 0 1600 175" preserveAspectRatio="none" className="sl-wave">
          <path d="M0 30C235 98 450 126 735 125C1070 124 1330 72 1600 38V175H0Z" fill="#0b58b1" />
          <path d="M0 11C240 85 405 105 620 115C397 112 180 89 0 45Z" fill="#c91620" />
          <path d="M1600 0C1397 88 1230 107 1040 122C1260 104 1430 73 1600 25Z" fill="#c91620" />
          <path d="M0 44C253 111 482 141 766 140C1094 139 1361 83 1600 45" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="5" />
        </svg>
      </main>
    </>
  );
};

export default AdminLogin;
