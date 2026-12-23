import { handleCreateLead } from "@/lib/supabase";

export async function POST(request: Request) {
  return handleCreateLead(request);
}
