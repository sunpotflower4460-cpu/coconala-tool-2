import { invoke } from "@tauri-apps/api/core";

export const isIos = import.meta.env.MODE === "ios";

interface StoreState {
  unlocked: boolean;
  price?: string;
  outcome?: "pending" | "cancelled";
}

export function iosStore(action: "status" | "offer" | "purchase" | "restore"): Promise<StoreState> {
  return invoke<StoreState>("ios_store", { action });
}

export function shareIosPdf(documentId: number, documentNumber: string | null): Promise<void> {
  const safeNumber = documentNumber?.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 56);
  const filename = `mitsumori-${safeNumber || documentId}.pdf`;
  return invoke("ios_share_pdf", { filename });
}
