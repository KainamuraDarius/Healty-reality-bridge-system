# Facility experience blueprint

Draft product and workflow map for Reality Health Bridge. This is a design proposal, not a description of features already in the app.

## Design direction

Use one shared app shell for login, offline status, sync, team access, facility settings, backups, subscription, and support. After login, choose the facility's home page, navigation, terminology, and workflows from its facility type and enabled modules.

Keep shared behavior where the work is truly the same. A clinic visit, a laboratory test, a wholesale order, and a retail medicine sale should have their own records and steps. Do not model every activity as a sale with a different label.

## Proposed experiences

| Facility type | Experience | Main navigation / pages | Home page focus |
|---|---|---|---|
| Pharmacy (retail) | Retail medicine | Dashboard, Dispense, Stock, Expiry, Sales, Finance, Reports, Team, Settings | Today's dispensing, stock warnings, expiry, cash and balances |
| Drug shop | Retail medicine | Same base as retail pharmacy, with drug-shop language and onboarding | Today's sales, stock warnings, expiry, cash and balances |
| Wholesale pharmacy / distributor | Wholesale | Dashboard, Orders, Customers, Stock, Purchasing, Invoices, Payments, Reports, Team, Settings | Orders waiting to fulfil, customer balances, low stock, purchasing |
| Veterinary drug shop / agro-vet | Veterinary | Dashboard, Dispense, Clients & animals, Stock, Sales, Payments, Reports, Team, Settings | Today's sales, animal/client follow-ups, stock and expiry |
| Herbal / complementary medicine shop | Herbal retail | Dashboard, Products, Stock & batches, Sales, Customers, Payments, Reports, Team, Settings | Today's sales, products to replenish, batches and expiry |
| Medical clinic | Clinical care | Dashboard, Patients, Visits, Services, Prescriptions, Billing, Payments, Reports, Team, Settings | Today's queue, active visits, unpaid bills and follow-ups |
| Medical centre / polyclinic | Clinical care + departments | Same clinical base, with Departments / Services and department filters | Queue and activity by department, visits, billing and follow-ups |
| Maternity / nursing home | Maternity care | Dashboard, Patients, Antenatal, Maternity visits, Delivery, Postnatal, Billing, Reports, Team, Settings | Due follow-ups, active maternity cases, today's visits and deliveries |
| Dental clinic | Dental care | Dashboard, Patients, Appointments, Dental visits, Treatment plans, Billing, Reports, Team, Settings | Today's appointments, treatment plans and outstanding bills |
| Eye clinic | Eye care | Dashboard, Patients, Appointments, Eye examinations, Prescriptions, Billing, Reports, Team, Settings | Today's appointments, examinations, prescriptions and balances |
| Laboratory / diagnostic centre | Laboratory | Dashboard, Test orders, Specimens, Results, Test catalogue, Billing, Reports, Team, Settings | Orders to collect, specimens in progress, results to review and release |

## Shared foundations

- **People and access:** facility staff accounts and role permissions, with access to patient and financial information limited by role.
- **Facility settings:** profile, contact details, team, licences, subscription, privacy, device management, backup, and sync status.
- **Payments:** a shared payment ledger and receipts, with invoices or bills owned by the workflow that created them.
- **Products and stock:** reusable inventory foundations for facilities that hold physical stock. Stock should be optional for a facility that only records services or tests.
- **Reports:** shared date filters, exports, and print behavior, with measures that match the selected workflow.
- **Offline behavior:** each workflow must define what can be entered offline, conflict rules, and what must wait for server confirmation.

## Records each experience needs

### Retail medicine: pharmacy and drug shop

Keep the existing product, stock batch, sale, sale item, payment, and stock adjustment records. Make dispensing the primary action. Keep batch and expiry traceability on every dispensed product. A patient/customer profile can remain optional for walk-ins, with a distinct patient record added only if the facility needs ongoing care history.

### Wholesale

Add business customers, purchase orders, order lines, fulfilment/dispatch, invoices, and customer payments. Reuse product and batch stock. Keep wholesale order lifecycle separate from a completed retail dispense.

### Veterinary

Add clients and animals. Animal records should cover species, name/identifier, sex, and optional breed/weight. Add a visit or treatment record linking the animal, client, products dispensed, and notes. Reuse batch stock and payment foundations.

### Herbal retail

Reuse retail stock and sales. Add optional product information for ingredients, preparation, directions, and cautions. Keep each product batch traceable. Avoid requiring a patient chart unless the facility's workflow calls for one.

### Clinical care: medical clinic and medical centre

Add a patient register, appointments or queue entries, encounters/visits, diagnoses, clinical notes, service catalogue, prescriptions, bills, bill lines, and payments. A medical centre can add departments and assign staff/services to them without forking the clinical record model.

### Maternity

Reuse the clinical patient and encounter foundation. Add a pregnancy episode with pregnancy dates and status, antenatal observations, maternal follow-ups, delivery details, and postnatal follow-ups. Keep permissions and retention expectations clear for sensitive maternal records.

