export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface ManualSection {
  id: string;
  title: string;
  summary?: string;
  keywords: string[];
  lines?: string[];
  steps?: Array<{
    title: string;
    body: string;
    bullets?: string[];
  }>;
}

export const PRIVACY_POLICY_META = {
  title: 'Privacy Policy - Muso POS',
  documentHeading: 'PRIVACY POLICY - MUSO POS AND STOCK MANAGEMENT APP',
  lastUpdatedLabel: 'Last Updated: 1 December 2026',
  appName: 'Muso POS & Stock Management',
  effectiveDate: '1 December 2026',
  contactEmail: 'matamuso@gmail.com',
  location: 'Zimbabwe',
};

export const PRIVACY_POLICY_SECTIONS: PolicySection[] = [
  {
    id: 'who-we-are',
    heading: '1. Who We Are',
    paragraphs: [
      'Muso POS and Stock Management App ("Muso POS", "we", "us") is a point-of-sale and stock management system for shops in Zimbabwe and beyond. It helps shop owners manage sales, stock, customers, suppliers, expenses, and reports.',
    ],
  },
  {
    id: 'what-data-we-collect',
    heading: '2. What Data We Collect',
    paragraphs: [
      'a) Account Data: Shop name, owner name, email, phone number, password (encrypted).',
      'b) Shop Data: Products, prices, departments, stock quantities, sales, receipts, discounts, notes.',
      'c) Customer Data: Customer name, phone number, balances, credit sale notes. You may enter an ID number or other detail in a Sale Note ONLY if you choose to - this is for your credit follow-up.',
      'd) Supplier & Staff Data: Name, phone number, role.',
      'e) Expense Data: Expense amount, category, notes, who requested and who approved.',
      'f) Device Data: Device type, app version. We do NOT collect your location.',
    ],
  },
  {
    id: 'contacts-permission',
    heading: '3. Contacts Permission - IMPORTANT',
    paragraphs: [
      'Muso POS asks for Contacts access ONLY when YOU tap "Pick from Contacts" next to a phone number field.',
    ],
    bullets: [
      'We use it ONLY to fill in the phone number and name you selected.',
      'We do NOT upload, sell, or share your full contacts list.',
      'We do NOT access contacts in the background.',
      'You can deny permission and still type numbers manually.',
    ],
  },
  {
    id: 'bluetooth-permission',
    heading: '4. Bluetooth Permission - IMPORTANT',
    paragraphs: [
      'Muso POS asks for Bluetooth access ONLY when YOU tap "Connect Bluetooth Printer" or "Print via Bluetooth".',
    ],
    bullets: [
      'We use it ONLY to connect to your receipt printer (e.g. 58mm / 80mm thermal printer) and send the receipt to print.',
      'We do NOT scan for other devices or collect Bluetooth data.',
    ],
  },
  {
    id: 'how-we-use-data',
    heading: '5. How We Use Data',
    paragraphs: [
      'To run your shop: process sales, track stock, show reports, print receipts, manage credit and expenses. We do NOT sell your data. We do NOT show ads using your data.',
    ],
  },
  {
    id: 'how-data-is-stored',
    heading: '6. How Data Is Stored',
    paragraphs: [
      'Your shop data is stored in your account and on your device for offline use. Only you and users you add (Admin, Cashier) can see your shop data.',
    ],
  },
  {
    id: 'sharing',
    heading: '7. Sharing',
    paragraphs: [
      'We do NOT share your customer data with third parties except where required by law (e.g. ZIMRA / VAT reporting if you export it yourself).',
    ],
  },
  {
    id: 'your-rights',
    heading: '8. Your Rights',
    paragraphs: [
      'You can: Edit or delete customers, products, sales notes at any time. Export your reports. In Settings > Delete Data, request deletion of your shop data. Contact us to delete your account.',
    ],
  },
  {
    id: 'childrens-data',
    heading: "9. Children's Data",
    paragraphs: [
      'Muso POS is for business use by persons 18+. We do not knowingly collect data from children.',
    ],
  },
  {
    id: 'changes',
    heading: '10. Changes',
    paragraphs: [
      'If we change this policy, we will update the date above and show it in the app.',
    ],
  },
  {
    id: 'contact',
    heading: '11. Contact',
    paragraphs: [
      'Muso POS Support: Inside app > Settings > Help & Legal > Contact Support.',
    ],
  },
];

