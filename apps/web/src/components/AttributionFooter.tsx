import { cn } from "@/lib/utils";

export function AttributionFooter({ className }: { className?: string | undefined }) {
  return (
    <footer
      className={cn(
        // relative z-10 keeps the attribution links clickable above the
        // fixed z-0 globe canvas while staying below the z-40 navbar and the
        // z-50 bottom dock.
        "relative z-10 mx-auto w-full min-w-0 max-w-[1480px] overflow-x-clip px-4 pb-8 pt-4 text-center text-[11px] leading-relaxed text-muted-foreground sm:px-6 lg:px-8",
        className,
      )}
    >
      <p>
        This product uses the{" "}
        <a
          className="text-soft underline decoration-line underline-offset-2 hover:text-foreground inline-block min-h-[24px] align-middle"
          href="https://www.themoviedb.org/"
          target="_blank"
          rel="noreferrer"
        >
          TMDB API
        </a>{" "}
        but is not endorsed or certified by TMDB. Anime metadata by{" "}
        <a
          className="text-soft underline decoration-line underline-offset-2 hover:text-foreground inline-block min-h-[24px] align-middle"
          href="https://anilist.co/"
          target="_blank"
          rel="noreferrer"
        >
          AniList
        </a>
        .
      </p>
      <p className="mt-1">Availability information is provided by JustWatch via TMDB. No video is hosted by Abhinayam.</p>
    </footer>
  );
}
