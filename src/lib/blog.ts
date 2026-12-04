import { getCollection, type CollectionEntry } from "astro:content";

export type BlogPost = CollectionEntry<"blog">;

export function sortPosts(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => {
    const dateDelta = Date.parse(b.data.date) - Date.parse(a.data.date);
    if (dateDelta !== 0) return dateDelta;
    return a.slug.localeCompare(b.slug);
  });
}

export function formatTagLabel(tag: string): string {
  return tag
    .trim()
    .split(/[-\s]+/)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

/** Comparison key so "Rust", "rust" and "distributed-systems" / "Distributed Systems" count as one topic. */
export function tagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/[-\s]+/g, " ");
}

/** Anchor id for a topic on the by-tags page ("Systems programming" -> "systems-programming"). */
export function tagSlug(tag: string): string {
  return tagKey(tag).replace(/\s+/g, "-");
}

/** Link to a topic's section on the by-tags page. */
export function tagHref(tag: string): string {
  return `/blog/by-tags/#${encodeURIComponent(tagSlug(tag))}`;
}

export function formatPostDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC"
  });
}

export function isPublished(post: BlogPost): boolean {
  return !post.data.draft;
}

export async function getPublishedPosts(): Promise<BlogPost[]> {
  const posts = await getCollection("blog");
  return sortPosts(posts.filter(isPublished));
}
