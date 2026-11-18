import { notFound } from "next/navigation";

/** Invoice List is a Finance-only feature and has no Sales route. */
export default function SalesInvoiceListPage() {
  notFound();
}
