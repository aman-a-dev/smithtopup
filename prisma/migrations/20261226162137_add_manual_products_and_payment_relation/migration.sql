-- AlterTable
ALTER TABLE "manual_products" ADD COLUMN     "isCategory" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "manual_products_parentId_isActive_sortOrder_idx" ON "manual_products"("parentId", "isActive", "sortOrder");

-- AddForeignKey
ALTER TABLE "manual_products" ADD CONSTRAINT "manual_products_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "manual_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
