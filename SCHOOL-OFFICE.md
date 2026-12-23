# School office

Full management for private schools, training centres and adult schools in Algeria, Morocco, Tunisia, Libya, Egypt and Mauritania. French, Arabic (right to left) and English. It lives at `/office`, beside the existing classroom, with the same accounts.

## Start it

```bash
node server/server.cjs
```

Open http://127.0.0.1:4180/office. The Today screen gives a new school its setup list in order.

## Who switches what

1. **Platform owner** decides which features each school may use.
2. **School admin** switches features on or off for the school, or for one campus.
3. **Role**: each role has a starting set of permissions (secretary, accountant, cashier, HR, supervisor, nurse, librarian, operations, reception, teacher, parent, student).
4. **Person**: any single permission can differ for one account.

A school can also create its own roles under *Staff accounts and access*: name it, copy an existing role or start with no access, then set each permission. Created roles belong to that school only. A role still given to someone cannot be deleted.

Levels are no access, view, add and edit, and full (cancel, approve, archive). The server enforces them. Switching off keeps the data.

## When a school asks for something missing

An admin adds fields to any register, or creates a new register, under *Your fields and registers*. It gets search, permissions, files, history, import and export. New calculations, automation or outside connections still need development.

## What each type means

- **Built workflow** (19): has its own rules, calculations or screens.
- **Register** (54): records with search, filters, links, files, history, import and export. No special automation unless listed below.
- **Needs a provider** (5): a switch that reserves the feature. It does nothing until a contract and a connection exist.

Extra rules on registers: timetable and room clashes, class capacity, library copies, stock levels, package sessions, vehicle seats.

### Admissions

| Feature | Type | Registers |
|---|---|---|
| Enquiries and follow-up | Register | Enquiries |
| Applications and waiting list | Register | Applications |
| Placement tests | Register | Placement tests |
| Family and learner contracts | Register | Contracts |
| Re-enrolment campaigns | Register | Re-enrolment |

### Students

| Feature | Type | Registers |
|---|---|---|
| Student files | Register | Students |
| Parents and guardians | Register | Guardians, Family links |
| Student documents | Register | Documents |
| Health and infirmary | Register | Health files, Infirmary visits |
| Discipline and behaviour | Register | Behaviour reports |
| Awards and achievements | Register | Awards |
| Counselling and special needs | Register | Support plans |
| Alumni (off by default) | Register | Alumni |

### Teaching

| Feature | Type | Registers |
|---|---|---|
| Years, classes, subjects and rooms | Register | Campuses, School years, Terms, Levels, Subjects, Rooms, Classes and groups, Class lists, Teaching assignments |
| Timetable with clash checks | Built workflow | Timetable |
| Daily attendance | Built workflow |  |
| Absence justifications | Register | Justifications |
| Marks and averages | Built workflow |  |
| Report cards | Built workflow |  |
| Competency tracking | Register | Competencies, Competency results |
| Exam sessions and seating | Register | Exam sessions, Exam seating |
| Homework | Register | Homework |
| Lesson log and planning | Register | Lesson log, Lesson plans |
| Substitutions | Register | Substitutions |
| Class councils | Register | Class councils |
| Online classes | Register | Online classes |
| Courses, quizzes and assignments | Built workflow |  |
| Quran memorisation (off by default) | Register | Memorisation log |
| Nursery daily report (off by default) | Register | Daily reports |

### Adult training

| Feature | Type | Registers |
|---|---|---|
| Programmes and prices | Register | Programmes |
| Prepaid session packs | Built workflow | Session packs |
| Company clients | Register | Company clients, Training agreements |
| Certificates and attestations | Built workflow | Issued certificates, Document templates |
| Internships (off by default) | Register | Internships |

### Finance

| Feature | Type | Registers |
|---|---|---|
| Fees, invoices and instalments | Built workflow | Fee plans, Discounts and scholarships |
| Payments and receipts | Built workflow |  |
| Cheque follow-up | Register | Cheques |
| Expenses and suppliers | Register | Suppliers, Expenses |
| Purchase orders (off by default) | Register | Purchase orders |
| Budgets (off by default) | Register | Budget lines |
| Cash desk closing | Built workflow | Cash closings |
| Donations and grants (off by default) | Register | Donations |
| Online payment (off by default) | Needs a provider |  |
| Government e-invoicing (off by default) | Needs a provider |  |