### Dental

Reuse patients, appointments, encounters, billing, and payments. Add dental examination and treatment-plan records, including tooth/surface references, procedures, and treatment status. A visual tooth chart is a screen over structured tooth/procedure records.

### Eye care

Reuse patients, appointments, encounters, billing, and payments. Add eye-examination records for visual acuity, refraction, and clinician notes, plus a prescription record for lens values when issued.

### Laboratory

Use a separate laboratory workflow with these pages:

1. **Test catalogue & prices (lab admin):** configure each test's code, name, department/sub-department, method, equipment, sample type, container, volume, fasting/collection notes, stability, turnaround time, price in UGX, and active state. Build its result template from typed fields (number, choice, text, culture/table) and reference ranges. Keep price changes auditable and apply the new price only to future orders.
2. **Reception & test orders:** register patient demographics once; accept a clinic request or external referral; record requester, priority, clinical notes, requested tests, and specimen instructions. Assign a lab number and optional barcode/QR.
3. **Billing & receipt:** add one bill line per ordered test using the catalogue price, show the total before confirmation, and record payment against the order. Preserve the ordered price if the catalogue changes later. Support unpaid or partially paid orders if the facility permits them.
4. **Specimens:** record collection and receipt times, collector, sample type/site, adequacy, and rejection reason. Print a sample label with the lab number, patient, test, and container.
5. **Result entry:** show the right test template for each ordered test. Techs enter result values and comments; units and configured ranges load from the template. Keep adult/sample ranges as editable starting values only; the lab must configure its validated local ranges, including age/sex/pregnancy variants where applicable.
6. **Verification & release:** record tested-by and verified-by staff, signatures, timestamps, and result status. A reviewer verifies results before release. Lock released results; corrections become an audited amendment rather than silently replacing a report. Generate a report with demographics, specimen and collection/report times, results, comments, sign-off, and facility branding.

Suggested statuses: ordered → specimen pending → collected → received → accepted/rejected → in progress → result entered → verified → released. Keep billing/payment status separate from specimen/result status. Tests and panels should be catalogue entries with their own codes and prices; a panel can contain multiple result parameters. The department list from the supplied reference includes haematology, clinical chemistry, microbiology, parasitology, serology, molecular biology/genomics, tuberculosis, blood transfusion, histopathology/cytology, urinalysis/routine, and wet preparation. The catalogue should be editable so each laboratory can enable its own test menu rather than being forced to offer every listed test.

### Forms supplied and proposed placement

These PDFs are reference layouts and workflow examples. Their embedded wording is not a directive to implement the software exactly as written. The digital workflow should preserve the needed information, permissions, and printable output.

| Supplied form | Proposed place in the app | Main information / workflow |
|---|---|---|
| `Uganda_Lab_Test_Templates_Fillable.pdf` | Laboratory → Test catalogue template builder and Result entry / Report preview | Per-test result fields, units, ranges, comments, patient/specimen details, tested-by and verified-by sign-off. Use configurable local reference ranges; do not treat example ranges as authoritative defaults. |
| `Laboratory_Request_Form.pdf` | Clinic encounter → Request lab tests; Laboratory → Reception / Orders | Requesting clinician, priority, clinical context, specimen details, tests requested, lab number, receipt/adequacy and rejection information. Each selected test becomes a priced order line. |
| `Patient_Clerkship_Consultation_Form.pdf` | Clinical care → Patient → New visit / Consultation | History, review of systems, past and drug history, allergies, family/social and relevant obstetric/paediatric history, vitals, examination, assessment, investigations, plan, disposition, follow-up, and clinician sign-off. Use sections so short visits do not require every field. |
| `Discharge_Summary_Form.pdf` | Inpatient care → Discharge | Admission/discharge dates, diagnoses, course, procedures, investigations, condition, allergies, discharge medicines, medication changes, advice, danger signs, follow-up, pending results, and sign-off. |
| `Patient_Referral_Form.pdf` | Patient visit → Refer / Transfer; receiving facility → Referral acknowledgement | Referring/receiving facilities and clinicians, urgency, reason, findings, vitals, investigations, treatment before referral, patient consent, transport, receipt, and feedback. Keep the sent referral and receiving response linked. |
| `Prescription_Form.pdf` | Clinical visit or discharge → Prescription; optional pharmacy dispense link | Patient, diagnosis, allergies, medicine, dose, route, frequency, duration, advice, prescriber sign-off, and pharmacy dispensing status. |
| `Drug_Chart_Prescription_Form.pdf` | Clinical care → Medication orders; inpatient chart when admitted | Outpatient/discharge prescription plus regular, PRN/once-only medicines, IV fluids, and administration/review sign-off. Connect dispensing to pharmacy stock only when the facility has that module. |
| `Inpatient_Drug_Chart.pdf` | Inpatient stay → Medication administration chart | Regular and PRN/once-only medicines, IV fluids, administrations and initials, omitted/refused-dose reasons, allergy status, and chart review. This is an ongoing ward record, distinct from a one-time prescription. |
| `Expenditure_Expense_Form.pdf` | Finance → Expenses / Payment voucher | Payee, category, itemised amount, payment method, supporting documents, approvals, payment and receipt. Laboratory reagents are one expense category; they are not test revenue. |
| `Salary_Wages_Allowances_Form.pdf` | Finance → Payroll (restricted) | Pay period, employee, attendance, earnings, deductions, net pay, approvals, payment, and payroll register. Finance-authorized admins can issue and void locked payslips. Public QR verification shows the facility, reference, status, and fingerprint only. |

