"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { QuickAddDialog, type QuickAddTarget } from "./quick-add-dialog";

/** Dashed "+ Ajouter …" button opening the quick-add dialog. */
export function AddRelativeButton({
  target,
  label,
  className,
}: {
  target: QuickAddTarget;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-border px-2.5 text-sm text-muted-foreground transition-colors hover:border-primary hover:bg-brand-subtle/50 hover:text-accent-foreground",
          className,
        )}
      >
        <UserPlus className="size-3.5" />
        {label}
      </button>
      <QuickAddDialog target={open ? target : null} onOpenChange={setOpen} />
    </>
  );
}
