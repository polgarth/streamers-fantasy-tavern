import { Clapperboard, Crown, Radio, Shield, UserRound } from "lucide-react";
import { roleLabels, type AppRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const icons = {
  user: UserRound,
  streamer: Radio,
  creator: Clapperboard,
  moderator: Shield,
  admin: Crown,
};

export function RoleBadge({ role, className }: { role: AppRole; className?: string }) {
  const Icon = icons[role];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider text-primary",
        className,
      )}
    >
      <Icon className="size-3" />
      {roleLabels[role]}
    </span>
  );
}
