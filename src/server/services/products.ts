// Products & Solutions → Products: the master list of products (SKU / License, name, description,
// status). Service Numbers, targets and users' Product Assigned point at it.
import { asc, eq, sql } from "drizzle-orm";
import { db, productTargets, products, serviceNumbers, userProducts, users } from "@/db";
import { ApiError, definedFields, notFound, serialize } from "@/server/http";
import type { ProductItem } from "@/shared/types";
import { productCreateSchema } from "@/shared/schemas";
import type { z } from "zod";
import { moveToRecycleBin } from "./recycleBin";

type CreateInput = z.output<typeof productCreateSchema>;

const count = sql<number>`count(*)::int`;

/** The database's unique-SKU violation as a friendly 409. */
function duplicateSku(err: unknown, sku: string): unknown {
  const e = err as { code?: string; cause?: { code?: string } };
  return (e?.code ?? e?.cause?.code) === "23505" ? new ApiError(409, `SKU / License ${sku} already exists`) : err;
}

export async function listProducts(): Promise<ProductItem[]> {
  const [rows, serviceCounts, assigned, targetCounts] = await Promise.all([
    db.select().from(products).orderBy(asc(products.name)),
    db.select({ productId: serviceNumbers.productId, count }).from(serviceNumbers).groupBy(serviceNumbers.productId),
    db
      .select({ productId: userProducts.productId, id: users.id, name: users.name })
      .from(userProducts)
      .innerJoin(users, eq(userProducts.userId, users.id))
      .orderBy(asc(users.name)),
    db.select({ productId: productTargets.productId, count }).from(productTargets).groupBy(productTargets.productId),
  ]);
  const services = new Map(serviceCounts.map((r) => [r.productId, r.count]));
  const targets = new Map(targetCounts.map((r) => [r.productId, r.count]));
  return rows.map((p) =>
    serialize({
      ...p,
      serviceCount: services.get(p.id) ?? 0,
      targetCount: targets.get(p.id) ?? 0,
      assignedUsers: assigned.filter((a) => a.productId === p.id).map(({ id, name }) => ({ id, name })),
    })
  );
}

export async function createProduct(d: CreateInput) {
  const sku = d.sku.trim().toUpperCase();
  const [created] = await db
    .insert(products)
    .values({ sku, name: d.name, description: d.description, status: d.status })
    .returning()
    .catch((err) => {
      throw duplicateSku(err, sku);
    });
  return serialize(created);
}

export async function updateProduct(id: number, d: Partial<CreateInput>) {
  const sku = d.sku?.trim().toUpperCase();
  const [updated] = await db
    .update(products)
    .set({ updatedAt: new Date(), ...definedFields(d, ["name", "description", "status"] as const), ...(sku && { sku }) })
    .where(eq(products.id, id))
    .returning()
    .catch((err) => {
      throw duplicateSku(err, sku ?? "");
    });
  if (!updated) throw notFound();
  return serialize(updated);
}

/** Moves the product (with its targets and assignments) to the Recycle Bin. */
export async function deleteProduct(id: number, actorId: number | null = null): Promise<void> {
  await moveToRecycleBin("product", id, actorId);
}
