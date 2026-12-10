import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { privateSeo } from "@/lib/seo";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () =>
    privateSeo(
      "Choose a New Password",
      "Securely choose a new password for your Crystal Tavern account.",
    ),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    setRecovery(hash.get("type") === "recovery");
  }, []);
  async function submit() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="section-shell py-16">
      <div className="panel mx-auto max-w-md p-8 text-center">
        <KeyRound className="mx-auto size-8 text-primary" />
        <h1 className="display-title mt-5 text-3xl">
          {done ? "Password renewed" : "Choose a new password"}
        </h1>
        {done ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">
              Your account is secure and ready for the next adventure.
            </p>
            <Button asChild className="mt-6">
              <Link to="/profile">Continue to my profile</Link>
            </Button>
          </>
        ) : recovery ? (
          <form
            className="mt-6 text-left"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="form-label">
              New password
              <input
                type="password"
                className="form-field"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            <Button className="mt-5 w-full" disabled={busy}>
              {busy ? "Updating…" : "Update password"}
            </Button>
          </form>
        ) : (
          <>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Open the recovery link from your email on this device to choose a new password.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
