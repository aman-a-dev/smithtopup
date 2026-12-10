-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('TELEBIRR', 'EBIRR', 'KAAFIBIRR');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "paymentProvider" "PaymentProvider" NOT NULL DEFAULT 'TELEBIRR';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "referredById" TEXT;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
