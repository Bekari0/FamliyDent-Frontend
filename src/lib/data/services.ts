import type { Service } from "./types";
import { loadContent } from "../api";

export async function getServices(): Promise<Service[]> {
  return loadContent<Service>("services");
}
