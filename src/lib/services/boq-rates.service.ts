import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { BoqRateItem, BoqTradeGroup, UpdateBoqRateItemInput } from "@/types/domain/boq-rate-item";

function mapBoqItem(row: {
  id: string;
  key: string;
  label: string;
  unit: string;
  qtyPerSqft: number;
  group: string;
  minQty: number | null;
  discrete: boolean;
  rateEssential: number;
  rateSmart: number;
  ratePremium: number;
  rateSignature: number;
  rationale: string;
  updatedAt: Date;
  updatedBy: string | null;
}): BoqRateItem {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    unit: row.unit,
    qtyPerSqft: row.qtyPerSqft,
    group: row.group as BoqTradeGroup,
    ...(row.minQty !== null ? { minQty: row.minQty } : {}),
    discrete: row.discrete,
    ratePerUnit: {
      essential: row.rateEssential,
      smart: row.rateSmart,
      premium: row.ratePremium,
      signature: row.rateSignature,
    },
    rationale: row.rationale,
    updatedAt: row.updatedAt.toISOString(),
    ...(row.updatedBy ? { updatedBy: row.updatedBy } : {}),
  };
}

export async function listBoqRateItems(): Promise<BoqRateItem[]> {
  const rows = await prisma.boqRateItem.findMany({ orderBy: { id: "asc" } });
  return rows.map(mapBoqItem);
}

export async function updateBoqRateItem(
  id: string,
  patch: UpdateBoqRateItemInput,
  actor: { name: string }
): Promise<BoqRateItem> {
  const existing = await prisma.boqRateItem.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "BOQ rate item not found.", 404);

  const row = await prisma.boqRateItem.update({
    where: { id },
    data: {
      ...(patch.qtyPerSqft !== undefined ? { qtyPerSqft: patch.qtyPerSqft } : {}),
      ...(patch.rationale !== undefined ? { rationale: patch.rationale.trim() } : {}),
      ...(patch.ratePerUnit?.essential !== undefined
        ? { rateEssential: patch.ratePerUnit.essential }
        : {}),
      ...(patch.ratePerUnit?.smart !== undefined ? { rateSmart: patch.ratePerUnit.smart } : {}),
      ...(patch.ratePerUnit?.premium !== undefined
        ? { ratePremium: patch.ratePerUnit.premium }
        : {}),
      ...(patch.ratePerUnit?.signature !== undefined
        ? { rateSignature: patch.ratePerUnit.signature }
        : {}),
      updatedBy: actor.name,
    },
  });
  return mapBoqItem(row);
}
