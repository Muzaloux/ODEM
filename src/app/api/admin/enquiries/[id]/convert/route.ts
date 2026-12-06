import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
import { nextBusinessReference } from "@/features/crm/crm.service";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor: string; try { actor = await requireApiPermission("leads.convert"); } catch (error) { return apiError(error); }
  const { id } = await params;
  try {
    const lead = await prisma.$transaction(async (tx) => {
      const enquiry = await tx.businessEnquiry.findUnique({ where: { id } });
      if (!enquiry) throw new Error("ENQUIRY_NOT_FOUND");
      if (enquiry.leadId) throw new Error("ENQUIRY_ALREADY_CONVERTED");
      const reference = await nextBusinessReference(tx, "lead", "LEAD");
      const createdLead = await tx.lead.create({ data: { reference, name: enquiry.organization || enquiry.name, entityType: enquiry.organization ? "ORGANIZATION" : "INDIVIDUAL", contactName: enquiry.name, telephone: enquiry.telephone, email: enquiry.email, source: "WEBSITE_ENQUIRY", status: "NEW", notes: `${enquiry.message}\n\nRequested items: ${JSON.stringify(enquiry.requestedItems)}`, assignedToId: enquiry.assignedToId ?? actor, createdById: actor } });
      await tx.businessEnquiry.update({ where: { id }, data: { status: "CONVERTED", leadId: createdLead.id } });
      await tx.auditLog.create({ data: { userId: actor, action: "enquiry.converted_to_lead", entity: "BusinessEnquiry", entityId: id, metadata: { leadId: createdLead.id, leadReference: reference } } });
      return createdLead;
    }, { isolationLevel: "Serializable" });
    return Response.json(lead, { status: 201 });
  } catch (error) { return apiError(error); }
}
