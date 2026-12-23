import {
  handleCreateReport,
  handleGetReports,
} from "@/lib/supabase";

export async function GET(request: Request) {
  return handleGetReports(request);
}

export async function POST(request: Request) {
  return handleCreateReport(request);
}
