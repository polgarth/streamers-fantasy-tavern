import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowRight, Gem, KeyRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { authOrigin, privateSeo } from "@/lib/seo";
import { signUpSchema } from "@/lib/validation";
import { errorMessage } from "@/lib/format";
import { isBannedError, saveUnknownBan } from "@/lib/ban-notice";
import { minimumAge } from "@/lib/legal";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({
    mode: z.enum(["signin", "signup"]).optional(),
    redirect: z.string().optional(),
  }),
  head: () =>
    privateSeo(
      "Sign In or Join the Fellowship",
      "Sign in to The Crystal Tavern or create an account to join fantasy discussions, comment on stories and share your stream.",
    ),
  component: AuthPage,
});

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="size-[18px]" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(search.mode ?? "signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const destination =
    search.redirect?.startsWith("/") && !search.redirect.startsWith("//") ? search.redirect : "/";

  async function passwordAuth() {
    setBusy(true);
    try {
      if (mode === "forgot") {
        const parsed = z.string().email().safeParse(email);
        if (!parsed.success) throw new Error("Enter a valid email address");
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${authOrigin()}/reset-password`,
        });
        if (error) throw error;
        setConfirmed(true);
      } else if (mode === "signup") {
        const parsed = signUpSchema.safeParse({ displayName, email, password });
        if (!parsed.success)
          throw new Error(parsed.error.issues[0]?.message ?? "Check your details and try again");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: displayName }, emailRedirectTo: authOrigin() },
        });
        if (error) throw error;
        if (!data.session) setConfirmed(true);
        else await navigate({ to: destination });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (isBannedError(error)) {
          saveUnknownBan();
          throw new Error("This account is banned from the community.");
        }
        if (error) throw error;
        await navigate({ to: destination });
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    try {
      sessionStorage.setItem("crystal-tavern:post-auth", destination);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${authOrigin()}/auth/callback` },
      });
      if (error) throw error;
    } catch (error) {
      sessionStorage.removeItem("crystal-tavern:post-auth");
      toast.error(errorMessage(error));
      setBusy(false);
    }
  }

  if (user && profile)
    return (
      <div className="section-shell py-16">
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <Gem className="mx-auto size-8 text-primary" />
          <h1 className="display-title mt-5 text-3xl">Welcome back, {profile.display_name}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Your place in the fellowship is ready.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/">
                Enter the Tavern <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/profile">My profile</Link>
            </Button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="section-shell grid min-h-[75vh] items-center gap-12 py-14 lg:grid-cols-2">
      <div className="hidden lg:block">
        <p className="eyebrow">Your legend begins here</p>
        <h1 className="display-title mt-5 max-w-xl text-5xl leading-tight">
          A good story needs
          <br />
          <span className="gold-text">a fellowship.</span>
        </h1>
        <p className="mt-6 max-w-md leading-7 text-muted-foreground">
          Join readers, theory crafters and streamers across every fantasy realm. Your next party is
          one hello away.
        </p>
        <div className="mt-10 flex gap-8 text-xs text-muted-foreground">
          <span>01 · Create your identity</span>
          <span>02 · Find your people</span>
        </div>
      </div>
      <div className="panel mx-auto w-full max-w-md p-6 sm:p-8">
        {confirmed ? (
          <div className="py-6 text-center">
            <Mail className="mx-auto size-9 text-primary" />
            <h2 className="display-title mt-5 text-2xl">Check your inbox</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              We sent a secure link to <strong className="text-foreground">{email}</strong>. Follow
              it to continue your adventure.
            </p>
            <button
              type="button"
              className="mt-6 text-xs font-bold text-primary"
              onClick={() => {
                setConfirmed(false);
                setMode("signin");
              }}
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <>
            <div className="text-center">
              <Gem className="mx-auto size-7 text-primary" />
              <h2 className="display-title mt-4 text-2xl">
                {mode === "signup"
                  ? "Join the fellowship"
                  : mode === "forgot"
                    ? "Recover your account"
                    : "Welcome back"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "signup"
                  ? "Your next adventure starts with a name."
                  : mode === "forgot"
                    ? "We'll send you a secure reset link."
                    : "The tavern kept your seat warm."}
              </p>
            </div>
            {mode !== "forgot" && (
              <>
                <div className="mt-7 grid gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full border-provider-border bg-provider text-provider-foreground hover:bg-provider/90"
                    disabled={busy}
                    onClick={() => void signInWithGoogle()}
                  >
                    <GoogleMark />
                    Continue with Google
                  </Button>
                </div>
                <div className="my-6 flex items-center gap-3 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or use email
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void passwordAuth();
              }}
            >
              {mode === "signup" && (
                <label className="form-label block">
                  Display name
                  <input
                    className="form-field"
                    autoComplete="nickname"
                    maxLength={50}
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="e.g. CrystalRanger"
                    required
                  />
                </label>
              )}
              <label className="form-label mt-4 block">
                Email address
                <input
                  type="email"
                  className="form-field"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>
              {mode !== "forgot" && (
                <label className="form-label mt-4 block">
                  Password
                  <input
                    type="password"
                    className="form-field"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    required
                  />
                </label>
              )}
              <Button type="submit" className="mt-6 h-11 w-full" disabled={busy}>
                {busy
                  ? "One moment…"
                  : mode === "signup"
                    ? "Create my account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Sign in"}
                <ArrowRight />
              </Button>
            </form>
            {mode === "signup" && (
              <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">
                By creating an account you agree to the{" "}
                <Link
                  to="/terms"
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Terms of Service
                </Link>{" "}
                and confirm you are {minimumAge} or older. See how we handle your data in our{" "}
                <Link
                  to="/privacy"
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  privacy policy
                </Link>
                .
              </p>
            )}
            <div className="mt-5 text-center text-xs text-muted-foreground">
              {mode === "signin" && (
                <button
                  type="button"
                  className="mb-4 inline-flex items-center gap-1.5 text-primary"
                  onClick={() => setMode("forgot")}
                >
                  <KeyRound className="size-3.5" />
                  Forgot password?
                </button>
              )}
              {mode === "forgot" ? (
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="font-bold text-primary"
                >
                  Back to sign in
                </button>
              ) : (
                <p>
                  {mode === "signup" ? "Already one of us?" : "New to the Tavern?"}{" "}
                  <button
                    type="button"
                    className="font-bold text-primary"
                    onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
                  >
                    {mode === "signup" ? "Sign in" : "Create an account"}
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
