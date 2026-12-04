-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "feeOverride" INTEGER,
ADD COLUMN     "manualDiscount" INTEGER NOT NULL DEFAULT 0;
