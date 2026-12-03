import type { Doctor } from "./types";
import { loadContent } from "../api";

export async function getDoctors(): Promise<Doctor[]> {
  return loadContent<Doctor>("doctors");
}
