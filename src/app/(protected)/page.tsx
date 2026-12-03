import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProtectedHomePage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (user.role === "manager") {
    redirect("/dashboard");
  }

  redirect("/requests");
}
