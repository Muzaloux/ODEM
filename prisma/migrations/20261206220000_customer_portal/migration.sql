CREATE TYPE "CustomerPortalStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ARCHIVED');

CREATE TABLE "CustomerPortalAccount" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "customerId" TEXT,
  "status" "CustomerPortalStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
  "rejectionReason" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerPortalAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerRegistration" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "registeredName" TEXT NOT NULL,
  "businessType" TEXT NOT NULL,
  "whatsapp" TEXT,
  "country" TEXT NOT NULL DEFAULT 'Cameroon',
  "city" TEXT NOT NULL,
  "streetAddress" TEXT NOT NULL,
  "niu" TEXT,
  "registrationNumber" TEXT,
  "expectedRequirements" TEXT,
  "acceptedPrivacyAt" TIMESTAMP(3) NOT NULL,
  "acceptedTermsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerFavorite" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerFavorite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuotationBasketItem" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "packagingId" TEXT,
  "quantity" DECIMAL(18,4) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "QuotationBasketItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerPortalAccount_userId_key" ON "CustomerPortalAccount"("userId");
CREATE INDEX "CustomerPortalAccount_status_createdAt_idx" ON "CustomerPortalAccount"("status", "createdAt");
CREATE INDEX "CustomerPortalAccount_customerId_status_idx" ON "CustomerPortalAccount"("customerId", "status");
CREATE UNIQUE INDEX "CustomerRegistration_accountId_key" ON "CustomerRegistration"("accountId");
CREATE INDEX "CustomerRegistration_registeredName_idx" ON "CustomerRegistration"("registeredName");
CREATE INDEX "CustomerRegistration_createdAt_idx" ON "CustomerRegistration"("createdAt");
CREATE UNIQUE INDEX "CustomerFavorite_accountId_productId_key" ON "CustomerFavorite"("accountId", "productId");
CREATE INDEX "CustomerFavorite_productId_idx" ON "CustomerFavorite"("productId");
CREATE INDEX "QuotationBasketItem_accountId_updatedAt_idx" ON "QuotationBasketItem"("accountId", "updatedAt");
CREATE INDEX "QuotationBasketItem_variantId_idx" ON "QuotationBasketItem"("variantId");

ALTER TABLE "CustomerPortalAccount" ADD CONSTRAINT "CustomerPortalAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerPortalAccount" ADD CONSTRAINT "CustomerPortalAccount_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerRegistration" ADD CONSTRAINT "CustomerRegistration_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "CustomerPortalAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerFavorite" ADD CONSTRAINT "CustomerFavorite_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "CustomerPortalAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerFavorite" ADD CONSTRAINT "CustomerFavorite_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QuotationBasketItem" ADD CONSTRAINT "QuotationBasketItem_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "CustomerPortalAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QuotationBasketItem" ADD CONSTRAINT "QuotationBasketItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QuotationBasketItem" ADD CONSTRAINT "QuotationBasketItem_packagingId_fkey" FOREIGN KEY ("packagingId") REFERENCES "ProductPackaging"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
