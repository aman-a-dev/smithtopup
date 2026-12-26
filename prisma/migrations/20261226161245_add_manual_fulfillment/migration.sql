/*
  Warnings:

  - A unique constraint covering the columns `[manualOrderId]` on the table `payments` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ManualOrderStatus" AS ENUM ('AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "manualOrderId" TEXT,
ALTER COLUMN "orderId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "manual_products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "priceEtb" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "requiresEmail" BOOLEAN NOT NULL DEFAULT false,
    "requiresUsername" BOOLEAN NOT NULL DEFAULT true,
    "requiresPassword" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manual_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_orders" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "manualProductId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "unitPriceEtb" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "totalAmountEtb" DECIMAL(12,2) NOT NULL,
    "email" TEXT,
    "username" TEXT,
    "password" TEXT,
    "status" "ManualOrderStatus" NOT NULL DEFAULT 'AWAITING_PAYMENT',
    "adminNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manual_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manual_products_isActive_sortOrder_idx" ON "manual_products"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "manual_orders_reference_key" ON "manual_orders"("reference");

-- CreateIndex
CREATE INDEX "manual_orders_userId_createdAt_idx" ON "manual_orders"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "manual_orders_status_createdAt_idx" ON "manual_orders"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payments_manualOrderId_key" ON "payments"("manualOrderId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_manualOrderId_fkey" FOREIGN KEY ("manualOrderId") REFERENCES "manual_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_orders" ADD CONSTRAINT "manual_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_orders" ADD CONSTRAINT "manual_orders_manualProductId_fkey" FOREIGN KEY ("manualProductId") REFERENCES "manual_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
