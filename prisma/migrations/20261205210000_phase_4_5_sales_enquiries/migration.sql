-- CreateEnum
CREATE TYPE "CommercialDocumentType" AS ENUM ('QUOTATION', 'PROFORMA', 'SALES_ORDER', 'INVOICE', 'DELIVERY_NOTE', 'PAYMENT_RECEIPT', 'CREDIT_NOTE', 'CUSTOMER_STATEMENT');

-- CreateEnum
CREATE TYPE "CommercialDocumentStatus" AS ENUM ('DRAFT', 'ISSUED', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED', 'CONFIRMED', 'DISPATCHED', 'DELIVERED', 'CANCELLED', 'REVERSED');

-- CreateEnum
CREATE TYPE "BusinessEnquiryStatus" AS ENUM ('NEW', 'ASSIGNED', 'IN_REVIEW', 'QUOTED', 'CONVERTED', 'CLOSED', 'SPAM');

-- CreateEnum
CREATE TYPE "CustomerPaymentStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'REVERSED');

-- CreateTable
CREATE TABLE "DocumentSequence" (
    "id" TEXT NOT NULL,
    "documentType" "CommercialDocumentType" NOT NULL,
    "issuanceYear" INTEGER NOT NULL,
    "prefix" TEXT NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "padding" INTEGER NOT NULL DEFAULT 6,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxConfiguration" (
    "id" TEXT NOT NULL,
    "classification" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelFr" TEXT NOT NULL,
    "ratePercent" DECIMAL(7,4) NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialDocument" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "type" "CommercialDocumentType" NOT NULL,
    "status" "CommercialDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'XAF',
    "customerId" TEXT,
    "sourceDocumentId" TEXT,
    "snapshot" JSONB NOT NULL,
    "lines" JSONB NOT NULL,
    "subtotal" DECIMAL(18,2) NOT NULL,
    "discountTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taxTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "invoicedAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommercialDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialDocumentEvent" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "fromStatus" "CommercialDocumentStatus",
    "toStatus" "CommercialDocumentStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommercialDocumentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAccountEntry" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "documentId" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "direction" INTEGER NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XAF',
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT,

    CONSTRAINT "CustomerAccountEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPayment" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "financialAccountId" TEXT NOT NULL,
    "status" "CustomerPaymentStatus" NOT NULL DEFAULT 'DRAFT',
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XAF',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "externalReference" TEXT,
    "notes" TEXT,
    "reversalReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "CustomerPaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessEnquiry" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "BusinessEnquiryStatus" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "organization" TEXT,
    "email" TEXT,
    "telephone" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "message" TEXT NOT NULL,
    "requestedItems" JSONB NOT NULL,
    "customerId" TEXT,
    "leadId" TEXT,
    "assignedToId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'WEBSITE',
    "fingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebsiteContent" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleFr" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "bodyFr" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteContent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DocumentSequence_documentType_issuanceYear_key" ON "DocumentSequence"("documentType", "issuanceYear");

-- CreateIndex
CREATE INDEX "TaxConfiguration_classification_active_effectiveFrom_idx" ON "TaxConfiguration"("classification", "active", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "CommercialDocument_reference_key" ON "CommercialDocument"("reference");

-- CreateIndex
CREATE INDEX "CommercialDocument_type_status_createdAt_idx" ON "CommercialDocument"("type", "status", "createdAt");

-- CreateIndex
CREATE INDEX "CommercialDocument_customerId_type_issuedAt_idx" ON "CommercialDocument"("customerId", "type", "issuedAt");

-- CreateIndex
CREATE INDEX "CommercialDocument_sourceDocumentId_idx" ON "CommercialDocument"("sourceDocumentId");

-- CreateIndex
CREATE INDEX "CommercialDocumentEvent_documentId_createdAt_idx" ON "CommercialDocumentEvent"("documentId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerAccountEntry_customerId_occurredAt_idx" ON "CustomerAccountEntry"("customerId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerAccountEntry_sourceType_sourceId_key" ON "CustomerAccountEntry"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerPayment_reference_key" ON "CustomerPayment"("reference");

-- CreateIndex
CREATE INDEX "CustomerPayment_customerId_status_receivedAt_idx" ON "CustomerPayment"("customerId", "status", "receivedAt");

-- CreateIndex
CREATE INDEX "CustomerPaymentAllocation_invoiceId_idx" ON "CustomerPaymentAllocation"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerPaymentAllocation_paymentId_invoiceId_key" ON "CustomerPaymentAllocation"("paymentId", "invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessEnquiry_reference_key" ON "BusinessEnquiry"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessEnquiry_leadId_key" ON "BusinessEnquiry"("leadId");

-- CreateIndex
CREATE INDEX "BusinessEnquiry_status_createdAt_idx" ON "BusinessEnquiry"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BusinessEnquiry_email_createdAt_idx" ON "BusinessEnquiry"("email", "createdAt");

-- CreateIndex
CREATE INDEX "BusinessEnquiry_fingerprint_createdAt_idx" ON "BusinessEnquiry"("fingerprint", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebsiteContent_key_key" ON "WebsiteContent"("key");

-- AddForeignKey
ALTER TABLE "CommercialDocument" ADD CONSTRAINT "CommercialDocument_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommercialDocument" ADD CONSTRAINT "CommercialDocument_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommercialDocumentEvent" ADD CONSTRAINT "CommercialDocumentEvent_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CommercialDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommercialDocumentEvent" ADD CONSTRAINT "CommercialDocumentEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAccountEntry" ADD CONSTRAINT "CustomerAccountEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAccountEntry" ADD CONSTRAINT "CustomerAccountEntry_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CommercialDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_financialAccountId_fkey" FOREIGN KEY ("financialAccountId") REFERENCES "FinancialAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPaymentAllocation" ADD CONSTRAINT "CustomerPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CustomerPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPaymentAllocation" ADD CONSTRAINT "CustomerPaymentAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CommercialDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessEnquiry" ADD CONSTRAINT "BusinessEnquiry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessEnquiry" ADD CONSTRAINT "BusinessEnquiry_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