### Staff

| Feature | Type | Registers |
|---|---|---|
| Staff files | Register | Staff |
| Employment contracts | Register | Employment contracts |
| Staff attendance and hours | Register | Staff attendance |
| Leave requests | Register | Leave |
| Payroll and payslips | Built workflow | Salary advances |
| Recruitment (off by default) | Register | Candidates |
| Staff reviews and training (off by default) | Register | Staff reviews, Staff training |

### School life

| Feature | Type | Registers |
|---|---|---|
| Transport (off by default) | Register | Vehicles, Routes, Stops, Riders |
| Canteen (off by default) | Register | Meal subscriptions, Menus |
| Boarding (off by default) | Register | Boarding rooms, Boarders |
| Library (off by default) | Built workflow | Books, Loans |
| Clubs and activities | Register | Clubs, Club members |
| Events and trips | Register | Events and trips, Participants |
| Uniforms, books and shop (off by default) | Register | Products, Sales |

### Operations

| Feature | Type | Registers |
|---|---|---|
| Stock | Built workflow | Stock items, Stock movements |
| Equipment and maintenance | Register | Equipment, Maintenance requests |
| Room bookings | Built workflow | Room bookings |
| Visitors and gate | Register | Visitors |
| Child collection log | Register | Collection log |
| Official mail register | Register | Mail register |
| Tasks and meetings | Register | Tasks, Meetings |
| Safety, insurance and licences | Register | Licences and insurance, Accidents and drills |

### Communication

| Feature | Type | Registers |
|---|---|---|
| Announcements | Register | Announcements |
| Messages to families | Built workflow | Messages |
| Automatic SMS and WhatsApp sending (off by default) | Needs a provider |  |
| Parent appointments | Register | Appointments |
| Requests and complaints | Register | Requests and complaints |
| Satisfaction follow-up (off by default) | Register | Survey answers |

### Administration

| Feature | Type | Registers |
|---|---|---|
| Custom fields and custom modules | Built workflow |  |
| Import and export | Built workflow |  |
| Management dashboard | Built workflow |  |
| Family and student portal | Built workflow |  |
| Ministry platform links (off by default) | Needs a provider |  |
| Badge and biometric readers (off by default) | Needs a provider |  |

## Working without the internet

- **On the school's own computer**: the whole product runs with no internet.
- **Hosted, when the connection drops**: screens already opened on that device keep showing their last copy for up to 12 hours. Attendance, marks and new records wait on the device and are sent later. Payments, invoices and approvals need the connection, so receipt numbers stay correct.
- Signing out clears the saved copies. Unsent work stays on the device until that person signs in again. Use this on staff devices, not shared public ones.
- **Not built**: two-way synchronisation between a server in the school and a hosted one.

## Rules worth knowing

- Money is stored in the smallest currency unit. Invoices are cancelled and payments reversed, never edited or deleted.
- Payments settle the oldest instalment first.
- Unexcused absence from an assessment counts as 0; excused is ignored. Averages use assessment weights, then coefficients.
- Families see report cards only after publication. Publishing locks the marks.
- Payroll rates are empty until the school enters them. Salaries are full monthly amounts, without part-month calculation.
- WhatsApp messages are prepared, then a person presses Send.

## Confirm before selling

- Payroll contributions, income tax and VAT with an accountant in each country.
- Report card layout and coefficients with each school, for its level and ministry rules.
- Parent contract and fee schedule rules (Algeria: decree 26-310) with a lawyer.
- Personal data declarations, consent and hosting location (Algeria: law 18-07; Morocco: 09-08; Tunisia: 2004-63; Egypt: 151/2020).
- Arabic wording with a native reader who works in a school.

## Not built yet

Card and mobile-money payment, automatic SMS or WhatsApp, government e-invoicing, ministry exchange, attendance machines, phone apps from the stores, automatic timetable generation, full double-entry accounting, school-to-cloud synchronisation.

## Tests

```bash
node server/test-office.cjs
```
