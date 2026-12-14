"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookUser,
  ChevronsUpDown,
  Check,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  ListTree,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Network,
  Plus,
  Search,
  Share2,
  Sun,
  TableProperties,
  TreeDeciduous,
  Type,
  X, Globe2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuLinkItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { switchTree } from "@/app/trees/actions";
import { CommandPalette } from "./command-palette";

type TreeSummary = { id: string; name: string; persons: number; role: string };

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean; match?: RegExp };

const NAV: Array<{ title?: string; items: NavItem[] }> = [
  {
    items: [
      { href: "/", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { href: "/tree", label: "Arbre", icon: Network, match: /^\/tree(?:$|\/(?!members))/ },
      { href: "/persons", label: "Personnes", icon: BookUser, match: /^\/persons(?!\/(import|bulk))/ },
      { href: "/surnames", label: "Patronymes", icon: Type },
      { href: "/map", label: "Carte", icon: Globe2 },
    ],
  },
  {
    title: "Saisie",
    items: [
      { href: "/persons/bulk", label: "Saisie multiple", icon: TableProperties },
      { href: "/persons/import", label: "Import CSV", icon: FileSpreadsheet },
    ],
  },
  {
    title: "Arbres",
    items: [
      { href: "/trees", label: "Mes arbres", icon: FolderTree },
      { href: "/tree/members", label: "Partage", icon: Share2 },
    ],
  },
];

function initials(name?: string | null) {
  if (!name) return "?";
  return (
    name
      .replace(/[._@-]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "?"
  );
}

export function ShellFrame({
  user,
  trees,
  currentTreeId,
  rootPersonId,
  logout,
  children,
}: {
  user: { name: string | null; email: string | null; image: string | null };
  trees: TreeSummary[];
  currentTreeId: string;
  rootPersonId: string | null;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // The drawer remembers the page it was opened on, so navigating closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);
  const [searchOpen, setSearchOpen] = useState(false);
  const current = trees.find((t) => t.id === currentTreeId) ?? trees[0];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function isActive(item: NavItem) {
    if (item.exact) return pathname === item.href;
    if (item.match) return item.match.test(pathname);
    return pathname.startsWith(item.href);
  }

  function toggleTheme() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <TreeDeciduous className="size-4.5" />
          </span>
          <span className="font-heading text-[17px] font-semibold tracking-tight">Chazeau</span>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Généalogie
          </span>
        </Link>
      </div>

      {/* Tree switcher */}
      <div className="px-3 pb-2">
        <Menu>
          <MenuTrigger className="group flex w-full items-center gap-2.5 rounded-xl border border-sidebar-border bg-background px-2.5 py-2 text-left shadow-xs transition-colors hover:bg-muted/60">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-subtle font-heading text-sm font-semibold text-accent-foreground">
              {initials(current?.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{current?.name ?? "Aucun arbre"}</span>
              <span className="block text-xs text-muted-foreground">
                {current ? `${current.persons} personne${current.persons > 1 ? "s" : ""}` : "—"}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </MenuTrigger>
          <MenuContent className="w-64">
            <MenuLabel>Changer d&apos;arbre</MenuLabel>
            {trees.map((t) => (
              <MenuItem key={t.id} onClick={() => t.id !== currentTreeId && switchTree(t.id)}>
                <span className="inline-flex size-6 items-center justify-center rounded-md bg-muted text-[10px] font-semibold">
                  {initials(t.name)}
                </span>
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <span className="text-xs text-muted-foreground">{t.persons}</span>
                {t.id === currentTreeId && <Check className="!text-primary" />}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuLinkItem render={<Link href="/trees?new=1" />}>
              <Plus /> Nouvel arbre
            </MenuLinkItem>
            <MenuLinkItem render={<Link href="/trees" />}>
              <FolderTree /> Gérer mes arbres
            </MenuLinkItem>
          </MenuContent>
        </Menu>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV.map((group, gi) => (
          <div key={gi}>
            {group.title && (
              <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
                {group.title}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/70 hover:bg-muted hover:text-sidebar-foreground",
                      )}
                    >
                      <Icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <Menu>
          <MenuTrigger className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" />
            ) : (
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                {initials(user.name || user.email)}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.name ?? "Mon compte"}</span>
              <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
          </MenuTrigger>
          <MenuContent side="top" className="w-60">
            <MenuItem onClick={toggleTheme}>
              <Moon className="dark:hidden" />
              <Sun className="hidden dark:block" />
              Changer de thème
            </MenuItem>
            <MenuSeparator />
            <MenuItem onClick={() => logout()}>
              <LogOut /> Déconnexion
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-black/40"
            onClick={() => setDrawer(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-sidebar-border bg-sidebar shadow-2xl">
            <button
              aria-label="Fermer le menu"
              onClick={() => setDrawer(false)}
              className="absolute right-2 top-3 inline-flex size-8 items-center justify-center rounded-lg hover:bg-muted"
            >
              <X className="size-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/70 bg-background/85 px-3 backdrop-blur-md sm:px-5">
          <button
            onClick={() => setDrawer(true)}
            aria-label="Ouvrir le menu"
            className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted lg:hidden"
          >
            <MenuIcon className="size-5" />
          </button>

          <button
            onClick={() => setSearchOpen(true)}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted sm:max-w-md"
          >
            <Search className="size-4 shrink-0" />
            <span className="truncate">Rechercher une personne…</span>
            <kbd className="ml-auto hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] sm:inline">
              ⌘K
            </kbd>
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            {rootPersonId && (
              <Link
                href={`/tree?person=${rootPersonId}`}
                className="hidden h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-foreground/75 transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
              >
                <ListTree className="size-4" /> Mon arbre
              </Link>
            )}
            <Link
              href="/persons/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">Ajouter</span>
            </Link>
          </div>
        </header>

        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
