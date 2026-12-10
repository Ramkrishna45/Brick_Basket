import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { ContractCategory } from "@/types/domain/contract";
import type { CostEntry, CreateCostEntryInput, UpdateCostEntryInput } from "@/types/domain/cost-entry";
import type { CreateInvoiceInput, Invoice, UpdateInvoiceInput } from "@/types/domain/invoice";
import type { CreatePaymentInput, Payment, PaymentDirection, PaymentMode, UpdatePaymentInput } from "@/types/domain/payment";
import type { BankTransaction, CreateBankTransactionInput, UpdateBankTransactionInput } from "@/types/domain/bank-transaction";
import type { CreateTaxRecordInput, TaxRecord, TaxRecordType, UpdateTaxRecordInput } from "@/types/domain/tax-record";
import type { CreateFixedAssetInput, FixedAsset, FixedAssetCategory, FixedAssetStatus, UpdateFixedAssetInput } from "@/types/domain/fixed-asset";
import type { CreateGSTRRecordInput, GSTRRecord, GSTRRecordType, UpdateGSTRRecordInput } from "@/types/domain/gstr-record";
import type { CostListParams } from "@/lib/api/adapters/cost-adapter";
import type { InvoiceListParams } from "@/lib/api/adapters/invoices-adapter";
import type { PaymentListParams } from "@/lib/api/adapters/payments-adapter";
import type { BankTransactionListParams } from "@/lib/api/adapters/bank-adapter";
import type { TaxRecordListParams } from "@/lib/api/adapters/tax-records-adapter";
import type { FixedAssetListParams } from "@/lib/api/adapters/fixed-assets-adapter";
import type { GSTRListParams } from "@/lib/api/adapters/gstr-adapter";

export const FIXED_ASSET_MIN_VALUE = 5000;

