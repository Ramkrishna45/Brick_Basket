import { prisma } from "@/lib/server/db";
import type { AuthenticatedContext } from "@/lib/server/auth";
import type { ContractCategory } from "@/types/domain/contract";
import type { CostToCompleteRow, CostToCompleteSummary } from "@/types/domain/cost-to-complete";
import type { AppNotification } from "@/types/domain/notification";
import type { OpsMetric } from "@/types/domain/ops-metric";
import type { PermissionKey } from "@/lib/permissions/permissions";
import { getTaxRecordStatus, getTotalOverdue } from "@/components/finance/tax-record-math";
import {
  getDelayDays,
  getExecutedQuantity,
  getPercentComplete,
  getProgressState,
} from "@/components/schedule/schedule-progress-math";
import { LEAD_SOURCE_CONFIG } from "@/components/leads/lead-source-config";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/constants/routes";
import { formatDate, formatINR } from "@/lib/utils/format";

const ORDERED_PO_STATUSES = [
  "pending_approval_l1",
  "pending_approval_l2",
  "approved",
  "released",
  "issued",
];

const ESTIMATE_REQUISITION_STATUSES = ["draft", "submitted", "approved"];

function truncate(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

export async function computeCostToComplete(projectId: string): Promise<CostToCompleteSummary> {
  const [costEntries, aceItems, requisitions, pos, invoices, payments] = await prisma.$transaction([
    prisma.costEntry.findMany({ where: { projectId } }),
    prisma.aCEItem.findMany({ where: { projectId } }),
    prisma.purchaseRequisition.findMany({
      where: { projectId, status: { in: ESTIMATE_REQUISITION_STATUSES } },
      include: { lines: true },
    }),
    prisma.purchaseOrder.findMany({
      where: { projectId, status: { in: ORDERED_PO_STATUSES } },
      include: {
        lineItems: {
          include: { rfqLine: true },
        },
      },
    }),
    prisma.invoice.findMany({ where: { projectId } }),
    prisma.payment.findMany({ where: { projectId, direction: "payment" } }),
  ]);

  const aceMap = new Map(aceItems.map((a) => [a.id, a]));
  const missingAceIds = new Set<string>();
  for (const r of requisitions) {
    for (const l of r.lines) {
      if (l.aceItemId && !aceMap.has(l.aceItemId)) missingAceIds.add(l.aceItemId);
    }
  }
  for (const po of pos) {
    for (const li of po.lineItems) {
      if (li.rfqLine?.aceItemId && !aceMap.has(li.rfqLine.aceItemId)) {
        missingAceIds.add(li.rfqLine.aceItemId);
      }
    }
  }
  if (missingAceIds.size > 0) {
    const extraAce = await prisma.aCEItem.findMany({
      where: { id: { in: [...missingAceIds] } },
    });
    for (const a of extraAce) aceMap.set(a.id, a);
  }

  const costByCategory = new Map(costEntries.map((c) => [c.category as ContractCategory, c]));
  const categories = new Set<ContractCategory>([
    ...costEntries.map((c) => c.category as ContractCategory),
    ...aceItems.map((a) => a.category as ContractCategory),
  ]);

  const originalEstimateByCategory = new Map<ContractCategory, number>();
  for (const req of requisitions) {
    for (const line of req.lines) {
      if (line.source !== "predefined" || !line.aceItemId) continue;
      const ace = aceMap.get(line.aceItemId);
      if (!ace) continue;
      const cat = ace.category as ContractCategory;
      categories.add(cat);
      originalEstimateByCategory.set(
        cat,
        (originalEstimateByCategory.get(cat) ?? 0) + ace.rate * line.quantity
      );
    }
  }

  const orderedByCategory = new Map<ContractCategory, number>();
  let unallocatedOrderedTotal = 0;
  const poCategoryBreakdown = new Map<string, Map<ContractCategory, number>>();
  const poTraceableTotal = new Map<string, number>();

  for (const po of pos) {
    const perPoCategory = new Map<ContractCategory, number>();
    let perPoTraceable = 0;
    for (const item of po.lineItems) {
      const amount = item.quantity * item.rate;
      const aceId = item.rfqLine?.aceItemId ?? null;
      const ace = aceId ? aceMap.get(aceId) : null;
      if (!ace) {
        unallocatedOrderedTotal += amount;
        continue;
      }
      const cat = ace.category as ContractCategory;
      categories.add(cat);
      orderedByCategory.set(cat, (orderedByCategory.get(cat) ?? 0) + amount);
      perPoCategory.set(cat, (perPoCategory.get(cat) ?? 0) + amount);
      perPoTraceable += amount;
    }
    poCategoryBreakdown.set(po.id, perPoCategory);
    poTraceableTotal.set(po.id, perPoTraceable);
  }

  const completedToDateByCategory = new Map<ContractCategory, number>();
  let unallocatedCompletedTotal = 0;
  const invoiceMap = new Map(invoices.map((i) => [i.id, i]));

  for (const inv of invoices) {
    const breakdown = poCategoryBreakdown.get(inv.purchaseOrderId);
    const traceable = poTraceableTotal.get(inv.purchaseOrderId) ?? 0;
    if (!breakdown || traceable <= 0) {
      unallocatedCompletedTotal += inv.invoiceAmount;
      continue;
    }
    for (const [cat, catAmt] of breakdown) {
      categories.add(cat);
      const share = inv.invoiceAmount * (catAmt / traceable);
      completedToDateByCategory.set(cat, (completedToDateByCategory.get(cat) ?? 0) + share);
    }
  }

  const paidToDateByCategory = new Map<ContractCategory, number>();
  let unallocatedPaidTotal = 0;
  for (const payment of payments) {
    if (!payment.invoiceId) continue;
    const inv = invoiceMap.get(payment.invoiceId);
    if (!inv) continue;
    const breakdown = poCategoryBreakdown.get(inv.purchaseOrderId);
    const traceable = poTraceableTotal.get(inv.purchaseOrderId) ?? 0;
    if (!breakdown || traceable <= 0) {
      unallocatedPaidTotal += payment.amount;
      continue;
    }
    for (const [cat, catAmt] of breakdown) {
      categories.add(cat);
      const share = payment.amount * (catAmt / traceable);
      paidToDateByCategory.set(cat, (paidToDateByCategory.get(cat) ?? 0) + share);
    }
  }

  const rows: CostToCompleteRow[] = [...categories].map((category) => {
    const aceEst = originalEstimateByCategory.get(category);
    const originalEstimate = aceEst ?? costByCategory.get(category)?.budgetAmount ?? 0;
    const originalEstimateSource: CostToCompleteRow["originalEstimateSource"] =
      aceEst !== undefined ? "accepted_cost_estimate" : "cost_entry_budget";

    const invCompleted = completedToDateByCategory.get(category);
    const completedToDate = invCompleted ?? costByCategory.get(category)?.actualAmount ?? 0;
    const completedToDateSource: CostToCompleteRow["completedToDateSource"] =
      invCompleted !== undefined ? "invoices" : "cost_entry_actual";

    const completedToDatePaid = paidToDateByCategory.get(category) ?? 0;
    const orderedTotal = orderedByCategory.get(category) ?? 0;
    const orderedNotCompleted = Math.max(0, orderedTotal - completedToDate);
    const balanceToBeOrdered = Math.max(0, originalEstimate - Math.max(completedToDate, orderedTotal));
    const balanceToComplete = orderedNotCompleted + balanceToBeOrdered;
    const totalEstimatedValue = completedToDate + balanceToComplete;
    const variance = originalEstimate - totalEstimatedValue;

    return {
      projectId,
      category,
      originalEstimate,
      originalEstimateSource,
      completedToDate,
      completedToDateSource,
      completedToDatePaid,
      orderedTotal,
      orderedNotCompleted,
      balanceToBeOrdered,
      balanceToComplete,
      totalEstimatedValue,
      variance,
    };
  });

  rows.sort((a, b) => a.category.localeCompare(b.category));

  const totals = rows.reduce(
    (acc, r) => ({
      totalOriginalEstimate: acc.totalOriginalEstimate + r.originalEstimate,
      totalCompletedToDate: acc.totalCompletedToDate + r.completedToDate,
      totalPaidToDate: acc.totalPaidToDate + r.completedToDatePaid,
      totalBalanceToComplete: acc.totalBalanceToComplete + r.balanceToComplete,
      totalEstimatedValue: acc.totalEstimatedValue + r.totalEstimatedValue,
    }),
    {
      totalOriginalEstimate: 0,
      totalCompletedToDate: 0,
      totalPaidToDate: 0,
      totalBalanceToComplete: 0,
      totalEstimatedValue: 0,
    }
  );

  return {
    projectId,
    rows,
    ...totals,
    totalVariance: totals.totalOriginalEstimate - totals.totalEstimatedValue,
    unallocatedOrderedTotal,
    unallocatedCompletedTotal,
    unallocatedPaidTotal,
  };
}

export async function getNotificationsForContext(ctx: AuthenticatedContext): Promise<AppNotification[]> {
  const { user } = ctx;
  const isCustomer = user.roles.includes("customer") && user.roles.length === 1;
  const has = (p: PermissionKey) => user.permissions.includes(p);
  const notifications: AppNotification[] = [];

  if (isCustomer) {
    const customerId = ctx.customerId ?? user.id;

    if (has("contracts:accept")) {
      const contracts = await prisma.contract.findMany({
        where: { customerId, status: "sent_for_acceptance" },
      });
      for (const c of contracts) {
        notifications.push({
          id: `contract:${c.id}`,
          category: "contract",
          severity: "warning",
          message: `Contract ${c.contractNumber} — "${c.title}" is awaiting your review`,
          createdAt: (c.sentAt ?? c.updatedAt).toISOString(),
          href: `${PORTAL_ROUTES.contracts}/${c.id}`,
        });
      }
    }

    if (has("mrc:accept")) {
      const mrcs = await prisma.mRC.findMany({
        where: { customerId, status: "issued" },
      });
      for (const m of mrcs) {
        notifications.push({
          id: `mrc:${m.id}`,
          category: "mrc",
          severity: "warning",
          message: `Material Receipt Certificate ${m.mrcNumber} is awaiting your review`,
          createdAt: (m.issuedAt ?? m.updatedAt).toISOString(),
          href: `${PORTAL_ROUTES.mrc}/${m.id}`,
        });
      }
    }

    const myProjects = await prisma.project.findMany({
      where: { customerId },
      include: {
        siteUpdates: {
          where: { visibleToCustomer: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        progressLogs: {
          orderBy: { changedAt: "desc" },
          take: 1,
        },
      },
    });

    if (has("site_updates:read")) {
      for (const proj of myProjects) {
        const latest = proj.siteUpdates[0];
        if (!latest) continue;
        notifications.push({
          id: `site_update:${latest.id}`,
          category: "site_update",
          severity: "info",
          message: `New site update for "${proj.name}" — ${truncate(latest.remarks, 80)}`,
          createdAt: latest.createdAt.toISOString(),
          href: PORTAL_ROUTES.siteUpdates,
        });
      }
    }

    if (has("finance:read")) {
      const latestPayment = await prisma.payment.findFirst({
        where: { direction: "receipt", customerId },
        orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
      });
      if (latestPayment) {
        notifications.push({
          id: `payment:${latestPayment.id}`,
          category: "payment",
          severity: "info",
          message: `A payment of ${formatINR(latestPayment.amount)} was recorded against your account on ${formatDate(latestPayment.paymentDate)}`,
          createdAt: latestPayment.createdAt.toISOString(),
          href: PORTAL_ROUTES.payments,
        });
      }
    }

    for (const proj of myProjects) {
      const latest = proj.progressLogs[0];
      if (!latest) continue;
      notifications.push({
        id: `project_progress:${latest.id}`,
        category: "project_progress",
        severity: "info",
        message: `"${proj.name}" progress updated to ${latest.newPercentage}% on ${formatDate(latest.changedAt.toISOString())}`,
        createdAt: latest.changedAt.toISOString(),
        href: PORTAL_ROUTES.projects,
      });
    }

    notifications.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return notifications;
  }

  // Staff rules
  if (has("leads:read")) {
    const leads = await prisma.lead.findMany({ where: { status: "new" } });
    for (const lead of leads) {
      const src =
        LEAD_SOURCE_CONFIG[lead.source as keyof typeof LEAD_SOURCE_CONFIG]?.label ?? lead.source;
      notifications.push({
        id: `lead:${lead.id}`,
        category: "lead",
        severity: "info",
        message: `New lead: ${lead.name} (${src})`,
        createdAt: lead.createdAt.toISOString(),
        href: ADMIN_ROUTES.leads,
      });
    }
  }

  if (has("requisitions:approve")) {
    const reqs = await prisma.purchaseRequisition.findMany({ where: { status: "submitted" } });
    for (const r of reqs) {
      notifications.push({
        id: `requisition:${r.id}`,
        category: "requisition",
        severity: "warning",
        message: `Requisition ${r.requisitionNumber} is awaiting your approval`,
        createdAt: (r.submittedAt ?? r.createdAt).toISOString(),
        href: `${ADMIN_ROUTES.requisitions}/${r.id}`,
      });
    }
  }

  if (has("po:approve:level1")) {
    const pos = await prisma.purchaseOrder.findMany({ where: { status: "pending_approval_l1" } });
    for (const po of pos) {
      notifications.push({
        id: `po:${po.id}:l1`,
        category: "purchase_order",
        severity: "warning",
        message: `PO ${po.poNumber} is awaiting Level 1 approval`,
        createdAt: po.updatedAt.toISOString(),
        href: `${ADMIN_ROUTES.purchaseOrders}/${po.id}`,
      });
    }
  }

  if (has("po:approve:level2")) {
    const pos = await prisma.purchaseOrder.findMany({ where: { status: "pending_approval_l2" } });
    for (const po of pos) {
      notifications.push({
        id: `po:${po.id}:l2`,
        category: "purchase_order",
        severity: "warning",
        message: `PO ${po.poNumber} is awaiting Level 2 approval`,
        createdAt: po.updatedAt.toISOString(),
        href: `${ADMIN_ROUTES.purchaseOrders}/${po.id}`,
      });
    }
  }

  if (has("po:issue")) {
    const [approved, released] = await Promise.all([
      prisma.purchaseOrder.findMany({ where: { status: "approved" } }),
      prisma.purchaseOrder.findMany({ where: { status: "released" } }),
    ]);
    for (const po of approved) {
      notifications.push({
        id: `po:${po.id}:release`,
        category: "purchase_order",
        severity: "info",
        message: `PO ${po.poNumber} is approved — ready to release`,
        createdAt: po.updatedAt.toISOString(),
        href: `${ADMIN_ROUTES.purchaseOrders}/${po.id}`,
      });
    }
    for (const po of released) {
      notifications.push({
        id: `po:${po.id}:issue`,
        category: "purchase_order",
        severity: "info",
        message: `PO ${po.poNumber} is released — ready to issue`,
        createdAt: po.updatedAt.toISOString(),
        href: `${ADMIN_ROUTES.purchaseOrders}/${po.id}`,
      });
    }
  }

  if (has("grn:create")) {
    const issued = await prisma.purchaseOrder.findMany({
      where: { status: "issued", grns: { none: {} } },
    });
    for (const po of issued) {
      notifications.push({
        id: `grn-missing:${po.id}`,
        category: "grn",
        severity: "urgent",
        message: `PO ${po.poNumber} was issued with no goods receipt recorded yet`,
        createdAt: po.updatedAt.toISOString(),
        href: `${ADMIN_ROUTES.purchaseOrders}/${po.id}`,
      });
    }
  }

  if (has("finance:read")) {
    const taxes = await prisma.taxRecord.findMany();
    for (const t of taxes) {
      const mapped = {
        id: t.id,
        type: t.type as "tax" | "statutory_license_fee",
        name: t.name,
        authority: t.authority,
        projectId: t.projectId ?? undefined,
        amount: t.amount,
        dueDate: t.dueDate,
        paidDate: t.paidDate,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      };
      if (getTaxRecordStatus(mapped) !== "overdue") continue;
      notifications.push({
        id: `tax:${t.id}`,
        category: "tax",
        severity: "urgent",
        message: `${t.name} (${t.authority}) is overdue`,
        createdAt: t.dueDate,
        href: ADMIN_ROUTES.taxes,
      });
    }
  }

  if (has("schedule:read")) {
    const activities = await prisma.scheduleActivity.findMany({
      include: { progressEntries: true },
    });
    for (const a of activities) {
      const act = {
        id: a.id,
        projectId: a.projectId,
        activity: a.activity,
        uom: a.uom,
        quantity: a.quantity,
        plannedStart: a.plannedStart,
        plannedEnd: a.plannedEnd,
        sequence: a.sequence,
        monthlyPlan: [],
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      };
      const prog = a.progressEntries.map((p) => ({
        id: p.id,
        activityId: p.activityId,
        recordedAt: p.recordedAt,
        executedQuantity: p.executedQuantity,
        recordedBy: p.recordedBy,
        recordedByName: p.recordedByName,
        createdAt: p.createdAt.toISOString(),
      }));
      const executed = getExecutedQuantity(prog);
      const pct = getPercentComplete(act, executed);
      if (getProgressState(act, pct) !== "overdue") continue;
      const delayDays = getDelayDays(act, pct);
      notifications.push({
        id: `schedule:${a.id}`,
        category: "schedule",
        severity: "warning",
        message: `"${a.activity}" is behind schedule by ${delayDays} day${delayDays === 1 ? "" : "s"}`,
        createdAt: a.plannedEnd,
        href: ADMIN_ROUTES.schedule,
      });
    }
  }

  notifications.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return notifications;
}

export async function getOpsMetricsForContext(ctx: AuthenticatedContext): Promise<OpsMetric[]> {
  const has = (p: PermissionKey) => ctx.user.permissions.includes(p);
  const metrics: OpsMetric[] = [];

  if (has("leads:read")) {
    const total = await prisma.lead.count({ where: { status: "new" } });
    metrics.push({
      id: "new-leads",
      label: "New Leads",
      value: String(total),
      href: ADMIN_ROUTES.leads,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("contracts:read")) {
    const total = await prisma.contract.count({ where: { status: "sent_for_acceptance" } });
    metrics.push({
      id: "contracts-pending-acceptance",
      label: "Contracts Pending Acceptance",
      value: String(total),
      href: ADMIN_ROUTES.contracts,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("requisitions:approve")) {
    const total = await prisma.purchaseRequisition.count({ where: { status: "submitted" } });
    metrics.push({
      id: "requisitions-awaiting-approval",
      label: "Requisitions Awaiting Approval",
      value: String(total),
      href: ADMIN_ROUTES.requisitions,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("po:approve:level1")) {
    const total = await prisma.purchaseOrder.count({ where: { status: "pending_approval_l1" } });
    metrics.push({
      id: "po-awaiting-l1",
      label: "POs Awaiting Level 1 Approval",
      value: String(total),
      href: ADMIN_ROUTES.purchaseOrders,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("po:approve:level2")) {
    const total = await prisma.purchaseOrder.count({ where: { status: "pending_approval_l2" } });
    metrics.push({
      id: "po-awaiting-l2",
      label: "POs Awaiting Level 2 Approval",
      value: String(total),
      href: ADMIN_ROUTES.purchaseOrders,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("po:issue")) {
    const total = await prisma.purchaseOrder.count({
      where: { status: { in: ["approved", "released"] } },
    });
    metrics.push({
      id: "po-ready-to-release-or-issue",
      label: "POs Ready to Release/Issue",
      value: String(total),
      href: ADMIN_ROUTES.purchaseOrders,
      tone: total > 0 ? "attention" : "neutral",
    });
  }

  if (has("grn:create")) {
    const missing = await prisma.purchaseOrder.count({
      where: { status: "issued", grns: { none: {} } },
    });
    metrics.push({
      id: "issued-pos-without-grn",
      label: "Issued POs Without a Goods Receipt",
      value: String(missing),
      href: ADMIN_ROUTES.grn,
      tone: missing > 0 ? "attention" : "neutral",
    });
  }

  if (has("finance:read")) {
    const [taxRows, projects] = await prisma.$transaction([
      prisma.taxRecord.findMany(),
      prisma.project.findMany({ select: { id: true } }),
    ]);

    const mappedTaxes = taxRows.map((t) => ({
      id: t.id,
      type: t.type as "tax" | "statutory_license_fee",
      name: t.name,
      authority: t.authority,
      projectId: t.projectId ?? undefined,
      amount: t.amount,
      dueDate: t.dueDate,
      paidDate: t.paidDate,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }));
    const overdueCount = mappedTaxes.filter((r) => getTaxRecordStatus(r) === "overdue").length;
    metrics.push({
      id: "overdue-tax-count",
      label: "Overdue Tax & Statutory",
      value: `${overdueCount} (${formatINR(getTotalOverdue(mappedTaxes))})`,
      href: ADMIN_ROUTES.taxes,
      tone: overdueCount > 0 ? "attention" : "neutral",
    });

    let overBudgetProjects = 0;
    for (const p of projects) {
      const summary = await computeCostToComplete(p.id);
      if (summary.totalVariance < 0) overBudgetProjects += 1;
    }
    metrics.push({
      id: "projects-over-original-estimate",
      label: "Projects Over Original Estimate",
      value: String(overBudgetProjects),
      href: ADMIN_ROUTES.costToComplete,
      tone: overBudgetProjects > 0 ? "attention" : "neutral",
    });
  }

  if (has("schedule:read")) {
    const activities = await prisma.scheduleActivity.findMany({
      include: { progressEntries: true },
    });
    let behindCount = 0;
    for (const a of activities) {
      const act = {
        id: a.id,
        projectId: a.projectId,
        activity: a.activity,
        uom: a.uom,
        quantity: a.quantity,
        plannedStart: a.plannedStart,
        plannedEnd: a.plannedEnd,
        sequence: a.sequence,
        monthlyPlan: [],
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      };
      const prog = a.progressEntries.map((p) => ({
        id: p.id,
        activityId: p.activityId,
        recordedAt: p.recordedAt,
        executedQuantity: p.executedQuantity,
        recordedBy: p.recordedBy,
        recordedByName: p.recordedByName,
        createdAt: p.createdAt.toISOString(),
      }));
      const executed = getExecutedQuantity(prog);
      const pct = getPercentComplete(act, executed);
      if (getProgressState(act, pct) === "overdue") behindCount += 1;
    }
    metrics.push({
      id: "schedule-activities-behind",
      label: "Schedule Activities Behind",
      value: String(behindCount),
      href: ADMIN_ROUTES.schedule,
      tone: behindCount > 0 ? "attention" : "neutral",
    });
  }

  return metrics;
}
