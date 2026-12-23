import {
  handleGetReportByIdOrSlug,
  handleUpdateReportSharing,
} from "@/lib/supabase";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleGetReportByIdOrSlug(request, id);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleUpdateReportSharing(request, id);
}