export const TERMS_OF_USE_META = {
  title: 'Terms of Use - Muso POS',
  documentHeading: 'TERMS OF USE - MUSO POS AND STOCK MANAGEMENT APP',
  lastUpdatedLabel: 'Last Updated: 1 December 2026',
  effectiveDate: '1 December 2026',
};

export const TERMS_OF_USE_SECTIONS: PolicySection[] = [
  {
    id: 'agreement',
    heading: '1. Agreement',
    paragraphs: [
      'By downloading, creating an account, or using Muso POS and Stock Management App ("Muso POS", "the App", "we"), you agree to these Terms. If you do not agree, do not use the App.',
    ],
  },
  {
    id: 'what-muso-pos-does',
    heading: '2. What Muso POS Does',
    paragraphs: [
      'Muso POS helps shops manage sales, stock, customers, suppliers, expenses, reports, receipts and printing. We provide the App "as is" to help you run your business. You are responsible for your business decisions, prices, taxes, and records.',
    ],
  },
  {
    id: 'your-account',
    heading: '3. Your Account',
    paragraphs: [
      'a) You must be 18 years or older to create an account.',
      'b) You must provide true shop name, name, phone number and email.',
      'c) Keep your password and cashier PINs secret. You are responsible for all activity under your account.',
      'd) One account = One shop, unless you have a multi-branch plan. Do not share your Admin login with unauthorized persons.',
    ],
  },
  {
    id: 'roles',
    heading: '4. Roles',
    paragraphs: [
      'Admin: Full control - can add users, approve expenses, change prices, see all reports.',
      'Cashier: Can only do what Admin allows - e.g. POS sales, expenses request. Admin can change permissions anytime in Settings > Users.',
    ],
  },
  {
    id: 'acceptable-use',
    heading: '5. Acceptable Use - You Must NOT:',
    paragraphs: [
      'a) Use Muso POS for fraud, theft, money laundering, or any illegal activity.',
      'b) Enter false sales, false stock, or false tax records to evade ZIMRA / VAT or other authorities.',
      'c) Try to hack, copy, reverse-engineer, or resell the App.',
      'd) Upload viruses or try to break the App.',
      'e) Use customer phone numbers or ID numbers collected in the App for spam, harassment, or selling to third parties.',
      'If you break these rules, we may suspend or delete your account without refund.',
    ],
  },
  {
    id: 'your-data',
    heading: '6. Your Data - Your Responsibility',
    paragraphs: [
      'a) You own your shop data: products, sales, customers, suppliers.',
      'b) You are responsible for the accuracy of prices, VAT, discounts, credit notes, and ID details you type in Sale Notes.',
      "c) You must get your customer's permission before saving their phone number and before sending them receipts via WhatsApp / SMS.",
      'd) You must keep customer data safe. Do not share customer ID numbers outside your business.',
      'e) Back up your data regularly in Settings > Backup / Export.',
    ],
  },
  {
    id: 'contacts-bluetooth',
    heading: '7. Contacts & Bluetooth',
    paragraphs: [
      'a) Contacts: The App only accesses contacts when YOU tap "Pick from Contacts". It only fills the field you selected.',
      'b) Bluetooth: The App only uses Bluetooth when YOU tap "Connect Bluetooth Printer" or "Print via Bluetooth". It only sends your receipt to your printer.',
      'c) You can deny these permissions and still use the App manually.',
    ],
  },
  {
    id: 'payments-prices-taxes',
    heading: '8. Payments, Prices & Taxes',
    paragraphs: [
      'a) Muso POS does NOT process money. Payments are handled by you via Cash, EcoCash, Card, Bank.',
      'b) You are responsible for calculating and paying VAT, Income Tax, and all ZIMRA obligations. Reports in Muso POS are for your guidance, not official tax filings.',
      'c) Prices shown in the App are set by you. Check them before selling.',
    ],
  },
  {
    id: 'printing-receipts',
    heading: '9. Printing & Receipts',
    paragraphs: [
      'Receipts printed from Muso POS are your business receipts. Ensure they contain your shop name, address, VAT number if registered, and correct totals as required by law in Zimbabwe.',
    ],
  },
  {
    id: 'availability-changes',
    heading: '10. Availability & Changes',
    paragraphs: [
      'We try to keep Muso POS available at all times, but we do not guarantee 100% uptime. The App may be down for maintenance, updates, or due to internet / Google AI (Scan Label) outages. We may add, change, or remove features at any time.',
    ],
  },
  {
    id: 'account-suspension-deletion',
    heading: '11. Account Suspension & Deletion',
    paragraphs: [
      'We may suspend or delete your account if you break these Terms, do not pay for a paid plan if applicable, or abuse the App. You may delete your account anytime in Settings > Delete Account. Deleting your account deletes your shop data - back up first, this cannot be undone.',
    ],
  },
  {
    id: 'liability',
    heading: '12. Liability',
    paragraphs: [
      'Muso POS is provided "as is" without warranties. To the maximum allowed by law, we are NOT liable for: loss of profit, loss of sales, loss of stock data, printing errors, or decisions you make based on reports. Your total liability claim against us, if any, is limited to the amount you paid for the App in the last 3 months.',
    ],
  },
  {
    id: 'changes-to-terms',
    heading: '13. Changes to Terms',
    paragraphs: [
      'If we change these Terms, we will update the date above and show the new version in the App. Continued use after change means you accept the new Terms.',
    ],
  },
  {
    id: 'law',
    heading: '14. Law',
    paragraphs: [
      'These Terms are governed by the laws of Zimbabwe. Any dispute will be handled in Harare, Zimbabwe.',
    ],
  },
  {
    id: 'contact',
    heading: '15. Contact',
    paragraphs: [
      'Muso POS Support: Inside App > Settings > Help & Legal > Contact Support.',
    ],
  },
];

