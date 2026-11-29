"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/get-user";

// ─────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────

/** Throws if the current session is not an ADMIN role. */
async function requireAdminSession() {
  await requireAdmin();
}

// ─────────────────────────────────────────────
// Users (system-wide)
// ─────────────────────────────────────────────

/** All users with optional text search on name / username / telegramId. */
export async function getAllUsers(search?: string, limit: number = 50) {

}

// ─────────────────────────────────────────────
// Catalog — Categories (Level 2)
// ─────────────────────────────────────────────

/** All categories with their big-category parent and product counts. */
export async function getAllCategories(bigCategoryId?: string) {

}

// ─────────────────────────────────────────────
// Catalog — Products (Level 3)
// ─────────────────────────────────────────────

/** All products with category + big-category breadcrumbs. */
export async function getAllProducts(categoryId?: string) {

}

// ─────────────────────────────────────────────
// Orders (system-wide)
// ─────────────────────────────────────────────

/** Recent orders across all users with customer info and payment status. */
export async function getAllOrders(
  status?: string,
  limit: number = 50,
  offset: number = 0
) {

}

// ─────────────────────────────────────────────
// Payments (system-wide)
// ─────────────────────────────────────────────

/** All pending or failed payments requiring manual review. */
export async function getAllPayments(status?: string) {

}

/** This function is used to update bigCategory  toggle isActive rows and and icon (icon is only emoji) */
export async function updateBigCategory() {
  await requireAdminSession();
  return null
}
/** This function is used to update Category  toggle isActive rows and sortOrder and icon (icon is only emoji) */
export async function updateCategory() {
  await requireAdminSession();
  return null
}
/** This function is used to update product's sellPriceEtb abd toggle isActive rows and sortOrder */

export async function updateProduct() {
  await requireAdminSession();
  return null
}
