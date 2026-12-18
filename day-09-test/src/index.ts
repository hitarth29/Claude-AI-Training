import { processInvoice, validate } from "./validator.js";

const samples = [
  {
    name: "Sample 1",
    data: {
      invoice_number: "INV-1361",
      invoice_date: "2026-12-07",
      vendor: "Sunrise Textiles",
      currency: "INR",
      po_number: "PO-66",
      line_items: [
        { description: "Mouse", qty: 4, unit_price: 800 },
        { description: "Paper ream", qty: 2, unit_price: 320 },
        { description: "Keyboard", qty: 4, unit_price: 650 },
      ],
      total: 6440,
    },
  },
  {
    name: "Sample 2",
    data: {
      invoice_number: "INV-5466",
      invoice_date: "09/12/2026",
      vendor: "Shree Ganesh Steel",
      currency: "EUR",
      po_number: null,
      line_items: [
        { description: "Toner", qty: 4, unit_price: 1450 },
        { description: "Router", qty: 3, unit_price: 3500 },
      ],
      total: 16300,
    },
  },
  {
    name: "Sample 3",
    data: {
      invoice_number: "INV-1130",
      invoice_date: "2026-12-01",
      vendor: "Bluewave Tech",
      currency: "INR",
      po_number: null,
      line_items: [
        { description: "Monitor", qty: "3", unit_price: 9800 },
        { description: "Licence", qty: 1, unit_price: 1200 },
      ],
      total: 30600,
    },
  },
];

for (const sample of samples) {
  console.log(`\n=== ${sample.name} ===`);
  const initialErrors = validate(sample.data);

  if (initialErrors.length === 0) {
    console.log("Initial validation: PASS (0 errors)");
  } else {
    console.log(`Initial validation: FAIL (${initialErrors.length} error(s))`);
    for (const err of initialErrors) {
      console.log(`  - [${err.field}] ${err.reason}`);
    }
  }

  const result = processInvoice(sample.data, 2);
  console.log(
    `Final status: ${result.status.toUpperCase()} (attempts: ${result.attempts})`
  );
}