export const USER_MANUAL_META = {
  title: 'User Manual - Muso POS',
  documentHeading: 'USER MANUAL - MUSO POS AND STOCK MANAGEMENT APP',
};

export const USER_MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'getting-started',
    title: '1. GETTING STARTED',
    keywords: ['create account', 'sign up', 'login', 'password', 'roles', 'admin', 'cashier', 'reports visibility'],
    lines: [
      '- Create account: Enter Shop Name, Your Name, Phone, Password. Tap Sign Up.',
      '- Login: Enter phone/email + password.',
      '- Roles: Admin sees everything. Cashier sees only POS + what Admin allows in Settings > Reports Visibility.',
    ],
  },
  {
    id: 'pos-sales',
    title: '2. POS SALES - HOW TO SELL',
    keywords: ['pos', 'barcode', 'qty', 'price', 'discount', 'note', 'credit', 'cash', 'ecocash', 'card', 'charge', 'print', 'bluetooth', 'whatsapp'],
    lines: [
      '1. Go to POS. Tap a product or scan barcode.',
      '2. Change Qty with + / - . Change price only if Admin allows.',
      '3. Tap Discount if needed: Choose $ or % - e.g. $1 or 10%. Discount shows on receipt.',
      '4. Tap NOTE if credit / special: E.g. "Credit - Tendai, ID 63-123456, Pay Friday". Note prints on receipt and saves in report.',
      '5. Choose Payment: Cash, EcoCash, Card, Credit.',
      '6. Tap Charge / Complete. Tap Print > Choose Bluetooth Printer or System Printer. Tap WhatsApp to share receipt.',
    ],
  },
  {
    id: 'credit-sales-notes',
    title: '3. CREDIT SALES',
    keywords: ['credit', 'customer', 'pick from contacts', 'note', 'id', 'pay date', 'view balance', 'owes'],
    lines: [
      '- Choose Payment = Credit. Add Customer: Type name or tap Pick from Contacts to get phone number automatically.',
      '- Add Note with ID / Pay Date. This helps you follow up. Go to Customers > View Balance to see who owes you.',
    ],
  },
  {
    id: 'discounts',
    title: '4. DISCOUNTS',
    keywords: ['discount', 'allow discounts', 'max discount', 'admin approval', '$', '%'],
    lines: [
      '- Admin: Settings > Allow Discounts ON/OFF, Set Max Discount.',
      '- Cashier: On POS, tap Discount, type amount, choose $ or %. If above max, it will ask for Admin approval.',
    ],
  },
  {
    id: 'expenses-approvals',
    title: '5. EXPENSES & APPROVALS',
    keywords: ['expenses', 'new expense', 'rent', 'transport', 'airtime', 'photo', 'submit for approval', 'pending', 'approve', 'reject'],
    lines: [
      '- Cashier: Expenses > New Expense. Enter Amount, Category (Rent, Transport, Airtime), Note, Attach photo if needed. Tap Submit for Approval.',
      '- Admin: Expenses > Pending. Tap Approve or Reject. Approved expenses show in Expenses Report. Rejected show reason.',
    ],
  },
  {
    id: 'stock-grv',
    title: '6. STOCK & GRV (Goods Received)',
    keywords: ['stock', 'add product', 'uom', 'pcs', 'kg', 'litre', 'box', 'pack', 'scan label', 'grv', 'supplier', 'stock take'],
    lines: [
      '- Add Product: Stock > Add Product. Enter Name, Department, UoM (Pcs, Kg, Litre, Box, Pack), Buying Price, Selling Price, Barcode. Tap Scan Label to auto-fill from photo, or type manually.',
      '- Receive Stock: Stock > GRV > New GRV. Choose Supplier, Add Products, Enter Qty Received, Save. Stock increases automatically.',
      '- Stock Take: Stock > Stock Take. Count physical stock, enter, Save to adjust.',
    ],
  },
  {
    id: 'customers-suppliers',
    title: '7. CUSTOMERS & SUPPLIERS',
    keywords: ['customers', 'suppliers', 'pick from contacts', 'balances', 'statements', 'print', 'whatsapp'],
    lines: [
      '- Customers: Add with Name + Phone. Use Pick from Contacts. View Balances, Statements. Tap Statement > Print / WhatsApp.',
      '- Suppliers: Add with Name + Phone. View what you owe supplier.',
    ],
  },
  {
    id: 'reports',
    title: '8. REPORTS',
    keywords: ['reports hub', 'sales', 'stock', 'profit', 'expenses', 'customer', 'supplier', 'cash flow', 'balance sheet', 'vat', 'reports visibility', 'fixed totals bar'],
    lines: [
      '- Go to Reports Hub. Tabs: Sales, Stock, Profit, Expenses, Customer, Supplier, Cash Flow, Balance Sheet, VAT.',
      '- Use Date From / To, Department, Staff filters.',
      '- If a report is missing, Admin: Settings > Reports Visibility > Turn ON that report.',
      "- Fixed Totals Bar at top always shows Today's Sales, Today's Profit, Stock Value.",
    ],
  },
  {
    id: 'printer-bluetooth',
    title: '9. PRINTER & BLUETOOTH',
    keywords: ['printer', 'bluetooth', '58mm', '80mm', 'thermal printer', 'xp-58bt', 'test print', 'system printer', 'pdf', 'a4'],
    lines: [
      '- Buy 58mm or 80mm Bluetooth thermal printer.',
      '- Settings > Printer Settings > Connect Bluetooth Printer. Allow Bluetooth. Pick your printer (e.g. XP-58BT). Tap Test Print.',
      '- On Print popup: Choose Bluetooth Thermal Printer for small receipt, or System Printer / PDF for A4.',
    ],
  },
  {
    id: 'contacts',
    title: '10. CONTACTS',
    keywords: ['contacts', 'phone number', 'pick from contacts', 'permission'],
    lines: [
      '- Anywhere you see Phone Number, tap Pick from Contacts. Allow permission. Pick person. Number fills automatically. If permission denied, type manually.',
    ],
  },
  {
    id: 'settings-roles',
    title: '11. SETTINGS & ROLES',
    keywords: ['settings', 'roles', 'users', 'cashier', 'pin', 'reports visibility', 'backup', 'export'],
    lines: [
      '- Admin: Settings > Users > Add Cashier, set PIN, set what they can see.',
      '- Settings > Reports Visibility: Turn ON/OFF reports per role.',
      '- Settings > Backup: Export data weekly.',
    ],
  },
  {
    id: 'troubleshooting',
    title: 'TROUBLESHOOTING',
    keywords: ['troubleshooting', 'scan label', '503', 'reports jump back', 'bluetooth printer not found', 'contacts not showing', 'permissions'],
    lines: [
      '- Scan Label shows 503 error: AI is busy. Wait 2 mins, tap Try Again, or type manually.',
      '- Reports jump back to Sales: Refresh app, update to latest version.',
      '- Bluetooth printer not found: Turn printer OFF/ON, turn phone Bluetooth OFF/ON, tap Connect again.',
      '- Contacts not showing: Go to Phone Settings > Apps > Muso POS > Permissions > Allow Contacts.',
    ],
  },
];
