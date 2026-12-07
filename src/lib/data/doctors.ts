import type { Doctor } from "@familydent/contracts/content-types";
import { loadContent } from "../api";

export async function getDoctors(): Promise<Doctor[]> {
  return loadContent("doctors");
}
