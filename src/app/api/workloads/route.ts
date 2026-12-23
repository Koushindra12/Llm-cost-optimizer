import {
  handleCreateWorkload,
  handleGetWorkloads,
} from "@/lib/supabase";

export async function GET(request: Request) {
  return handleGetWorkloads(request);
}

export async function POST(request: Request) {
  return handleCreateWorkload(request);
}
