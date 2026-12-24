import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gem, Pencil, Plus, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import {
  adminQuery,
  assignUserRole,
  issueUserSanction,
  liftUserSanction,
  removeCategory,
  saveCategory,
} from "@/lib/moderation.functions";
import { privateSeo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/community/RoleBadge";
import { SiteStats } from "@/components/admin/SiteStats";
import { StreamerApplications } from "@/components/admin/StreamerApplications";
import { AdminCreators } from "@/components/admin/AdminCreators";
import { PollManager } from "@/components/community/PollManager";
import { AdminPlans } from "@/components/admin/AdminPlans";
import { ProfileStatsRanking } from "@/components/admin/ProfileStatsRanking";
import { AdminFrames } from "@/components/community/Frames";
import { MemberSanctions } from "@/components/community/Sanctions";
import { sanctionLabel } from "@/lib/sanctions";
import { errorMessage } from "@/lib/format";
import { highestRole, type AppRole } from "@/lib/permissions";
import type { Category } from "@/lib/community-types";
import { MemberName } from "@/components/community/MemberName";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () =>
    privateSeo(
      "Administration",
      "Manage Crystal Tavern members, account roles and community categories.",
    ),
  component: AdminPage,
});

function AdminPage() {
  const { role, user } = useAuth();
  const allowed = role === "admin";
  const { data, isLoading } = useQuery({ ...adminQuery(), enabled: allowed });
  const [memberSearch, setMemberSearch] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"blog" | "forum">("forum");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  if (!allowed)
    return (
      <div className="section-shell py-20">
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <Gem className="mx-auto size-8 text-primary" />
          <h1 className="display-title mt-5 text-3xl">Administrator access required</h1>
          <p className="mt-4 text-sm text-muted-foreground">
            Only the realm's administrators can enter this chamber.
          </p>
          <Button asChild className="mt-6">
            <Link to="/profile">Back to my profile</Link>
          </Button>
        </div>
      </div>
    );
  if (isLoading || !data)
    return (
      <div className="section-shell py-20 text-center text-muted-foreground">
        Opening the realm ledger…
      </div>
    );
  const adminData = data;

  async function action(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await router.invalidate();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function resetCategoryForm() {
    setEditingCategoryId(null);
    setName("");
    setDescription("");
    setKind("forum");
  }

  function editCategory(category: Category) {
    setEditingCategoryId(category.id);
    setName(category.name);
    setDescription(category.description);
    setKind(category.kind);
  }

  async function submitCategory() {
    const existing = adminData.categories.find((category) => category.id === editingCategoryId);
    const saved = await action(
      () =>
        saveCategory({
          data: {
            id: editingCategoryId ?? undefined,
            name,
            description,
            kind,
            position: existing?.position ?? adminData.categories.length + 1,
          },
        }),
      editingCategoryId ? "Category updated" : "Category created",
    );
    if (saved) resetCategoryForm();
  }

  return (
    <div className="section-shell py-12 sm:py-16">
      <p className="eyebrow">Realm administration</p>
      <h1 className="display-title mt-4 text-4xl">Tavern command center</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Shape the community, appoint its keepers and organize every corner of the realm.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="panel p-5">
          <Users className="text-primary" />
          <p className="mt-4 font-display text-3xl font-bold">{data.profiles.length}</p>
          <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
            Registered members
          </p>
        </div>
        <div className="panel p-5">
          <ShieldCheck className="text-primary" />
          <p className="mt-4 font-display text-3xl font-bold">
            {data.roles.filter((item) => item.role === "moderator").length}
          </p>
          <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">Moderators</p>
        </div>
        <div className="panel p-5">
          <Gem className="text-primary" />
          <p className="mt-4 font-display text-3xl font-bold">{data.categories.length}</p>
          <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">Categories</p>
        </div>
      </div>

      <section className="panel mt-8 p-6">
        <h2 className="font-display text-xl font-semibold">Members & roles</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Mute: can read but not post. Ban: signed out and can't sign in. Moderators can do both for
          1–30 days to members (not staff); only you can make it permanent or lift it early.
        </p>
        <input
          type="search"
          aria-label="Find a member"
          placeholder="Find a member by name"
          className="form-field mt-4 h-10 w-full py-0 sm:max-w-xs"
          value={memberSearch}
          onChange={(event) => setMemberSearch(event.target.value)}
        />
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="pb-3">Member</th>
                <th className="pb-3">Current role</th>
                <th className="pb-3">Assign role</th>
                <th className="pb-3">Mute / ban</th>
              </tr>
            </thead>
            <tbody>
              {data.profiles
                .filter((profile) => {
                  const q = memberSearch.trim().toLowerCase();
                  return (
                    !q ||
                    profile.display_name.toLowerCase().includes(q) ||
                    profile.username.toLowerCase().includes(q)
                  );
                })
                .map((profile) => {
                  const current = highestRole(
                    data.roles
                      .filter((item) => item.user_id === profile.id)
                      .map((item) => item.role),
                  );
                  return (
                    <tr key={profile.id} className="border-b last:border-0">
                      <td className="py-4">
                        <p className="font-semibold">
                          <MemberName username={profile.username}>
                            {profile.display_name}
                          </MemberName>
                          {profile.id === user?.id && (
                            <span className="ml-2 text-xs text-primary">You</span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">@{profile.username}</p>
                      </td>
                      <td>{current && <RoleBadge role={current} />}</td>
                      <td>
                        <select
                          aria-label={`Role for ${profile.display_name}`}
                          className="rounded-md border bg-background px-3 py-2 text-xs"
                          value={current ?? "user"}
                          disabled={busy}
                          onChange={(event) =>
                            void action(
                              () =>
                                assignUserRole({
                                  data: { userId: profile.id, role: event.target.value as AppRole },
                                }),
                              `${profile.display_name}'s role updated`,
                            )
                          }
                        >
                          <option value="user">Adventurer</option>
                          <option value="streamer">Streamer</option>
                          <option value="creator">Content creator</option>
                          <option value="moderator">Moderator</option>
                          <option value="admin">Administrator</option>
                        </select>
                      </td>
                      <td className="py-4">
                        {profile.id === user?.id ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <MemberSanctions
                            memberName={profile.display_name}
                            active={data.activeSanctions.filter(
                              (item) => item.user_id === profile.id,
                            )}
                            canLift
                            allowForever
                            disabled={busy}
                            onIssue={(kind, days, reason) =>
                              action(
                                () =>
                                  issueUserSanction({
                                    data: { userId: profile.id, kind, days, reason },
                                  }),
                                kind === "ban"
                                  ? `${profile.display_name} is banned`
                                  : `${profile.display_name} is muted`,
                              )
                            }
                            onLift={(sanction) => {
                              if (
                                window.confirm(
                                  `Lift "${sanctionLabel(sanction)}" for ${profile.display_name}?`,
                                )
                              )
                                void action(
                                  () => liftUserSanction({ data: { sanctionId: sanction.id } }),
                                  "Lifted",
                                );
                            }}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <AdminFrames />
      <StreamerApplications />
      <AdminCreators />
      <AdminPlans />
      <div id="polls" className="mt-8 scroll-mt-28">
        <PollManager staff />
      </div>
      <SiteStats />
      <ProfileStatsRanking />

      <section className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="panel p-6">
          <h2 className="font-display text-xl font-semibold">Categories</h2>
          <div className="mt-4">
            {data.categories.map((category) => (
              <div
                key={category.id}
                className="flex items-start justify-between gap-4 border-b py-4 last:border-0"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{category.name}</p>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6rem] uppercase tracking-wider text-muted-foreground">
                      {category.kind}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{category.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${category.name}`}
                    disabled={busy}
                    className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                    onClick={() => editCategory(category)}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${category.name}`}
                    disabled={busy}
                    className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete ${category.name}? Existing content will remain uncategorized.`,
                        )
                      ) {
                        void action(
                          () => removeCategory({ data: { id: category.id } }),
                          "Category deleted",
                        ).then((deleted) => {
                          if (deleted && editingCategoryId === category.id) resetCategoryForm();
                        });
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <form
          className="panel h-fit p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void submitCategory();
          }}
        >
          {editingCategoryId ? (
            <Pencil className="text-primary" />
          ) : (
            <Plus className="text-primary" />
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">
              {editingCategoryId ? "Edit category" : "New category"}
            </h2>
            {editingCategoryId && (
              <Button type="button" variant="ghost" size="sm" onClick={resetCategoryForm}>
                <X />
                Cancel
              </Button>
            )}
          </div>
          <label className="form-label mt-5 block">
            Name
            <input
              className="form-field"
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label className="form-label mt-4 block">
            Description
            <textarea
              className="form-field min-h-20"
              maxLength={240}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <label className="form-label mt-4 block">
            Used for
            <select
              className="form-field"
              value={kind}
              onChange={(event) => setKind(event.target.value as typeof kind)}
            >
              <option value="forum">Forum</option>
              <option value="blog">Blog</option>
            </select>
          </label>
          <Button className="mt-5 w-full" disabled={busy}>
            {editingCategoryId ? <Pencil /> : <Plus />}
            {busy ? "Saving…" : editingCategoryId ? "Save category" : "Create category"}
          </Button>
        </form>
      </section>
    </div>
  );
}
