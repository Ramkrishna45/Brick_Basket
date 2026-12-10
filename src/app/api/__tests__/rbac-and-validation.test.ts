import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockFindUser,
  mockPaymentCount,
  mockPaymentFindMany,
  mockPaymentFindUnique,
  mockLeadCreate,
  mockLeadActivityCreate,
  mockDocFindFirst,
  mockDocVersionFindFirst,
  mockContractFindFirst,
  mockSiteMediaFindFirst,
} = vi.hoisted(() => ({
  mockFindUser: vi.fn(),
  mockPaymentCount: vi.fn(),
  mockPaymentFindMany: vi.fn(),
  mockPaymentFindUnique: vi.fn(),
  mockLeadCreate: vi.fn(),
  mockLeadActivityCreate: vi.fn(),
  mockDocFindFirst: vi.fn(),
  mockDocVersionFindFirst: vi.fn(),
  mockContractFindFirst: vi.fn(),
  mockSiteMediaFindFirst: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  prisma: {
    user: { findUnique: mockFindUser },
    payment: {
      count: mockPaymentCount,
      findMany: mockPaymentFindMany,
      findUnique: mockPaymentFindUnique,
    },
    lead: { create: mockLeadCreate },
    leadActivity: { create: mockLeadActivityCreate },
    document: { findFirst: mockDocFindFirst },
    documentVersion: { findFirst: mockDocVersionFindFirst },
    contract: { findFirst: mockContractFindFirst },
    siteUpdateMedia: { findFirst: mockSiteMediaFindFirst },
    $transaction: vi.fn(async (ops: unknown) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      return ops;
    }),
  },
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
}));

import { hashPassword, signAuthToken } from "@/lib/server/auth";
import { GET as getPayments } from "@/app/api/payments/route";
import { GET as getPaymentDetail } from "@/app/api/payments/[id]/route";
import { POST as postFixedAsset } from "@/app/api/fixed-assets/route";
import { GET as getCostToComplete } from "@/app/api/cost-to-complete/route";
import { GET as getBankTransactions } from "@/app/api/bank-transactions/route";
import { GET as getCustomers } from "@/app/api/customers/route";
import { GET as getProgressSummary } from "@/app/api/schedule-activities/progress-summary/route";
import { GET as getUploadUrl, POST as postUploadUrl } from "@/app/api/upload/route";
import { POST as postLogin } from "@/app/api/auth/login/route";
import { GET as getOpsMetrics } from "@/app/api/ops-metrics/route";
import { POST as postLead } from "@/app/api/leads/route";

