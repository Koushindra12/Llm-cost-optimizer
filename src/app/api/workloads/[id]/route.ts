import {
  handleDeleteWorkload,
  handleUpdateWorkload,
} from "@/lib/supabase";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleUpdateWorkload(request, id);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleDeleteWorkload(request, id);
}
