import type { BlogPost } from "./types";
import { loadContent } from "../api";

export async function getBlogPosts(): Promise<BlogPost[]> {
  return loadContent<BlogPost>("blogPosts");
}
