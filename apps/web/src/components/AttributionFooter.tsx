export function AttributionFooter() {
  return (
    <footer className="mx-auto w-full min-w-0 max-w-[1480px] overflow-x-clip px-4 pb-8 pt-4 text-center text-[11px] leading-relaxed text-muted-foreground sm:px-6 lg:px-8">
      <p>
        This product uses the{" "}
        <a className="text-soft underline decoration-line underline-offset-2 hover:text-white" href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB API</a>{" "}
        but is not endorsed or certified by TMDB. Anime metadata by{" "}
        <a className="text-soft underline decoration-line underline-offset-2 hover:text-white" href="https://anilist.co/" target="_blank" rel="noreferrer">AniList</a>.
      </p>
      <p className="mt-1">Availability information is provided by JustWatch via TMDB. No video is hosted by Cine-Verse.</p>
    </footer>
  );
}
