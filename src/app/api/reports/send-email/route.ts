import { handleSendReportEmailRequest } from "@/lib/email";

export async function POST(request: Request) {
  return handleSendReportEmailRequest(request);
}
