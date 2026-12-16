import { Response } from "express";
import { z } from "zod";
import { 
  insertApplication, 
  listApplicationsByUserId, 
  countApplicationsByUserId,
  updateApplicationStatus, 
  deleteApplicationById,
  insertActivity, 
  generateUUID 
} from "../db/repository";
import { JobApplicationRecord } from "../db/schema";
import { AuthenticatedRequest } from "../middleware/auth";
import { parsePaginationQuery } from "../middleware/validate";

export const applyJobSchema = z.object({
  company: z.string().min(1, "Company name is required.").max(150),
  role: z.string().min(1, "Role title is required.").max(180),
  roleCategory: z.string().max(80).optional(),
  applicantName: z.string().min(1, "Applicant name is required.").max(150),
  applicantEmail: z.string().email("Valid applicant email is required.").max(254),
  status: z.enum(["Screening", "Interview Scheduled", "Rejected", "Offer Extended", "Submitted", "Offered", "Closed"]).optional(),
  coverLetter: z.string().max(10000).optional(),
  matchScore: z.number().min(0).max(100).optional(),
  notes: z.string().max(5000).optional(),
  interviewDate: z.string().max(64).optional()
});

export const updateStatusSchema = z.object({
  status: z.enum(["Screening", "Interview Scheduled", "Rejected", "Offer Extended", "Submitted", "Offered", "Closed"])
});

export async function submitApplicationHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { company, role, roleCategory, applicantName, applicantEmail, status, coverLetter, matchScore, notes, interviewDate } = req.body;

  const appRecord: JobApplicationRecord = {
    id: generateUUID(),
    userId: req.user.userId,
    company,
    role,
    roleCategory: roleCategory || "Engineering",
    applicantName,
    applicantEmail,
    status: status || "Submitted",
    coverLetter,
    matchScore: typeof matchScore === "number" ? Math.round(matchScore) : undefined,
    notes,
    interviewDate,
    appliedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await insertApplication(appRecord);

  await insertActivity({
    userId: req.user.userId,
    activityType: "JOB_APPLIED",
    activityName: "Job Application Submitted",
    description: `Submitted application for ${role} at ${company}.`,
    metadata: { company, role }
  });

  return res.status(201).json({
    success: true,
    message: "Application submitted successfully.",
    application: appRecord
  });
}

export async function listApplicationsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { limit, offset } = parsePaginationQuery(req.query, 50);
  const [applications, total] = await Promise.all([
    listApplicationsByUserId(req.user.userId, { limit, offset }),
    countApplicationsByUserId(req.user.userId)
  ]);
  return res.status(200).json({
    success: true,
    total,
    limit,
    offset,
    hasMore: offset + applications.length < total,
    applications
  });
}

export async function updateStatusHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { id } = req.params;
  const { status } = req.body;

  const updated = await updateApplicationStatus(id, req.user.userId, status);
  if (!updated) {
    return res.status(404).json({
      success: false,
      error: { code: "APPLICATION_NOT_FOUND", message: "Application not found or unauthorized." }
    });
  }

  await insertActivity({
    userId: req.user.userId,
    activityType: "APPLICATION_STATUS_UPDATED",
    activityName: "Application Status Changed",
    description: `Application status updated to ${status}.`,
    metadata: { applicationId: id, newStatus: status }
  });

  return res.status(200).json({
    success: true,
    message: `Application status updated to ${status}.`
  });
}

export async function deleteApplicationHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const { id } = req.params;
  const deleted = await deleteApplicationById(id, req.user.userId);
  if (!deleted) {
    return res.status(404).json({
      success: false,
      error: { code: "APPLICATION_NOT_FOUND", message: "Application not found or unauthorized." }
    });
  }

  await insertActivity({
    userId: req.user.userId,
    activityType: "APPLICATION_DELETED",
    activityName: "Application Deleted",
    description: `Removed tracked application ${id}.`,
    metadata: { applicationId: id }
  });

  return res.status(200).json({
    success: true,
    message: "Application removed."
  });
}
