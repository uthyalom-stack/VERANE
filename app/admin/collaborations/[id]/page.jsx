import { redirect } from "next/navigation";

/**
 * Keep the collaboration detail URL usable by forwarding it to the product
 * manager for the accepted request identified by this route parameter.
 */
export default async function CollaborationDetailRedirect({ params }) {
  const { id } = await params;
  redirect(`/admin/collaborations/${encodeURIComponent(id)}/product`);
}
