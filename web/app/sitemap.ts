import type { MetadataRoute } from "next";
import { ARTICLES, SITE, Article, path, read } from "@/lib/preview";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const items = await read<Article>(`${ARTICLES}&order=kickoff_utc.desc&limit=1000`);
  return [
    { url: SITE },
    { url: `${SITE}/preview` },
    ...items.map((a) => ({ url: `${SITE}${path(a.matches)}` })),
  ];
}
