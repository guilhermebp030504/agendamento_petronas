import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth";
import { MyAppointments } from "@/components/booking/MyAppointments";

export const metadata = { title: "Meus agendamentos" };

export default async function MeusAgendamentosPage() {
  if (!(await getCustomerSession())) redirect("/entrar?next=/meus-agendamentos");
  return <MyAppointments />;
}
