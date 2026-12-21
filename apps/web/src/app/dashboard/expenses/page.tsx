"use client";

import {
  ResourceManager,
  fromCents,
  isoDate,
  toCents,
  toDateInputValue,
} from "@/components/resource-manager";

type Expense = {
  id: string;
  category: string;
  vendor: string;
  amountCents: number;
  spentAt: string;
  notes: string | null;
};

export default function ExpensesPage() {
  return (
    <ResourceManager<Expense>
      title="Spese"
      description="Controllo dei costi operativi della società."
      actionLabel="Registra spesa"
      endpoint="/expenses"
      exportFilename="spese.csv"
      columns={["Categoria", "Fornitore", "Importo", "Data spesa", "Note"]}
      createAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
      deleteAllowedRoles={["SUPER_ADMIN", "DIRECTOR"]}
      fields={[
        { name: "category", label: "Categoria", required: true },
        { name: "vendor", label: "Fornitore", required: true },
        {
          name: "amount",
          label: "Importo (€)",
          type: "number",
          min: 0.01,
          step: 0.01,
          required: true,
        },
        { name: "spentAt", label: "Data spesa", type: "date", required: true },
        { name: "notes", label: "Note" },
      ]}
      editFields={[
        { name: "category", label: "Categoria", required: true },
        { name: "vendor", label: "Fornitore", required: true },
        {
          name: "amount",
          label: "Importo (€)",
          type: "number",
          min: 0.01,
          step: 0.01,
          required: true,
        },
        { name: "spentAt", label: "Data spesa", type: "date", required: true },
        { name: "notes", label: "Note" },
      ]}
      editInitialValues={(expense) => ({
        category: expense.category,
        vendor: expense.vendor,
        amount: (expense.amountCents / 100).toFixed(2),
        spentAt: toDateInputValue(expense.spentAt),
        notes: expense.notes ?? "",
      })}
      buildEditPayload={(values) => ({
        category: values.category,
        vendor: values.vendor,
        amountCents: toCents(values.amount ?? "0"),
        spentAt: new Date(values.spentAt ?? "").toISOString(),
        notes: values.notes ?? "",
      })}
      buildPayload={(values) => ({
        category: values.category,
        vendor: values.vendor,
        amountCents: toCents(values.amount ?? "0"),
        spentAt: new Date(values.spentAt ?? "").toISOString(),
        notes: values.notes || undefined,
      })}
      mapRow={(expense, actions) => [
        expense.category,
        expense.vendor,
        fromCents(expense.amountCents),
        isoDate(expense.spentAt),
        expense.notes ?? "",
        actions,
      ]}
      exportRows={(expenses) =>
        expenses.map((expense) => ({
          Categoria: expense.category,
          Fornitore: expense.vendor,
          Importo: fromCents(expense.amountCents),
          "Data spesa": isoDate(expense.spentAt),
          Note: expense.notes ?? "",
        }))
      }
    />
  );
}