describe("API route security, validation & customer isolation", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-for-vitest-only";
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated requests hit protected routes", async () => {
    const res = await getOpsMetrics(new Request("http://localhost:3000/api/ops-metrics"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("blocks customer users from /api/ops-metrics with 403 FORBIDDEN", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_cust",
      name: "Customer",
      email: "c@example.com",
      roles: ["customer"],
      isActive: true,
      customerProfile: { id: "cust_1" },
    });

    const { token } = signAuthToken("user_cust", "c@example.com");
    const res = await getOpsMetrics(
      new Request("http://localhost:3000/api/ops-metrics", {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("forces customerId & receipt direction on GET /api/payments for customers and returns 404 for another customer's payment", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_cust",
      name: "Customer",
      email: "c@example.com",
      roles: ["customer"],
      isActive: true,
      customerProfile: { id: "cust_1" },
    });
    mockPaymentCount.mockResolvedValue(0);
    mockPaymentFindMany.mockResolvedValue([]);

    const { token } = signAuthToken("user_cust", "c@example.com");
    const listRes = await getPayments(
      new Request(
        "http://localhost:3000/api/payments?customerId=cust_other&direction=payment",
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );
    expect(listRes.status).toBe(200);
    expect(mockPaymentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          customerId: "cust_1",
          direction: "receipt",
        }),
      }),
    );

    mockPaymentFindUnique.mockResolvedValue({
      id: "pay_other",
      direction: "receipt",
      projectId: "proj_1",
      invoiceId: null,
      vendorId: null,
      contractId: "con_other",
      customerId: "cust_other",
      amount: 50000,
      paymentDate: "2026-08-01",
      mode: "upi",
      referenceNumber: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const detailRes = await getPaymentDetail(
      new Request("http://localhost:3000/api/payments/pay_other", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id: "pay_other" }) },
    );
    expect(detailRes.status).toBe(404);
  });

  it("enforces FixedAsset value > ₹5,000 server-side", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_fin",
      name: "Finance Officer",
      email: "fin@brickbasket.in",
      roles: ["finance"],
      isActive: true,
      customerProfile: null,
    });

    const { token } = signAuthToken("user_fin", "fin@brickbasket.in");
    const res = await postFixedAsset(
      new Request("http://localhost:3000/api/fixed-assets", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assetName: "Hand Drill",
          category: "equipment",
          value: 5000,
          purchaseDate: "2026-08-01",
        }),
      }),
    );
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.message).toContain("5000");
  });

  it("validates query params on GET /api/cost-to-complete and allows public POST /api/leads", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_fin",
      name: "Finance Officer",
      email: "fin@brickbasket.in",
      roles: ["finance"],
      isActive: true,
      customerProfile: null,
    });
    const { token } = signAuthToken("user_fin", "fin@brickbasket.in");

    const missingProjectRes = await getCostToComplete(
      new Request("http://localhost:3000/api/cost-to-complete", {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(missingProjectRes.status).toBe(422);

    const now = new Date();
    mockLeadCreate.mockResolvedValue({
      id: "lead_new",
      name: "Rohan Verma",
      email: "rohan@example.com",
      phone: "+91 98111 22334",
      city: "Jaipur",
      source: "website",
      subject: "New Villa Build",
      message: "Looking to build a 3000 sqft home.",
      status: "new",
      assignedTo: null,
      assignedToName: null,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    mockLeadActivityCreate.mockResolvedValue({ id: "act_1" });

    const leadRes = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rohan Verma",
          email: "rohan@example.com",
          phone: "+91 98111 22334",
          city: "Jaipur",
          source: "website",
          subject: "New Villa Build",
          message: "Looking to build a 3000 sqft home.",
          status: "won",
          assignedTo: "u_admin",
        }),
      }),
    );
    expect(leadRes.status).toBe(201);
  });

  it("blocks customers from internal finance, customer directory, and schedule summary via DevTools/Inspect", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_cust",
      name: "Customer",
      email: "c@example.com",
      roles: ["customer"],
      isActive: true,
      customerProfile: { id: "cust_1" },
    });

    const { token } = signAuthToken("user_cust", "c@example.com");
    const authHeader = { Authorization: `Bearer ${token}` };

    const [custRes, bankRes, ctcRes, progRes] = await Promise.all([
      getCustomers(new Request("http://localhost:3000/api/customers", { headers: authHeader })),
      getBankTransactions(new Request("http://localhost:3000/api/bank-transactions", { headers: authHeader })),
      getCostToComplete(new Request("http://localhost:3000/api/cost-to-complete?projectId=p1", { headers: authHeader })),
      getProgressSummary(new Request("http://localhost:3000/api/schedule-activities/progress-summary?activityIds=a1", { headers: authHeader })),
    ]);

    expect(custRes.status).toBe(403);
    expect(bankRes.status).toBe(403);
    expect(ctcRes.status).toBe(403);
    expect(progRes.status).toBe(403);
  });

  it("blocks upload path traversal, unauthorized customer file downloads, and unsafe HTML/SVG uploads", async () => {
    mockFindUser.mockResolvedValue({
      id: "user_cust",
      name: "Customer",
      email: "c@example.com",
      roles: ["customer"],
      isActive: true,
      customerProfile: { id: "cust_1" },
    });
    const { token: custToken } = signAuthToken("user_cust", "c@example.com");

    const traversalRes = await getUploadUrl(
      new Request("http://localhost:3000/api/upload?path=../../.env", {
        headers: { Authorization: `Bearer ${custToken}` },
      }),
    );
    expect(traversalRes.status).toBe(400);

    mockDocFindFirst.mockResolvedValue(null);
    mockDocVersionFindFirst.mockResolvedValue(null);
    mockContractFindFirst.mockResolvedValue(null);
    mockSiteMediaFindFirst.mockResolvedValue(null);

    const otherVendorFileRes = await getUploadUrl(
      new Request("http://localhost:3000/api/upload?path=vendors/pan-secret.pdf", {
        headers: { Authorization: `Bearer ${custToken}` },
      }),
    );
    expect(otherVendorFileRes.status).toBe(404);

    mockFindUser.mockResolvedValue({
      id: "user_eng",
      name: "Engineer",
      email: "eng@brickbasket.in",
      roles: ["site_engineer"],
      isActive: true,
      customerProfile: null,
    });
    const { token: engToken } = signAuthToken("user_eng", "eng@brickbasket.in");

    const dangerousUploadRes = await postUploadUrl(
      new Request("http://localhost:3000/api/upload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${engToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileName: "payload.html",
          contentType: "text/html",
          fileSizeBytes: 512,
          folder: "general",
        }),
      }),
    );
    expect(dangerousUploadRes.status).toBe(422);
  });

  it("omits raw JWT from web login response body while returning token for mobile client", async () => {
    const hash = await hashPassword("Pass@1234");
    mockFindUser.mockResolvedValue({
      id: "user_admin",
      name: "Admin",
      email: "admin@brickbasket.in",
      passwordHash: hash,
      roles: ["admin"],
      isActive: true,
      customerProfile: null,
    });

    const webRes = await postLogin(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@brickbasket.in", password: "Pass@1234" }),
      }),
    );
    expect(webRes.status).toBe(200);
    const webBody = await webRes.json();
    expect(webBody.token).toBeUndefined();
    expect(webRes.headers.get("set-cookie")).toContain("bb_session=");

    const mobileRes = await postLogin(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Platform": "mobile",
        },
        body: JSON.stringify({ email: "admin@brickbasket.in", password: "Pass@1234" }),
      }),
    );
    expect(mobileRes.status).toBe(200);
    const mobileBody = await mobileRes.json();
    expect(typeof mobileBody.token).toBe("string");
  });
});
