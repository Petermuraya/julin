import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, LoaderCircle, Mail } from "lucide-react";

type SubmissionState = "idle" | "sending" | "success" | "saved" | "error";

export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<SubmissionState>("idle");
  const [message, setMessage] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState("sending");
    setMessage("");
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || "We couldn’t add your email right now. Please try again.");
      setEmail("");
      if (result.alreadySubscribed) {
        setState("success");
        setMessage("You’re already on the list. Thanks for staying with us.");
      } else if (result.emailSent) {
        setState("success");
        setMessage("You’re on the list. Thanks for joining Numero Ventures.");
      } else {
        setState("saved");
        setMessage(result.message || "Your subscription was saved, but the team notification could not be sent.");
      }
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "We couldn’t add your email right now. Please try again.");
    }
  };

  return (
    <section aria-labelledby="newsletter-title" className="bg-[linear-gradient(180deg,#f8faff_0%,#fff_100%)] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mx-auto max-w-[1280px]">
        <div className="relative isolate overflow-hidden rounded-[28px] border border-[#dbe7f6] bg-white shadow-[0_18px_48px_rgba(10,39,87,.09)]">
          <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-[42%] bg-[radial-gradient(ellipse_at_85%_10%,rgba(8,117,209,.15),transparent_60%)] md:block" />
          <div className="grid items-center gap-7 p-5 sm:p-7 md:grid-cols-[minmax(0,1.05fr)_minmax(360px,.95fr)] md:gap-10 md:p-9 lg:p-11">
            <div className="flex items-start gap-4 sm:gap-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#b5121b] text-white shadow-[0_8px_18px_rgba(181,18,27,.2)] sm:h-14 sm:w-14">
                <Mail aria-hidden="true" size={25} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.18em] text-[#0875D1]">Property updates</p>
                <h2 id="newsletter-title" className="mt-1 font-display text-2xl font-bold leading-tight text-[#0a1a4f] sm:text-3xl">Stay Updated</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-[#526581] sm:text-base">Get new listings and useful property insights from Numero Ventures, delivered to your inbox.</p>
              </div>
            </div>

            <form onSubmit={submit} className="min-w-0">
              <label htmlFor="newsletter-email" className="mb-2 block text-sm font-semibold text-[#263a5b]">Your email address</label>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <input
                  id="newsletter-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  disabled={state === "sending"}
                  className="h-12 w-full min-w-0 rounded-xl border border-[#cdd9e9] bg-[#fbfdff] px-4 text-sm text-[#0a1a4f] shadow-sm outline-none transition placeholder:text-[#8391a8] focus:border-[#0875D1] focus:ring-4 focus:ring-[#0875D1]/10 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#b5121b] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#930f17] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b5121b]/20 disabled:cursor-wait disabled:opacity-70 sm:min-w-[142px]"
                >
                  {state === "sending" ? <LoaderCircle size={17} className="animate-spin" /> : state === "success" ? <CheckCircle2 size={17} /> : null}
                  {state === "sending" ? "Joining…" : state === "success" ? "Subscribed" : <>Subscribe <ArrowRight size={16} /></>}
                </button>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#65758e]">By subscribing, you agree to receive property updates. Read our <Link to="/privacy-policy" className="font-medium text-[#075eab] underline underline-offset-2">Privacy Policy</Link>.</p>
              {message && <p role={state === "error" ? "alert" : "status"} className={`mt-2 text-sm ${state === "error" ? "text-[#a30e1b]" : "text-[#176b4d]"}`}>{message}</p>}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
