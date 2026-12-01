export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface ManualSection {
  id: string;
  title: string;
  summary: string;
  keywords: string[];
  steps: Array<{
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
  effectiveDate: 'December 1, 2026',
};

export const TERMS_OF_USE_SECTIONS: PolicySection[] = [
  {
    id: 'acceptance',
    heading: '1. Acceptance of Terms',
    paragraphs: [
      'By creating a shop account, joining an existing Shop Code, or using Muso POS & Stock Management ("the App"), you agree to these Terms of Use and our Privacy Policy.',
    ],
  },
  {
    id: 'business-responsibility',
    heading: '2. Shop Data, Pricing & Backups',
    paragraphs: [
      'You are responsible for maintaining accurate product prices, cost prices, tax/VAT settings, staff PIN confidentiality, and periodic backups of your shop records.',
      'While Muso POS provides offline local persistence and optional Google Cloud synchronization, you should periodically save JSON backups or enable Cloud Sync before resetting or replacing a device.',
    ],
  },
  {
    id: 'roles-approvals',
    heading: '3. Staff Roles, Approvals & Audit Responsibility',
    paragraphs: [
      'Shop Administrators control staff permissions, discount approval PINs, expense approval limits, and negative stock rules. Actions taken by authenticated staff users under their assigned PINs remain the responsibility of the shop owner.',
    ],
  },
  {
    id: 'subscriptions',
    heading: '4. Free Trial & Paid Plans',
    paragraphs: [
      'New shops begin with a 30-day free trial. Continued access to full POS and inventory features after the trial period requires an active plan. Export, backup, and read access to existing reports remain available.',
    ],
  },
  {
    id: 'contact',
    heading: '5. Support & Governing Contact',
    paragraphs: [
      'For support, billing questions, or account inquiries, contact matamuso@gmail.com.',
    ],
  },
];

export const USER_MANUAL_META = {
  title: 'User Manual - Muso POS',
  subtitle: 'Complete guide for POS Selling, Stock & GRV, Expenses, Reports, Bluetooth Printing & Multi-Device Sync',
};

export const USER_MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    summary: 'Create your shop, get your unique Shop Code, sign in with Staff PINs, or link another phone.',
    keywords: ['setup', 'signup', 'create shop', 'shop code', 'join', 'login', 'pin', 'forgot pin', 'offline', 'sync'],
    steps: [
      {
        title: 'Create a New Shop',
        body: 'Open the app, tap Create New Shop, enter your Shop Name, Admin Name, Phone Number, a 4-digit PIN, and a Security Question answer. A unique Shop Code (such as MBAR-8220 or SHOP-4K8M29) is automatically created for your business.',
      },
      {
        title: 'Staff PIN Login (Offline-Ready)',
        body: 'Once set up, staff sign in quickly using their phone/username and 4-digit PIN—even with zero internet connection. Tap Forgot PIN on the login screen to reset an Admin PIN using your Shop Name and Security Answer.',
      },
      {
        title: 'Link Another Device (Multi-Device Sync)',
        body: 'On Device 1, open Settings > Shop Profile, connect Google Cloud Sync, and copy your Shop Code. On Device 2, open Join Existing Shop, sign in with Google Cloud, enter the Shop Code and Admin PIN to sync live within your shop only.',
      },
    ],
  },
  {
    id: 'pos-sales',
    title: 'POS Sales',
    summary: 'Search products, scan barcodes, choose selling units, accept multi-currency payments, and issue receipts.',
    keywords: ['pos', 'sell', 'cart', 'barcode', 'scanner', 'uom', 'currency', 'usd', 'zig', 'zar', 'split payment', 'receipt', 'pay'],
    steps: [
      {
        title: 'Adding Products to Cart',
        body: 'Type a product name, SKU, or barcode—or tap the Camera icon to scan a barcode. If a product has multiple selling units (e.g., Single vs Pack/Case), tap the unit pill directly on the cart row to switch.',
      },
      {
        title: 'Multi-Currency & Split Payments',
        body: 'Switch between USD, ZiG, ZAR, and BWP at the top right of POS Register. Choose Cash, EcoCash, Card, Bank Transfer, or Credit, or enter a partial tender and tap + Split to combine multiple payment methods.',
      },
      {
        title: 'Fixed Totals Bar & Checkout',
        body: 'The bottom bar always stays visible as you scroll, showing Subtotal, Discount, VAT, Total, Note button, and PAY. Completing a sale opens the Receipt popup to print, save PDF, or share.',
      },
    ],
  },
  {
    id: 'credit-sales-notes',
    title: 'Credit Sales & Notes',
    summary: 'Record credit sales safely with required pickup notes, customer phone tracking, and debt limits.',
    keywords: ['credit', 'debt', 'customer', 'note', 'remark', 'pickup', 'on account', 'limit', 'deposit', 'phone'],
    steps: [
      {
        title: 'Credit Sale Requirements',
        body: 'Select a registered Customer (Walk-in cannot buy on Credit) and select Credit as the payment method. Enter the Customer Phone (or tap Pick from Contacts) and fill in the required Sale Note / Remark (e.g., who picked up the goods and due date).',
      },
      {
        title: 'Advance Deposits & Note Editing',
        body: 'If the selected customer has an Advance Deposit, tick Apply Advance Deposit to reduce their balance due. Administrators can also edit or add a Sale Note later inside Receipt Details.',
      },
    ],
  },
  {
    id: 'discounts',
    title: 'Discounts',
    summary: 'Apply $ amount or % percentage discounts per line item or on the entire sale with Approver PIN control.',
    keywords: ['discount', 'percent', 'dollar', 'approval', 'pin', 'held sale', 'promo', 'promotion'],
    steps: [
      {
        title: 'Per-Line & Total Discounts ($ or %)',
        body: 'Toggle between [%] and [$] on any cart line item or on Total Discount in both POS and Purchase Orders. Percentage discounts must be 0–100%, and dollar discounts cannot exceed the line or subtotal amount.',
      },
      {
        title: 'Remembered Preference & Approval PIN',
        body: 'Your last chosen discount mode ($ or %) is remembered for the next sale, while still letting you override individual lines. When a manual discount is applied at POS, the sale is placed on "Waiting Discount Approval" until a user with Approve Promotions/Discounts enters their 4-digit PIN.',
      },
    ],
  },
  {
    id: 'expenses-approvals',
    title: 'Expenses & Approvals',
    summary: 'Submit expense requests, configure approval rules, and approve, reject, or void expenses with audit notes.',
    keywords: ['expense', 'approval', 'approver', 'pending', 'reject', 'void', 'code', 'petty cash', 'receipt'],
    steps: [
      {
        title: 'Submitting an Expense Request',
        body: 'Go to Expenses > + New Expense, select or type an Expense Code (e.g., EXP-001 Transport), enter the Amount, Payee, Payment Method, optional receipt attachment, and submit.',
      },
      {
        title: 'Approval Rules & Approvers',
        body: 'In Settings > Users & Roles, Admins assign Expense Approvers and choose whether ALL expenses require approval or only expenses above a set USD limit (e.g., over $20).',
      },
      {
        title: 'Approve, Reject, or Void',
        body: 'Approvers review pending items in the Pending Approvals queue and tap Approve or Reject (with mandatory reason). Approved expenses cannot be silently deleted—only Admin/Approvers can Void them with a reason, automatically excluding them from Cash Flow and Profit reports.',
      },
    ],
  },
  {
    id: 'stock-grv',
    title: 'Stock & GRV',
    summary: 'Add products with fast uncontrolled inputs or Scan Label AI, manage UoM & negative stock, and post GRVs.',
    keywords: ['stock', 'product', 'inventory', 'grv', 'receive stock', 'scan label', 'markup', 'gross profit', 'negative stock', 'po', 'order'],
    steps: [
      {
        title: 'Adding Products & Scan Label AI',
        body: 'In Products & Stock, tap + Add Product. You can take a photo with Scan Label to auto-fill product fields, or type manually. If AI is busy, tap Try Again or Enter Manually—your entered Department, UoM, and Supplier stay intact.',
      },
      {
        title: 'Units of Measure (UoM) & Negative Stock',
        body: 'Choose Pcs, Kgs, Litres, or a Custom Unit. Weight/volume units allow decimals like 0.5 or 1.25. Enable Allow Negative Stock per product (or shop-wide in Settings) when you need to sell before stock is entered.',
      },
      {
        title: 'Receiving Stock (GRV) & Markup',
        body: 'On Receive Stock (GRV), load from a Purchase Order or add lines manually, adjust Pack Cost, Markup %, or Selling Price, and watch Total Cost and Total Gross Profit % stay fixed at the bottom bar before tapping POST.',
      },
    ],
  },
  {
    id: 'customers-suppliers',
    title: 'Customers & Suppliers',
    summary: 'Manage balances, record payments/deposits, and run printable PDF/WhatsApp Customer & Supplier Statements.',
    keywords: ['customer', 'supplier', 'statement', 'opening balance', 'closing balance', 'debt', 'payment', 'whatsapp'],
    steps: [
      {
        title: 'Directory & Payments',
        body: 'Open Customers & Suppliers to add profiles, edit contact details, view credit debt owed, record Customer Debt Payments / Advance Deposits, or reconcile Supplier Debt.',
      },
      {
        title: 'Customer & Supplier Statements',
        body: 'Open any Customer or Supplier and tap View Statement. Filter by Start Date, End Date, or switch person to review Opening Balance, Invoices/GRVs, Payments, Credits, Running Balance, and Closing Balance, then Print, Download PDF, or Share on WhatsApp.',
      },
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    summary: 'Control which reports appear on Reports Hub and export Sales, Stock, Profit, VAT, Cash Flow & Balance Sheet.',
    keywords: ['report', 'sales report', 'stock report', 'profit', 'balance sheet', 'cash flow', 'vat', 'visibility', 'choose reports', 'excel', 'pdf', 'csv'],
    steps: [
      {
        title: 'Reports Visibility Settings',
        body: 'By default, Reports Hub hides unused reports to stay clean. Open Settings > Reports Visibility (Choose Reports), search or toggle ON the reports you need (or tap Select All), and only enabled reports will appear as tabs in Reports Hub.',
      },
      {
        title: 'Switching & Exporting Reports',
        body: 'Tap any enabled tab (Sales, Stock, Profit, Expenses, VAT, Cash Flow, Balance Sheet, Customer/Supplier Statements) and filter by date or department. Export cleanly to PDF, Excel (.xlsx), CSV, Print, or Share.',
      },
    ],
  },
  {
    id: 'printer-bluetooth',
    title: 'Printer & Bluetooth',
    summary: 'Use Print Options popup, connect 58mm/80mm Bluetooth thermal ESC/POS printers, or fall back to System Print/PDF.',
    keywords: ['print', 'printer', 'bluetooth', 'thermal', '58mm', '80mm', 'esc/pos', 'pdf', 'test print', 'cut', 'xp-58bt'],
    steps: [
      {
        title: 'Print Options & Remembered Choice',
        body: 'Tapping Print opens "How do you want to print?" with System Printer / PDF, Bluetooth Thermal Printer, and Select Printer. Your last choice is remembered as "Print via [...] ▼"—tap the main button to print right away or tap the arrow (▼) to switch.',
      },
      {
        title: 'Connecting a Bluetooth Thermal Printer',
        body: 'Open Settings > Printer, choose 58mm or 80mm paper width, tap Connect Bluetooth Printer, and pick your printer (such as XP-58BT or MTP-2). Its name and ID are saved locally for automatic reconnection next time, and you can verify output with Test Print.',
      },
      {
        title: 'Fallback Safety',
        body: 'If Bluetooth is unsupported on the device (e.g., iPhone Safari/desktop) or disconnects mid-print, Muso POS offers an immediate one-tap switch to System Printer / Save as PDF so sales are never blocked.',
      },
    ],
  },
  {
    id: 'contacts',
    title: 'Contacts',
    summary: 'Pick phone numbers directly from device contacts across Customers, Suppliers, Staff, and POS Credit Sales.',
    keywords: ['contact', 'phone', 'number', 'pick from contacts', 'tendai', 'manual fallback'],
    steps: [
      {
        title: 'Using Pick from Contacts',
        body: 'Tap [Pick from Contacts] next to any phone field in Add/Edit Customer, Add/Edit Supplier, Users/Staff, POS Quick Add Customer, or POS Credit Sale. Permission is only asked when you tap the button.',
      },
      {
        title: 'Multiple Numbers & Name Safety',
        body: 'If a contact has several phone numbers, a selector lets you pick the right one. Selected numbers are formatted cleanly, empty Name fields are auto-filled, and already-typed names are never overwritten. Manual typing always works if Contacts are unavailable.',
      },
    ],
  },
  {
    id: 'settings-roles',
    title: 'Settings & Roles',
    summary: 'Manage Shop Profile, Printer, Departments, Reports Visibility, Staff Roles, PINs, Backups, and Help & Legal.',
    keywords: ['settings', 'role', 'admin', 'manager', 'cashier', 'stock clerk', 'permission', 'backup', 'restore', 'privacy', 'terms'],
    steps: [
      {
        title: 'Staff Users & Permissions',
        body: 'In Settings > Users, create staff accounts with roles (Admin, Manager, Cashier, Stock Clerk) and fine-grained permissions for Approving Discounts, Submitting Expenses, and Approving Expenses.',
      },
      {
        title: 'Backups, Legal & Support',
        body: 'Use Settings > Backup to export or restore JSON shop backups or sync with Google Cloud. Open Settings > Help & Legal anytime to read the Privacy Policy, User Manual, or Terms of Use.',
      },
    ],
  },
];
