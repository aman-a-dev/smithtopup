/*
  Warnings:

  - You are about to drop the column `fxRateUsdEtb` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `discountApplied` on the `products` table. All the data in the column will be lost.
  - You are about to drop the column `providerOriginalUsd` on the `products` table. All the data in the column will be lost.
  - You are about to drop the `player_validations` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterTable
ALTER TABLE "orders" DROP COLUMN "fxRateUsdEtb";

-- AlterTable
ALTER TABLE "products" DROP COLUMN "discountApplied",
DROP COLUMN "providerOriginalUsd";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatar" TEXT;

-- DropTable
DROP TABLE "player_validations";
