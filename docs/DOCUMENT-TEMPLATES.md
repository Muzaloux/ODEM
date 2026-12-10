# ODEM corporate PDFs

## Use the templates

Open **Administration → Settings → Company Profile** to review the identity printed on official documents. **Document Templates** controls the default language, primary and secondary colours, footer, bilingual payment instructions, authorized signatory and signature line. Download a specimen to review changes before publishing. Publishing creates an audited revision for future documents. The letterhead form generates an A4 letter in either language for correspondence and supply proposals.

From a sales, delivery or payment record, open **View PDF**, **Download PDF**, or the device share action where shown. Approved customers can view and download their organization's issued documents and statement from their portal. The PDFs use the official repository logo, A4 pages, repeated table headings, and page numbers. Employee draft copies carry a draft watermark.

Open a supplier profile to download a supplier statement. In **Inventory**, open **Download a stock document** and enter the recorded reception, transfer or adjustment reference.

## Document coverage

| Workflow | PDF output |
| --- | --- |
| Issue a commercial invoice, pro forma, quotation or sales order | Archived English and French PDFs. |
| Issue a delivery note | Archived English and French PDFs with quantities and recipient acknowledgment. |
| Confirm an eligible customer payment | Archived English and French receipts with the payment reference and related invoices. |
| Open an existing issued credit note | A branded copy is available when the record exists and the viewer has permission. |
| Request a customer account statement | Generates a PDF from the customer ledger with balances per currency. |
| Download a supplier statement | Generates a statement from approved opening balances, invoices and payments, with balances per currency. |
| Download a stock document | Generates a reference copy from a goods receipt, stock reception, completed transfer or confirmed adjustment. |
| Export from Administration → Settings | Purchase order reference copies, purchasing register, catalogue, wholesale price list, inventory balances, sales invoice register, financial transactions and expense register. |
| Complete the letterhead form | Generates a letter with recipient, subject, body and configured signatory. |

## Identity and preservation

- The deployed Company Profile has one registered-name `ETS ODEM` record with an address, NIU and RCCM populated. The original registration documents were unavailable for comparison. Have an authorized administrator verify the stored identifiers, registered address and contact details against company records before external use. This work did not change those values or add bank details, stamp images or signature images.
- Issuing captures the configured identity and template in the commercial record. The private `DocumentArtifact` table stores each language's PDF bytes, generation timestamp, template revision and SHA-256 checksum. A user opening an authorized PDF can retry generation from the stored snapshot if the initial archive attempt was interrupted. This operation does not reissue the document or post another financial entry.
- Commercial documents issued before the PDF archive was introduced can be rendered from their available stored snapshots. Only PDFs saved in the archive have a byte-for-byte preservation guarantee.
- Operational reports and purchase order reference copies are generated on request. The catalogue uses published product and packaging data and adds available JPEG or PNG product images within the PDF size limit. Purchase orders can follow the existing ordering workflow, with the PDF reference copy generated separately. Dedicated credit note issuance, stamp and signature uploads, and document email delivery remain outside this release.

## Verification

The specimen script creates 18 marked sample PDFs across English and French, including long invoices for pagination review. Ten additional files in the downloadable package were exported from the isolated fixture and then marked `SPECIMEN`.

```sh
npx tsx scripts/odem-document-specimens.ts /path/to/specimens
npm run test
npm run lint
npm run typecheck
npm run build
```

The production build passed TypeScript validation and the unit suite passed 29 tests. The browser tests against the compiled application validated draft preview, bilingual invoice issuance, stable historical bytes after template publication, duplicate issuance protection, mobile PDF downloads, customer isolation, supplier statements, stock exports and catalogue photos. Lint reported two existing auth navigation warnings. The migration creates the archive within a transaction and enables row-level security without a public policy. Running the preview uses the shared hosted database, so end-to-end tests that issue documents belong in isolated environments.
