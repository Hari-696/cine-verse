import {
  BookmarkIcon,
  ChevronDownIcon,
  CompassIcon,
  LogInIcon,
  LogOutIcon,
  MoonIcon,
  SettingsIcon,
  SunMediumIcon,
  UserIcon,
} from "lucide-react";
import type { ReactElement } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

function resolveAvatarUrl(session: ReturnType<typeof useAuth>["session"]): string | undefined {
  const raw = session?.user.user_metadata?.avatar_url;
  return typeof raw === "string" && raw.length > 0 ? raw : undefined;
}

function resolveInitials(displayName: string | null | undefined, email: string | null | undefined): string {
  const name = displayName?.trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const local = email?.trim();
  return local ? local[0]!.toUpperCase() : "";
}

export function ProfileDropdown(): ReactElement {
  const { session, signOut } = useAuth();
  const { data: profile } = useProfile();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const user = session?.user;
  const isAnonymous = user?.is_anonymous === true;
  const email = user?.email ?? null;
  const displayName = profile?.displayName ?? null;
  const avatarUrl = resolveAvatarUrl(session);
  const initials = resolveInitials(displayName, email);

  const headerTitle = isAnonymous
    ? "Guest Explorer"
    : displayName ?? (email ? email.split("@")[0] : null) ?? "Explorer";
  const headerSubtitle = isAnonymous ? "Browsing anonymously" : email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Profile menu"
          className="flex h-9 items-center justify-center gap-1 rounded-lg border border-border bg-card px-2 text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <Avatar className="h-6 w-6">
            {avatarUrl ? <AvatarImage alt="Profile image" src={avatarUrl} /> : null}
            <AvatarFallback className="text-[10px]">
              {initials || <UserIcon aria-hidden="true" size={14} />}
            </AvatarFallback>
          </Avatar>
          <ChevronDownIcon aria-hidden="true" className="opacity-60" size={14} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className={cn("z-[1000] max-w-64")}>
        <DropdownMenuLabel className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-foreground text-sm">{headerTitle}</span>
          {headerSubtitle ? (
            <span className="truncate font-normal text-muted-foreground text-xs">{headerSubtitle}</span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/watchlist">
              <BookmarkIcon aria-hidden="true" className="opacity-60" size={16} />
              <span>My Watchlist</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/browse">
              <CompassIcon aria-hidden="true" className="opacity-60" size={16} />
              <span>Browse</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? (
              <SunMediumIcon aria-hidden="true" className="opacity-60" size={16} />
            ) : (
              <MoonIcon aria-hidden="true" className="opacity-60" size={16} />
            )}
            <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <SettingsIcon aria-hidden="true" className="opacity-60" size={16} />
              <span>Settings</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {isAnonymous || !user ? (
          <DropdownMenuItem asChild>
            <Link to="/auth">
              <LogInIcon aria-hidden="true" className="opacity-60" size={16} />
              <span>Sign In / Create Account</span>
            </Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            onClick={() => {
              void signOut();
              navigate("/");
            }}
          >
            <LogOutIcon aria-hidden="true" className="opacity-60" size={16} />
            <span>Sign Out</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}