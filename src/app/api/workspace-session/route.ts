import { handleCreateWorkspaceSession } from "@/lib/supabase";

export async function POST(request: Request) {
  return handleCreateWorkspaceSession(request);
}
