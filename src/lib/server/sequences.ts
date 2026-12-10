import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

type TxClient = Prisma.TransactionClient;

/**
 * Generates an atomic, race-free sequential integer for a named counter key.
 */
export async function nextSequenceValue(key: string, tx?: TxClient): Promise<number> {
  const client = tx ?? prisma;
  const counter = await client.sequenceCounter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return counter.value;
}

export async function nextContractNumber(state: string, city: string, tx?: TxClient): Promise<string> {
  const year = new Date().getFullYear();
  const cleanState = state.trim().replace(/\s+/g, "") || "India";
  const cleanCity = city.trim().replace(/\s+/g, "") || "City";
  const seq = await nextSequenceValue(`contract:${cleanState}:${cleanCity}:${year}`, tx);
  return `BB/${cleanState}/${cleanCity}/${year}/${String(seq).padStart(5, "0")}`;
}

export async function nextPrefixedNumber(
  prefix: "REQ" | "RFQ" | "PO" | "GRN" | "MRC" | "MR" | "DPR",
  pad = 4,
  tx?: TxClient
): Promise<string> {
  const year = new Date().getFullYear();
  const key = prefix === "MR" || prefix === "DPR" ? `${prefix}` : `${prefix}:${year}`;
  const seq = await nextSequenceValue(key, tx);
  if (prefix === "MR" || prefix === "DPR") {
    return `${prefix}-${String(seq).padStart(pad, "0")}`;
  }
  return `BB-${prefix}-${year}-${String(seq).padStart(pad, "0")}`;
}

const VENDOR_SERIES_START: Record<string, number> = {
  service_and_supply: 100000,
  service: 200000,
  supply: 300000,
  specialised_work: 400000,
  machinery_hiring: 500000,
  design_detailing_consultancy: 600000,
};

export async function nextVendorCode(codeSeriesCategory: string, tx?: TxClient): Promise<string> {
  const base = VENDOR_SERIES_START[codeSeriesCategory] ?? 100000;
  const seq = await nextSequenceValue(`vendor:${codeSeriesCategory}`, tx);
  return String(base + seq);
}
