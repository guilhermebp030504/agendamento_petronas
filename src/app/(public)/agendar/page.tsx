import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth";
import { BookingWizard } from "@/components/booking/BookingWizard";

export const metadata = { title: "Agendar troca de óleo" };

export default async function AgendarPage() {
  if (!(await getCustomerSession())) redirect("/entrar?next=/agendar");
  return <BookingWizard />;
}
