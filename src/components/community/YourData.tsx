import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteMyAccount, exportMyData } from "@/lib/account.functions";
import { errorMessage } from "@/lib/format";

const confirmWord = "DELETE";

/** GDPR self-service: download your data, delete your account. */
export function YourData() {
  const { user, signOut } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  async function download() {
    setExporting(true);
    try {
      const data = await exportMyData();
      const account = user
        ? {
            email: user.email ?? null,
            createdAt: user.created_at,
            lastSignInAt: user.last_sign_in_at ?? null,
            signInMethods:
              user.app_metadata["providers"] ?? [user.app_metadata["provider"]].filter(Boolean),
          }
        : null;
      const file = new Blob(
        [
          JSON.stringify(
            { exportedAt: new Date().toISOString(), site: "The Crystal Tavern", account, ...data },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `crystal-tavern-data-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await deleteMyAccount();
      toast.success("Your account has been deleted. Farewell, adventurer.");
      await signOut();
    } catch (error) {
      toast.error(errorMessage(error));
      setDeleting(false);
    }
  }

  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4 text-primary" />
        <p className="eyebrow">Privacy</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">Your data</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Download a copy of everything we store about you, or delete your account for good.{" "}
        <Link
          to="/privacy"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          How we handle your data
        </Link>
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="outline" disabled={exporting} onClick={() => void download()}>
          <Download />
          {exporting ? "Preparing…" : "Download my data"}
        </Button>
        <AlertDialog
          onOpenChange={(open) => {
            if (!open) setConfirmText("");
          }}
        >
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 />
              Delete account
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm leading-6">
                  <p>
                    This can't be undone. Your login, profile, streaming links, blog posts, comments
                    and forum replies will be deleted. Threads you started stay up as written by a
                    "Deleted member" so other people's replies aren't lost.
                  </p>
                  <p>Want a copy first? Use "Download my data" before you continue.</p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <label className="form-label block">
              Type {confirmWord} to confirm
              <input
                className="form-field"
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
              />
            </label>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Keep my account</AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={deleting || confirmText.trim().toUpperCase() !== confirmWord}
                onClick={() => void remove()}
              >
                {deleting ? "Deleting…" : "Delete forever"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </section>
  );
}