// ---------- Cost Entries ----------
function mapCostEntry(row: {
  id: string;
  projectId: string;
  category: string;
  budgetAmount: number;
  actualAmount: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): CostEntry {
  return {
    id: row.id,
    projectId: row.projectId,
    category: row.category as ContractCategory,
    budgetAmount: row.budgetAmount,
    actualAmount: row.actualAmount,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCostEntries(params: CostListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "category";
  const sortDir = params.sortDir === "desc" ? "desc" : "asc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.category) where.category = params.category;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { category: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.costEntry.count({ where }),
    prisma.costEntry.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapCostEntry), total, page, pageSize };
}

export async function getCostEntryById(id: string): Promise<CostEntry | null> {
  const row = await prisma.costEntry.findUnique({ where: { id } });
  return row ? mapCostEntry(row) : null;
}

export async function createCostEntry(input: CreateCostEntryInput): Promise<CostEntry> {
  const row = await prisma.costEntry.create({
    data: {
      projectId: input.projectId,
      category: input.category,
      budgetAmount: input.budgetAmount,
      actualAmount: input.actualAmount,
      notes: input.notes?.trim() || null,
    },
  });
  return mapCostEntry(row);
}

export async function updateCostEntry(id: string, patch: UpdateCostEntryInput): Promise<CostEntry> {
  const existing = await prisma.costEntry.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Cost entry not found.", 404);

  const row = await prisma.costEntry.update({
    where: { id },
    data: {
      ...(patch.budgetAmount !== undefined ? { budgetAmount: patch.budgetAmount } : {}),
      ...(patch.actualAmount !== undefined ? { actualAmount: patch.actualAmount } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapCostEntry(row);
}

// ---------- Invoices ----------
function mapInvoice(row: {
  id: string;
  purchaseOrderId: string;
  vendorId: string;
  projectId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  invoiceCopyFileName: string | null;
  invoiceCopyFileSizeBytes: number | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Invoice {
  return {
    id: row.id,
    purchaseOrderId: row.purchaseOrderId,
    vendorId: row.vendorId,
    projectId: row.projectId,
    invoiceNumber: row.invoiceNumber,
    invoiceDate: row.invoiceDate,
    invoiceAmount: row.invoiceAmount,
    ...(row.invoiceCopyFileName ? { invoiceCopyFileName: row.invoiceCopyFileName } : {}),
    ...(row.invoiceCopyFileSizeBytes !== null
      ? { invoiceCopyFileSizeBytes: row.invoiceCopyFileSizeBytes }
      : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listInvoices(params: InvoiceListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "invoiceDate";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.vendorId) where.vendorId = params.vendorId;
  if (params.purchaseOrderId) where.purchaseOrderId = params.purchaseOrderId;
  if (params.search) {
    where.invoiceNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapInvoice), total, page, pageSize };
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  const row = await prisma.invoice.findUnique({ where: { id } });
  return row ? mapInvoice(row) : null;
}

export async function createInvoice(
  input: CreateInvoiceInput & { invoiceCopyStorageKey?: string }
): Promise<Invoice> {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: input.purchaseOrderId } });
  if (!po) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (po.status !== "issued") {
    throw new HttpServiceError("CONFLICT", "Invoices can only be recorded against issued POs.", 409);
  }

  const row = await prisma.invoice.create({
    data: {
      purchaseOrderId: po.id,
      vendorId: po.vendorId,
      projectId: po.projectId,
      invoiceNumber: input.invoiceNumber.trim(),
      invoiceDate: input.invoiceDate,
      invoiceAmount: input.invoiceAmount,
      invoiceCopyFileName: input.invoiceCopyFileName ?? null,
      invoiceCopyFileSizeBytes: input.invoiceCopyFileSizeBytes ?? null,
      invoiceCopyStorageKey: input.invoiceCopyStorageKey ?? null,
      notes: input.notes?.trim() || null,
    },
  });
  return mapInvoice(row);
}

export async function updateInvoice(id: string, patch: UpdateInvoiceInput): Promise<Invoice> {
  const existing = await prisma.invoice.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Invoice not found.", 404);

  const row = await prisma.invoice.update({
    where: { id },
    data: {
      ...(patch.invoiceNumber !== undefined ? { invoiceNumber: patch.invoiceNumber.trim() } : {}),
      ...(patch.invoiceDate !== undefined ? { invoiceDate: patch.invoiceDate } : {}),
      ...(patch.invoiceAmount !== undefined ? { invoiceAmount: patch.invoiceAmount } : {}),
      ...(patch.invoiceCopyFileName !== undefined
        ? { invoiceCopyFileName: patch.invoiceCopyFileName }
        : {}),
      ...(patch.invoiceCopyFileSizeBytes !== undefined
        ? { invoiceCopyFileSizeBytes: patch.invoiceCopyFileSizeBytes }
        : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapInvoice(row);
}

// ---------- Payments & Receipts ----------
function mapPayment(row: {
  id: string;
  direction: string;
  projectId: string;
  invoiceId: string | null;
  vendorId: string | null;
  contractId: string | null;
  customerId: string | null;
  amount: number;
  paymentDate: string;
  mode: string;
  referenceNumber: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Payment {
  return {
    id: row.id,
    direction: row.direction as PaymentDirection,
    projectId: row.projectId,
    ...(row.invoiceId ? { invoiceId: row.invoiceId } : {}),
    ...(row.vendorId ? { vendorId: row.vendorId } : {}),
    ...(row.contractId ? { contractId: row.contractId } : {}),
    ...(row.customerId ? { customerId: row.customerId } : {}),
    amount: row.amount,
    paymentDate: row.paymentDate,
    mode: row.mode as PaymentMode,
    ...(row.referenceNumber ? { referenceNumber: row.referenceNumber } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listPayments(params: PaymentListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "paymentDate";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.direction) where.direction = params.direction;
  if (params.projectId) where.projectId = params.projectId;
  if (params.invoiceId) where.invoiceId = params.invoiceId;
  if (params.contractId) where.contractId = params.contractId;
  if (params.customerId) where.customerId = params.customerId;
  if (params.search) {
    where.referenceNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapPayment), total, page, pageSize };
}

export async function getPaymentById(id: string): Promise<Payment | null> {
  const row = await prisma.payment.findUnique({ where: { id } });
  return row ? mapPayment(row) : null;
}

export async function createPayment(
  input: CreatePaymentInput & { idempotencyKey?: string }
): Promise<Payment> {
  if (input.idempotencyKey) {
    const existing = await prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) return mapPayment(existing);
  }

  let vendorId: string | null = null;
  let customerId: string | null = null;

  if (input.direction === "payment") {
    if (!input.invoiceId) {
      throw new HttpServiceError("VALIDATION_ERROR", "Vendor payment requires an invoiceId.", 422);
    }
    const invoice = await prisma.invoice.findUnique({ where: { id: input.invoiceId } });
    if (!invoice) throw new HttpServiceError("NOT_FOUND", "Invoice not found.", 404);
    vendorId = invoice.vendorId;
  } else {
    if (!input.contractId) {
      throw new HttpServiceError("VALIDATION_ERROR", "Customer receipt requires a contractId.", 422);
    }
    const contract = await prisma.contract.findUnique({ where: { id: input.contractId } });
    if (!contract) throw new HttpServiceError("NOT_FOUND", "Contract not found.", 404);
    if (contract.status !== "accepted") {
      throw new HttpServiceError("CONFLICT", "Receipts can only be recorded against accepted contracts.", 409);
    }
    customerId = contract.customerId;
  }

  const row = await prisma.payment.create({
    data: {
      direction: input.direction,
      projectId: input.projectId,
      invoiceId: input.direction === "payment" ? input.invoiceId! : null,
      vendorId,
      contractId: input.direction === "receipt" ? input.contractId! : null,
      customerId,
      amount: input.amount,
      paymentDate: input.paymentDate,
      mode: input.mode,
      referenceNumber: input.referenceNumber?.trim() || null,
      idempotencyKey: input.idempotencyKey || null,
      notes: input.notes?.trim() || null,
    },
  });
  return mapPayment(row);
}

export async function updatePayment(id: string, patch: UpdatePaymentInput): Promise<Payment> {
  const existing = await prisma.payment.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Payment not found.", 404);

  const row = await prisma.payment.update({
    where: { id },
    data: {
      ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
      ...(patch.paymentDate !== undefined ? { paymentDate: patch.paymentDate } : {}),
      ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
      ...(patch.referenceNumber !== undefined
        ? { referenceNumber: patch.referenceNumber?.trim() || null }
        : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapPayment(row);
}

// ---------- Bank & Cash Transactions ----------
function mapBankTx(row: {
  id: string;
  paymentId: string | null;
  partyOrVendorCode: string;
  paymentAmount: number;
  invoiceNumber: string;
  accountNumber: string | null;
  utrNumber: string | null;
  projectId: string;
  yearOfExecution: number;
  state: string;
  city: string;
  taxAmount: number;
  tdsDetails: string | null;
  gstin: string | null;
  taxComponent: string | null;
  itcApplicable: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): BankTransaction {
  return {
    id: row.id,
    ...(row.paymentId ? { paymentId: row.paymentId } : {}),
    partyOrVendorCode: row.partyOrVendorCode,
    paymentAmount: row.paymentAmount,
    invoiceNumber: row.invoiceNumber,
    ...(row.accountNumber ? { accountNumber: row.accountNumber } : {}),
    ...(row.utrNumber ? { utrNumber: row.utrNumber } : {}),
    projectId: row.projectId,
    yearOfExecution: row.yearOfExecution,
    state: row.state,
    city: row.city,
    taxAmount: row.taxAmount,
    ...(row.tdsDetails ? { tdsDetails: row.tdsDetails } : {}),
    ...(row.gstin ? { gstin: row.gstin } : {}),
    ...(row.taxComponent ? { taxComponent: row.taxComponent } : {}),
    itcApplicable: row.itcApplicable,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listBankTransactions(params: BankTransactionListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.yearOfExecution) where.yearOfExecution = params.yearOfExecution;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { partyOrVendorCode: { contains: q, mode: "insensitive" } },
      { invoiceNumber: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.bankTransaction.count({ where }),
    prisma.bankTransaction.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapBankTx), total, page, pageSize };
}

export async function getBankTransactionById(id: string): Promise<BankTransaction | null> {
  const row = await prisma.bankTransaction.findUnique({ where: { id } });
  return row ? mapBankTx(row) : null;
}

export async function createBankTransaction(
  input: CreateBankTransactionInput
): Promise<BankTransaction> {
  if (input.paymentId) {
    const p = await prisma.payment.findUnique({ where: { id: input.paymentId }, select: { id: true } });
    if (!p) throw new HttpServiceError("VALIDATION_ERROR", "Referenced Payment not found.", 422);
  }

  const row = await prisma.bankTransaction.create({
    data: {
      paymentId: input.paymentId || null,
      partyOrVendorCode: input.partyOrVendorCode.trim(),
      paymentAmount: input.paymentAmount,
      invoiceNumber: input.invoiceNumber.trim(),
      accountNumber: input.accountNumber?.trim() || null,
      utrNumber: input.utrNumber?.trim() || null,
      projectId: input.projectId,
      yearOfExecution: input.yearOfExecution,
      state: input.state.trim(),
      city: input.city.trim(),
      taxAmount: input.taxAmount,
      tdsDetails: input.tdsDetails?.trim() || null,
      gstin: input.gstin?.trim() || null,
      taxComponent: input.taxComponent?.trim() || null,
      itcApplicable: input.itcApplicable,
      notes: input.notes?.trim() || null,
    },
  });
  return mapBankTx(row);
}

export async function updateBankTransaction(
  id: string,
  patch: UpdateBankTransactionInput
): Promise<BankTransaction> {
  const existing = await prisma.bankTransaction.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Bank transaction not found.", 404);

  if (patch.paymentId) {
    const p = await prisma.payment.findUnique({ where: { id: patch.paymentId }, select: { id: true } });
    if (!p) throw new HttpServiceError("VALIDATION_ERROR", "Referenced Payment not found.", 422);
  }

  const row = await prisma.bankTransaction.update({
    where: { id },
    data: {
      ...(patch.paymentId !== undefined ? { paymentId: patch.paymentId || null } : {}),
      ...(patch.partyOrVendorCode !== undefined
        ? { partyOrVendorCode: patch.partyOrVendorCode.trim() }
        : {}),
      ...(patch.paymentAmount !== undefined ? { paymentAmount: patch.paymentAmount } : {}),
      ...(patch.invoiceNumber !== undefined ? { invoiceNumber: patch.invoiceNumber.trim() } : {}),
      ...(patch.accountNumber !== undefined ? { accountNumber: patch.accountNumber?.trim() || null } : {}),
      ...(patch.utrNumber !== undefined ? { utrNumber: patch.utrNumber?.trim() || null } : {}),
      ...(patch.projectId !== undefined ? { projectId: patch.projectId } : {}),
      ...(patch.yearOfExecution !== undefined ? { yearOfExecution: patch.yearOfExecution } : {}),
      ...(patch.state !== undefined ? { state: patch.state.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.taxAmount !== undefined ? { taxAmount: patch.taxAmount } : {}),
      ...(patch.tdsDetails !== undefined ? { tdsDetails: patch.tdsDetails?.trim() || null } : {}),
      ...(patch.gstin !== undefined ? { gstin: patch.gstin?.trim() || null } : {}),
      ...(patch.taxComponent !== undefined ? { taxComponent: patch.taxComponent?.trim() || null } : {}),
      ...(patch.itcApplicable !== undefined ? { itcApplicable: patch.itcApplicable } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapBankTx(row);
}

// ---------- Tax Records ----------
function mapTaxRecord(row: {
  id: string;
  type: string;
  name: string;
  authority: string;
  projectId: string | null;
  amount: number;
  dueDate: string;
  paidDate: string | null;
  referenceNumber: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): TaxRecord {
  return {
    id: row.id,
    type: row.type as TaxRecordType,
    name: row.name,
    authority: row.authority,
    ...(row.projectId ? { projectId: row.projectId } : {}),
    amount: row.amount,
    dueDate: row.dueDate,
    paidDate: row.paidDate,
    ...(row.referenceNumber ? { referenceNumber: row.referenceNumber } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listTaxRecords(params: TaxRecordListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "dueDate";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.type) where.type = params.type;
  if (params.projectId) where.projectId = params.projectId;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { authority: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.taxRecord.count({ where }),
    prisma.taxRecord.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapTaxRecord), total, page, pageSize };
}

export async function getTaxRecordById(id: string): Promise<TaxRecord | null> {
  const row = await prisma.taxRecord.findUnique({ where: { id } });
  return row ? mapTaxRecord(row) : null;
}

export async function createTaxRecord(input: CreateTaxRecordInput): Promise<TaxRecord> {
  const row = await prisma.taxRecord.create({
    data: {
      type: input.type,
      name: input.name.trim(),
      authority: input.authority.trim(),
      projectId: input.projectId || null,
      amount: input.amount,
      dueDate: input.dueDate,
      paidDate: input.paidDate || null,
      referenceNumber: input.referenceNumber?.trim() || null,
      notes: input.notes?.trim() || null,
    },
  });
  return mapTaxRecord(row);
}

export async function updateTaxRecord(id: string, patch: UpdateTaxRecordInput): Promise<TaxRecord> {
  const existing = await prisma.taxRecord.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Tax record not found.", 404);

  const row = await prisma.taxRecord.update({
    where: { id },
    data: {
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.authority !== undefined ? { authority: patch.authority.trim() } : {}),
      ...(patch.projectId !== undefined ? { projectId: patch.projectId || null } : {}),
      ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
      ...(patch.paidDate !== undefined ? { paidDate: patch.paidDate || null } : {}),
      ...(patch.referenceNumber !== undefined
        ? { referenceNumber: patch.referenceNumber?.trim() || null }
        : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapTaxRecord(row);
}

// ---------- Fixed Assets ----------
function mapFixedAsset(row: {
  id: string;
  assetName: string;
  category: string;
  value: number;
  purchaseDate: string;
  vendorId: string | null;
  projectId: string | null;
  serialNumber: string | null;
  status: string;
  disposedAt: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): FixedAsset {
  return {
    id: row.id,
    assetName: row.assetName,
    category: row.category as FixedAssetCategory,
    value: row.value,
    purchaseDate: row.purchaseDate,
    ...(row.vendorId ? { vendorId: row.vendorId } : {}),
    ...(row.projectId ? { projectId: row.projectId } : {}),
    ...(row.serialNumber ? { serialNumber: row.serialNumber } : {}),
    status: row.status as FixedAssetStatus,
    disposedAt: row.disposedAt,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listFixedAssets(params: FixedAssetListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "purchaseDate";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.category) where.category = params.category;
  if (params.projectId) where.projectId = params.projectId;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { assetName: { contains: q, mode: "insensitive" } },
      { serialNumber: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.fixedAsset.count({ where }),
    prisma.fixedAsset.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapFixedAsset), total, page, pageSize };
}

export async function getFixedAssetById(id: string): Promise<FixedAsset | null> {
  const row = await prisma.fixedAsset.findUnique({ where: { id } });
  return row ? mapFixedAsset(row) : null;
}

export async function createFixedAsset(input: CreateFixedAssetInput): Promise<FixedAsset> {
  if (input.value <= FIXED_ASSET_MIN_VALUE) {
    throw new HttpServiceError(
      "VALIDATION_ERROR",
      `Fixed asset value must exceed ₹${FIXED_ASSET_MIN_VALUE}.`,
      422
    );
  }

  const row = await prisma.fixedAsset.create({
    data: {
      assetName: input.assetName.trim(),
      category: input.category,
      value: input.value,
      purchaseDate: input.purchaseDate,
      vendorId: input.vendorId || null,
      projectId: input.projectId || null,
      serialNumber: input.serialNumber?.trim() || null,
      status: input.status ?? "active",
      disposedAt: input.status === "disposed" ? input.disposedAt || null : null,
      notes: input.notes?.trim() || null,
    },
  });
  return mapFixedAsset(row);
}

export async function updateFixedAsset(
  id: string,
  patch: UpdateFixedAssetInput
): Promise<FixedAsset> {
  const existing = await prisma.fixedAsset.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Fixed asset not found.", 404);
  if (patch.value !== undefined && patch.value <= FIXED_ASSET_MIN_VALUE) {
    throw new HttpServiceError(
      "VALIDATION_ERROR",
      `Fixed asset value must exceed ₹${FIXED_ASSET_MIN_VALUE}.`,
      422
    );
  }

  const row = await prisma.fixedAsset.update({
    where: { id },
    data: {
      ...(patch.assetName !== undefined ? { assetName: patch.assetName.trim() } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.value !== undefined ? { value: patch.value } : {}),
      ...(patch.purchaseDate !== undefined ? { purchaseDate: patch.purchaseDate } : {}),
      ...(patch.vendorId !== undefined ? { vendorId: patch.vendorId || null } : {}),
      ...(patch.projectId !== undefined ? { projectId: patch.projectId || null } : {}),
      ...(patch.serialNumber !== undefined ? { serialNumber: patch.serialNumber?.trim() || null } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.disposedAt !== undefined ? { disposedAt: patch.disposedAt || null } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapFixedAsset(row);
}

// ---------- GSTR Records ----------
function mapGSTR(row: {
  id: string;
  type: string;
  period: string;
  projectId: string | null;
  grnId: string | null;
  vendorId: string | null;
  contractId: string | null;
  saleDescription: string | null;
  customerId: string | null;
  gstin: string | null;
  taxableValue: number;
  taxAmount: number;
  invoiceReference: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): GSTRRecord {
  return {
    id: row.id,
    type: row.type as GSTRRecordType,
    period: row.period,
    ...(row.projectId ? { projectId: row.projectId } : {}),
    ...(row.grnId ? { grnId: row.grnId } : {}),
    ...(row.vendorId ? { vendorId: row.vendorId } : {}),
    ...(row.contractId ? { contractId: row.contractId } : {}),
    ...(row.saleDescription ? { saleDescription: row.saleDescription } : {}),
    ...(row.customerId ? { customerId: row.customerId } : {}),
    ...(row.gstin ? { gstin: row.gstin } : {}),
    taxableValue: row.taxableValue,
    taxAmount: row.taxAmount,
    ...(row.invoiceReference ? { invoiceReference: row.invoiceReference } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listGSTRRecords(params: GSTRListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "period";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.type) where.type = params.type;
  if (params.projectId) where.projectId = params.projectId;
  if (params.period) where.period = params.period;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { invoiceReference: { contains: q, mode: "insensitive" } },
      { saleDescription: { contains: q, mode: "insensitive" } },
      { gstin: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.gSTRRecord.count({ where }),
    prisma.gSTRRecord.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(mapGSTR), total, page, pageSize };
}

export async function getGSTRRecordById(id: string): Promise<GSTRRecord | null> {
  const row = await prisma.gSTRRecord.findUnique({ where: { id } });
  return row ? mapGSTR(row) : null;
}

export async function createGSTRRecord(input: CreateGSTRRecordInput): Promise<GSTRRecord> {
  let vendorId: string | null = null;
  let customerId: string | null = null;
  let projectId: string | null = input.projectId || null;

  if (input.type === "purchase") {
    if (!input.grnId) {
      throw new HttpServiceError("VALIDATION_ERROR", "Purchase GSTR entry requires a GRN.", 422);
    }
    const grn = await prisma.gRN.findUnique({ where: { id: input.grnId } });
    if (!grn) throw new HttpServiceError("NOT_FOUND", "Referenced GRN not found.", 404);
    vendorId = grn.vendorId;
    projectId = projectId ?? grn.projectId;
  } else if (input.contractId) {
    const contract = await prisma.contract.findUnique({ where: { id: input.contractId } });
    if (!contract) throw new HttpServiceError("NOT_FOUND", "Referenced Contract not found.", 404);
    if (contract.status !== "accepted") {
      throw new HttpServiceError("CONFLICT", "Sales GSTR link requires an accepted Contract.", 409);
    }
    customerId = contract.customerId;
    projectId = projectId ?? contract.projectId;
  }

  const row = await prisma.gSTRRecord.create({
    data: {
      type: input.type,
      period: input.period,
      projectId,
      grnId: input.grnId || null,
      vendorId,
      contractId: input.contractId || null,
      saleDescription: input.saleDescription?.trim() || null,
      customerId,
      gstin: input.gstin?.trim() || null,
      taxableValue: input.taxableValue,
      taxAmount: input.taxAmount,
      invoiceReference: input.invoiceReference?.trim() || null,
      notes: input.notes?.trim() || null,
    },
  });
  return mapGSTR(row);
}

export async function updateGSTRRecord(id: string, patch: UpdateGSTRRecordInput): Promise<GSTRRecord> {
  const existing = await prisma.gSTRRecord.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "GSTR record not found.", 404);

  const row = await prisma.gSTRRecord.update({
    where: { id },
    data: {
      ...(patch.period !== undefined ? { period: patch.period } : {}),
      ...(patch.taxableValue !== undefined ? { taxableValue: patch.taxableValue } : {}),
      ...(patch.taxAmount !== undefined ? { taxAmount: patch.taxAmount } : {}),
      ...(patch.gstin !== undefined ? { gstin: patch.gstin?.trim() || null } : {}),
      ...(patch.invoiceReference !== undefined
        ? { invoiceReference: patch.invoiceReference?.trim() || null }
        : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapGSTR(row);
}
