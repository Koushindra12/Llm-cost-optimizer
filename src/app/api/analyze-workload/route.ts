import { handleAnalyzeWorkloadRequest } from "@/lib/gemini-analyzer";

export async function POST(request: Request) {
  return handleAnalyzeWorkloadRequest(request);
}
