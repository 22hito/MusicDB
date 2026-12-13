import { redirect } from "next/navigation";

/** /recap → підсумки поточного року (у січні — ще минулого: рік щойно закінчився). */
export default function RecapIndex() {
  const now = new Date();
  redirect(`/recap/${now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()}`);
}