## Lab pricing and billing rule

The lab admin maintains a priced test catalogue. When reception adds tests to an order, the app snapshots each test's code/name and price onto that order and totals those lines. Payment records attach to the order invoice/receipt. Later price edits affect only later orders; cancelled or refunded lines need an audit trail. Result entry must not change the bill amount. If a clinician changes the requested tests, show the revised total and record who changed it before the lab proceeds.

## QR verification for issued forms

Put a QR code on every completed, issued, or printed form and report, including prescriptions, referrals, lab requests/results, discharge summaries, expense vouchers, and payroll documents. Do not put a QR on an unused blank template; the QR must identify one specific issued document.

**Build status:** the app now has QR checks for sales receipts, balance-payment receipts, laboratory bills, released laboratory results, clinical documents, expense vouchers, payslips, wholesale invoices and closed veterinary visit records. Laboratory facilities have an offline-synced test catalogue and priced patient orders with saved test/price snapshots and partial payments (database updates 9 and 10). The catalogue can load 63 Uganda reference tests as inactive entries with no price; each facility must set local prices before activating tests. Lab admins can configure per-test numeric, text, or choice result fields, units and reference ranges. The order snapshots its template, records structured results, and prints the values and ranges on the QR-verified release report. Per-test specimen states, owner review, release locking and super-admin-only corrected result versions are in place (database update 14); the previous report remains in history and its QR identifies the amended status. Clinical facilities now have a patient register, consultation visits, configurable service prices, priced invoices, partial payments, and printable consultation, prescription, drug-chart, inpatient-chart, referral, laboratory request, discharge, invoice and payment documents (database update 11). Issued clinical forms are saved as immutable versions with a server SHA-256 fingerprint; owner corrections link a new version and the prior QR reports it as amended. Maternity, dental, and eye visits now add care-specific observations to the clinical encounter. Itemized expense vouchers with Finance permissions, offline sync, void history and QR integrity checks are in place (database update 12). Payroll records and itemized payslips use the Finance permission, preserve void history and include privacy-safe QR integrity checks (database update 13). Wholesale facilities have separate confirmed customer orders, item and price snapshots, fulfilment into the shared batch-aware stock sales ledger, linked balance payments and QR invoices. Veterinary facilities have client and animal registers plus open/closed treatment visits with signed, privacy-safe QR records (database update 15).

- The QR opens an HTTPS verification page and carries only an opaque, unguessable document reference (or a signed reference). It must not contain patient information or the full form data.
- The public check should show enough to validate the paper: document type, issuing facility, serial/reference, issue time, and current status (valid, amended, void, or awaiting sync). Show only a privacy-safe summary for clinical forms. Full patient details/results require an authorized login or a separate controlled share link.
- Keep a canonical issued version and an integrity signature/hash on the server. If a form is corrected, issue a new version and show that the previous one was amended; never silently replace an issued document. Support revoking a document that was cancelled or issued in error.
- Staff may create forms while offline. Give offline-created forms a stable random reference and print them as **awaiting sync/verification**. After sync, the server records and verifies that reference. Do not display a green “verified” result until the server has the issued record.
- A scan of an unknown reference should say it cannot be verified. It must not expose patient details or imply that a document is genuine.

The QR is an authenticity check, not the source of truth for clinical content. The scan result should be generated from the server's saved issued version so changing text on a copied or edited paper does not make the altered details look valid.

## Suggested build order

1. Define shared navigation, page access, and workflow record shapes. Keep existing retail pharmacy and drug-shop work running.
2. Build the clinical foundation (patients, visits, services, bills), then the medical clinic experience.
3. Build the laboratory workflow as its own order/specimen/result lifecycle, with configurable priced tests and optional links to clinical patients and referrals.
4. Add maternity, dental, and eye modules on the clinical foundation.
5. Add wholesale and veterinary records/workflows, then refine herbal product details.

This order is a proposal. It puts the clinical base first because several facility types can reuse it, while keeping laboratory work distinct from clinic visits and medicine dispensing.

## Before implementation

For each workflow, agree on required fields, role access, printouts, QR verification, and offline rules. For clinical and laboratory records, confirm which fields are required at a minimum and who can view, amend, approve, or release them. Then introduce new synced tables with additive database updates and preserve compatibility with the current devices and app versions.
