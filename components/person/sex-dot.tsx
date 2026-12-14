import { cn } from "@/lib/utils";

export type SexValue = "MALE" | "FEMALE" | "UNKNOWN";

export function SexDot({ sex, className }: { sex: SexValue; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        sex === "MALE" ? "bg-male" : sex === "FEMALE" ? "bg-female" : "bg-muted-foreground/40",
        className,
      )}
    />
  );
}

/** Round initials avatar, tinted by sex; shows the photo when there is one. */
export function PersonAvatar({
  givenName,
  surname,
  sex,
  photoUrl,
  size = 40,
  className,
}: {
  givenName: string | null;
  surname: string | null;
  sex: SexValue;
  photoUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const initials = `${givenName?.[0] ?? ""}${surname?.[0] ?? ""}`.toUpperCase() || "?";
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.36) };
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        className={cn("shrink-0 rounded-full object-cover ring-2 ring-background", className)}
      />
    );
  }
  return (
    <span
      style={style}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-heading font-semibold ring-2 ring-background",
        sex === "MALE"
          ? "bg-male/15 text-male"
          : sex === "FEMALE"
            ? "bg-female/15 text-female"
            : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {initials}
    </span>
  );
}
