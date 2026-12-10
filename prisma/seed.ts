import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mockBoqRateItems } from "../src/data/mock/boq-rate-items";
import { mockCustomers } from "../src/data/mock/customers";
import { mockProjects } from "../src/data/mock/projects";

const prisma = new PrismaClient();

async function main() {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD ?? "demo123";
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  // 1. Seed Users (8 ERP roles matching frontend demo accounts)
  const seedUsers: { id: string; name: string; email: string; roles: string[] }[] = [
    { id: "u_admin", name: "Aditi Sharma", email: "admin@brickbasket.co.in", roles: ["admin"] },
    { id: "u_customer", name: "Rohan Verma", email: "customer@brickbasket.co.in", roles: ["customer"] },
    { id: "u_pm", name: "Karan Mehta", email: "pm@brickbasket.co.in", roles: ["project_manager"] },
    { id: "u_engineer", name: "Sana Iqbal", email: "engineer@brickbasket.co.in", roles: ["site_engineer"] },
    { id: "u_purchaser", name: "Vikram Nair", email: "purchaser@brickbasket.co.in", roles: ["purchaser"] },
    { id: "u_store", name: "Meera Joshi", email: "store@brickbasket.co.in", roles: ["store_personnel"] },
    { id: "u_finance", name: "Ananya Gupta", email: "finance@brickbasket.co.in", roles: ["finance"] },
    { id: "u_approver", name: "Rajesh Kumar", email: "approver@brickbasket.co.in", roles: ["approver"] },
  ];

  for (const u of seedUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, roles: u.roles, isActive: true },
      create: {
        id: u.id,
        name: u.name,
        email: u.email,
        passwordHash,
        roles: u.roles,
        isActive: true,
      },
    });
  }

  // 2. Seed Customers (linking u_customer profile to user u_customer)
  for (const c of mockCustomers) {
    await prisma.customer.upsert({
      where: { id: c.id },
      update: {
        name: c.name,
        email: c.email,
        phone: c.phone,
        alternatePhone: c.alternatePhone ?? null,
        address: c.address ?? null,
        notes: c.notes ?? null,
      },
      create: {
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        alternatePhone: c.alternatePhone ?? null,
        address: c.address ?? null,
        notes: c.notes ?? null,
        userId: c.id === "u_customer" ? "u_customer" : null,
      },
    });
  }

  // 3. Seed Projects
  for (const p of mockProjects) {
    await prisma.project.upsert({
      where: { id: p.id },
      update: {
        name: p.name,
        location: p.location,
        customerId: p.customerId ?? null,
        progressPercentage: p.progressPercentage ?? 0,
      },
      create: {
        id: p.id,
        name: p.name,
        location: p.location,
        customerId: p.customerId ?? null,
        progressPercentage: p.progressPercentage ?? 0,
      },
    });
  }

  // 4. Seed the 11 BOQ Rate Items
  for (const b of mockBoqRateItems) {
    await prisma.boqRateItem.upsert({
      where: { key: b.key },
      update: {
        label: b.label,
        unit: b.unit,
        group: b.group,
        minQty: b.minQty ?? null,
        discrete: b.discrete,
      },
      create: {
        id: b.id,
        key: b.key,
        label: b.label,
        unit: b.unit,
        qtyPerSqft: b.qtyPerSqft,
        group: b.group,
        minQty: b.minQty ?? null,
        discrete: b.discrete,
        rateEssential: b.ratePerUnit.essential,
        rateSmart: b.ratePerUnit.smart,
        ratePremium: b.ratePerUnit.premium,
        rateSignature: b.ratePerUnit.signature,
        rationale: b.rationale,
        updatedBy: "System Seed",
      },
    });
  }

  console.log("BrickBasket ERP database seeded successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
