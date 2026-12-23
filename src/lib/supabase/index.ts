export type {
  ActorSession,
  AnalysisReportRow,
  BackendErrorCode,
  FullAnalysisReportBundle,
  LeadRow,
  OptimizationRecommendationRow,
  ReportMetadataRow,
  WorkloadRow,
} from "./types.ts";

export { mapDatabaseError, type MappedDatabaseError } from "./errors.ts";

export {
  createSupabaseAuthClient,
  createSupabaseServiceClient,
  getSupabaseServerConfig,
  type SupabaseEnvConfig,
} from "./server.ts";

export {
  WORKSPACE_COOKIE_NAME,
  parseCookieValue,
  resolveActorSession,
  signWorkspaceId,
  verifyWorkspaceToken,
} from "./auth.ts";

export {
  createAnalysisReportSchema,
  createLeadSchema,
  updateReportSharingSchema,
  uuidSchema,
  workloadPatchSchema,
  workloadWriteSchema,
  type CreateAnalysisReportInput,
  type CreateLeadInput,
  type UpdateReportSharingInput,
  type WorkloadPatchInput,
  type WorkloadWriteInput,
} from "./schemas.ts";

export {
  PRICING_CATALOG_VERSION,
  PRICING_VERIFIED_DATE,
  createTrustedAnalysisReport,
  createWorkloadForOwner,
  deleteWorkloadForOwner,
  getReportByIdOrSlug,
  listReportsForOwner,
  listWorkloadsForOwner,
  saveLeadRecord,
  updateReportSharingForOwner,
  updateWorkloadForOwner,
  type RepoResult,
} from "./repository.ts";

export {
  handleCreateLead,
  handleCreateReport,
  handleCreateWorkload,
  handleCreateWorkspaceSession,
  handleDeleteWorkload,
  handleGetReportByIdOrSlug,
  handleGetReports,
  handleGetWorkloads,
  handleUpdateReportSharing,
  handleUpdateWorkload,
  type SupabaseRouteDeps,
} from "./route-handlers.ts";
