import { filterAniListStreamingLinks } from "./anilist.ts";

Deno.test("AniList external links retain only valid STREAMING entries", () => {
  const links = filterAniListStreamingLinks([
    {
      site: "Netflix",
      url: "https://www.netflix.com/title/80057281",
      type: "STREAMING",
      icon: "https://example.test/netflix.png",
      color: "#e50914",
      language: "Japanese",
      notes: "Official",
    },
    {
      site: "Crunchyroll",
      url: "https://www.crunchyroll.com/series/G6NQ5DWZ6",
      type: "STREAMING",
      icon: null,
      color: null,
      language: null,
      notes: null,
    },
    {
      site: "Official Site",
      url: "https://example.test/anime",
      type: "OFFICIAL_SITE",
      icon: null,
      language: null,
    },
    {
      site: "Anime Twitter",
      url: "https://twitter.com/anime",
      type: "SOCIAL",
      icon: null,
      language: null,
    },
    {
      site: "Unsafe",
      url: "javascript:alert(1)",
      type: "STREAMING",
      icon: null,
      language: null,
    },
  ]);

  const expected = [
    {
      site: "Netflix",
      url: "https://www.netflix.com/title/80057281",
      type: "STREAMING",
      icon: "https://example.test/netflix.png",
      color: "#e50914",
      language: "Japanese",
      notes: "Official",
    },
    {
      site: "Crunchyroll",
      url: "https://www.crunchyroll.com/series/G6NQ5DWZ6",
      type: "STREAMING",
      icon: null,
      color: null,
      language: null,
      notes: null,
    },
  ];
  if (JSON.stringify(links) !== JSON.stringify(expected)) {
    throw new Error(`Unexpected streaming links: ${JSON.stringify(links)}`);
  }
});

Deno.test("AniList streaming filtering handles missing and invalid link collections", () => {
  if (filterAniListStreamingLinks(null).length !== 0) {
    throw new Error("Expected no links for a missing collection");
  }
  if (
    filterAniListStreamingLinks([{ type: "STREAMING", site: "", url: "" }]).length !== 0
  ) {
    throw new Error("Expected incomplete streaming links to be rejected");
  }
});
