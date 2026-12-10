import { Book, Journal, LibraryDatabase, MemberNavPage, Thesis } from '../types/library';
import {
  computeLoanFine,
  computeLoanOverdueDays,
  diffDays,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  MAX_LOAN_RENEWALS,
  todayISO,
} from './libraryHelpers';

export interface HelpDeskAction {
  label: string;
  page: MemberNavPage;
}

export interface HelpDeskAnswer {
  text: string;
  actions: HelpDeskAction[];
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'i', 'me', 'my', 'mine', 'we', 'our', 'you', 'your', 'do', 'does', 'did',
  'have', 'has', 'had', 'can', 'could', 'would', 'should', 'will', 'shall',
  'what', 'which', 'who', 'whom', 'when', 'where', 'why', 'how', 'tell',
  'show', 'give', 'list', 'find', 'search', 'check', 'get', 'about', 'for',
  'from', 'with', 'in', 'on', 'at', 'to', 'of', 'by', 'and', 'or', 'not',
  'any', 'all', 'some', 'many', 'much', 'now', 'right', 'currently', 'please',
  'book', 'books', 'library', 'catalog', 'catalogue', 'available', 'copy',
  'copies', 'borrow', 'borrowed', 'borrowing', 'loan', 'loans', 'rule', 'rules',
  'fine', 'fines', 'due', 'dues', 'overdue', 'hold', 'holds', 'reserve',
  'saved', 'wishlist', 'history', 'journal', 'journals', 'thesis', 'theses',
  'amar', 'ami', 'ki', 'kono', 'kon', 'boi', 'boier', 'ache', 'achhe', 'ase',
  'koto', 'kivabe', 'kibhabe', 'ar', 'aar', 'ebong', 'o', 'er', 'ta', 'ti',
  'gulo', 'sob', 'shob', 'niyom', 'bepare', 'jante', 'chai', 'bolun', 'bolo',
  'kora', 'hoyeche', 'hoiche', 'korbo', 'korte', 'pari', 'parbo', 'ekhon',
  'আমার', 'আমি', 'কি', 'কী', 'কোন', 'কোনো', 'বই', 'আছে', 'কত', 'কিভাবে', 'কীভাবে',
  'আর', 'এবং', 'এর', 'সব', 'নিয়ম', 'নিয়ম', 'ব্যাপারে', 'জানতে', 'চাই', 'বলুন',
  'বর্তমানে', 'করা', 'হয়েছে', 'হয়েছে', 'করব', 'করবো', 'পারি', 'এখন', 'বইগুলো',
]);

function detectBangla(query: string): boolean {
  if (/[\u0980-\u09FF]/.test(query)) return true;
  const q = query.toLowerCase();
  const banglishHints = [
    /\bamar\b/, /\bami\b/, /\bboi\b/, /\bache\b/, /\bachhe\b/, /\bkivabe\b/,
    /\bkibhabe\b/, /\bniyom\b/, /\bkoto\b/, /\bkon\b/, /\bjorimana\b/,
    /\bbaki\b/, /\bferot\b/, /\bhoiche\b/, /\bhoyeche\b/, /\bkorbo\b/,
    /\bki\s+ki\b/, /\bjante\b/, /\bsob\b/, /\bshob\b/, /\bbortomane\b/,
    /\bparbo\b/, /\blagbe\b/, /\bkobe\b/, /\bdekhao\b/,
  ];
  return banglishHints.some((rx) => rx.test(q));
}

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((rx) => rx.test(text));
}

function dedupeActions(actions: HelpDeskAction[]): HelpDeskAction[] {
  const seen = new Set<MemberNavPage>();
  return actions.filter((a) => {
    if (seen.has(a.page)) return false;
    seen.add(a.page);
    return true;
  });
}

function extractSearchTerms(query: string): string[] {
  const cleaned = query
    .toLowerCase()
    .replace(/[?!.,;:"'()[\]{}]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return Array.from(new Set(cleaned));
}

function findCatalogMatches(
  query: string,
  db: LibraryDatabase
): { books: Book[]; journals: Journal[]; theses: Thesis[]; matchedCategoryNames: string[] } {
  const qLower = query.toLowerCase().trim();
  const terms = extractSearchTerms(query);
  const categoryMap = new Map(db.categories.map((c) => [c.id, c.name]));

  const matchedCategoryNames = db.categories
    .filter((c) => {
      const name = c.name.toLowerCase();
      return qLower.includes(name) || terms.some((t) => t.length >= 3 && name.includes(t));
    })
    .map((c) => c.name);

  if (terms.length === 0 && matchedCategoryNames.length === 0) {
    return { books: [], journals: [], theses: [], matchedCategoryNames: [] };
  }

  const scoreItem = (fields: string[]): number => {
    const joined = fields.join(' ').toLowerCase();
    let score = 0;
    for (const field of fields) {
      const f = field.toLowerCase();
      if (f.length >= 3 && qLower.includes(f)) {
        score += 5;
      }
    }
    for (const term of terms) {
      if (joined.includes(term)) {
        score += term.length >= 4 ? 2 : 1;
      }
    }
    return score;
  };

  const books = db.books
    .map((b) => ({
      item: b,
      score: scoreItem([
        b.title,
        b.author,
        b.isbn,
        b.shelfNumber,
        b.publisher,
        categoryMap.get(b.categoryId) ?? '',
      ]),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const journals = db.journals
    .map((j) => ({
      item: j,
      score: scoreItem([
        j.title,
        j.author,
        j.publisher,
        categoryMap.get(j.categoryId) ?? '',
      ]),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  const theses = db.theses
    .map((t) => ({
      item: t,
      score: scoreItem([t.title, t.researcher, t.supervisor, t.department, t.subCategory]),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);

  return { books, journals, theses, matchedCategoryNames };
}

export function answerMemberHelpDeskQuery(
  rawQuery: string,
  db: LibraryDatabase,
  memberId: string
): HelpDeskAnswer {
  const query = rawQuery.trim();
  const q = query.toLowerCase();
  const isBn = detectBangla(query);
  const today = todayISO();

  const member = db.members.find((m) => m.id === memberId);
  const bookMap = new Map(db.books.map((b) => [b.id, b]));
  const categoryMap = new Map(db.categories.map((c) => [c.id, c.name]));

  const myLoans = db.loans.filter((l) => l.memberId === memberId);
  const activeBorrowed = myLoans.filter((l) => l.status === 'Issued');
  const returnedLoans = myLoans.filter((l) => l.status === 'Returned');
  const overdueLoans = activeBorrowed.filter((l) => isLoanOverdue(l, today));
  const unpaidFinalized = returnedLoans.filter((l) => !l.finePaid && l.fineAmount > 0);
  const myReservations = (db.reservations ?? []).filter((r) => r.memberId === memberId);
  const activeReservations = myReservations.filter((r) => r.status === 'Active');
  const myPayments = db.payments.filter((p) => p.memberId === memberId);
  const savedBookIds = db.wishlist?.[memberId] ?? [];
  const savedBooks = savedBookIds
    .map((id) => bookMap.get(id))
    .filter((b): b is Book => Boolean(b));
  const myUnreadNotifications = db.notifications.filter(
    (n) => !n.read && n.targetRole !== 'admin' && (!n.memberId || n.memberId === memberId)
  );

  const currency = db.settings.currencySymbol;
  const remainingQuota = Math.max(0, db.settings.maxBooksPerMember - activeBorrowed.length);
  const totalAccruingFine = overdueLoans.reduce(
    (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
    0
  );
  const totalUnpaidFinalized = unpaidFinalized.reduce((sum, l) => sum + l.fineAmount, 0);
  const totalOutstanding = totalAccruingFine + totalUnpaidFinalized;
  const totalPaid = myPayments
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + p.amount, 0);

  // Privacy guard for admin-only or other-member info
  if (
    hasAny(q, [
      /\badmin\s*(password|panel|login|account|credential)/,
      /\bother\s*member/,
      /\ball\s*members?\b/,
      /\bmember\s*password/,
      /অন্য\s*মেম্বার/,
      /অ্যাডমিন\s*পাসওয়ার্ড/,
    ])
  ) {
    return {
      text: isBn
        ? `নিরাপত্তার কারণে **Member Help Desk** শুধুমাত্র আপনার নিজের অ্যাকাউন্টের তথ্য এবং **${db.settings.libraryName}** এর পাবলিক ক্যাটালগ দেখাতে পারে। অন্য মেম্বার বা অ্যাডমিন-সংক্রান্ত তথ্য এখানে পাওয়া যাবে না। পাসওয়ার্ড বা প্রোফাইল আপডেটের জন্য লাইব্রেরি ডেস্কে (${db.settings.contactEmail}) যোগাযোগ করুন।`
        : `For privacy and security, the **Member Help Desk** can only access your own account records and the public **${db.settings.libraryName}** catalog. Other members' records and administrator details are restricted. For account or password help, please contact the library desk at **${db.settings.contactEmail}**.`,
      actions: [{ label: 'Member Profile', page: 'profile' }],
    };
  }

  // Intent Detection (supports multi-intent queries!)
  const wantsRules = hasAny(q, [
    /\brule/, /\bpolicy\b/, /\bhow\s+(to|do\s+i|can\s+i)\b/, /\bprocess\b/, /\bstep/,
    /\blimit\b/, /\bquota\b/, /\bduration\b/, /\brenew/, /\bextend\b/, /\breturn\s+a?\s*book/,
    /\bniyom\b/, /\bkivabe\b/, /\bkibhabe\b/, /\bkorbo\b/, /\bkorte\s+hobe\b/,
    /নিয়ম/, /নিয়ম/, /কিভাবে/, /কীভাবে/, /কত\s*দিন/, /কয়টা\s*বই/,
  ]);

  const wantsBorrowed = hasAny(q, [
    /\bcurrently\s+(have\s+)?borrow/, /\bmy\s+borrow/, /\bborrowed\s+book/, /\bactive\s+loan/,
    /\bwhen\s+are\s+they\s+due/, /\bdue\s+date/, /\bwhat\s+books?\s+(do\s+i|have\s+i)/,
    /\bki\s+ki\s+boi\s+borrow/, /\bkon\s+boi\s+borrow/, /\bamar\s+.*boi/, /\bniyechi\b/,
    /\bneya\s+ache\b/, /\bborrow\s+kora\b/, /\bmy\s+loans?\b/, /\bborrowed\b/,
    /কোন\s*বই\s*borrow/, /ধার\s*নেওয়া/, /ধার\s*নেওয়া/, /আমার\s*বই/, /বর্তমানে\s*কোন\s*বই/,
  ]);

  const wantsFines = hasAny(q, [
    /\bfine/, /\boverdue\b/, /\bdues?\b/, /\bunpaid\b/, /\bpay\b/, /\bpayment/,
    /\bpenalty\b/, /\bcharge/, /\breceipt/, /\bjorimana\b/, /\bbaki\b/, /\btaka\b/,
    /জরিমানা/, /বকেয়া/, /বকেয়া/, /পেমেন্ট/, /ওভারডিউ/,
  ]);

  const wantsHolds = hasAny(q, [
    /\bhold/, /\breserv/, /\bwaitlist\b/, /\bqueue\b/, /হোল্ড/, /রিজার্ভ/, /বুকিং/,
  ]);

  const wantsSaved = hasAny(q, [
    /\bsaved\b/, /\bwishlist\b/, /\bbookmark/, /\breading\s+list\b/, /\bfavorite/,
    /সেভ/, /রিডিং\s*লিস্ট/,
  ]);

  const wantsHistory = hasAny(q, [
    /\bhistory\b/, /\bpast\b/, /\breturned\b/, /\bprevious\b/, /\bager\b/, /\bferot\b/,
    /ইতিহাস/, /ফেরত/, /আগের/,
  ]);

  const wantsAvailableCatalog = hasAny(q, [
    /\bavailable\b/, /\bcatalog/, /\ball\s+books?\b/, /\bwhich\s+books?\b/,
    /\bwhat\s+books?\s+are\b/, /\bcategor/, /\bshelf\b/, /\bstock\b/,
    /\bsob\s+boi\b/, /\bshob\s+boi\b/, /\bki\s+ki\s+boi\s+ache\b/, /\bkon\s+boi\s+available\b/,
    /কোন\s*বই\s*আছে/, /ক্যাটালগ/, /অ্যাভেইলেবল/, /সব\s*বই/,
  ]);

  const wantsJournals = hasAny(q, [/\bjournal/, /\bmagazine/, /জার্নাল/]);
  const wantsTheses = hasAny(q, [/\bthes[ei]s\b/, /\bresearch\b/, /\bsupervisor\b/, /থিসিস/, /গবেষণা/]);

  const wantsNotifications = hasAny(q, [
    /\bnotification/, /\balert/, /\bnotice/, /\breminder/, /\bunread\b/, /নোটিশ/, /নোটিফিকেশন/,
  ]);

  const wantsProfileOrContact = hasAny(q, [
    /\bprofile\b/, /\bmy\s+account\b/, /\bmember\s*(id|code|card)\b/, /\bcontact\b/,
    /\bphone\b/, /\bemail\b/, /\baddress\b/, /\blocation\b/, /\blibrary\s+info\b/,
    /\bhours?\b/, /\bopen\b/, /\bclose\b/, /\btime\b/, /\bwebsite\b/, /\bportal\b/,
    /\blibrarian\b/, /\bstaff\b/, /\boffice\b/,
    /প্রোফাইল/, /যোগাযোগ/, /ঠিকানা/, /কার্ড/, /সময়/, /সময়/, /কখন\s*খোলা/, /ওয়েবসাইট/,
  ]);

  const wantsSummary = hasAny(q, [
    /^(hi|hello|hey|assalamu|salam|hlw|yo)\b/,
    /\bsummary\b/, /\boverview\b/, /\bstatus\b/, /\bdashboard\b/, /\bhelp\b/,
    /\bki\s+korte\s+paro\b/, /হ্যালো/, /সালাম/, /সাহায্য/,
  ]);

  const catalogMatches = findCatalogMatches(query, db);
  const hasSpecificCatalogMatches =
    catalogMatches.books.length > 0 ||
    catalogMatches.journals.length > 0 ||
    catalogMatches.theses.length > 0;

  const sections: string[] = [];
  const actions: HelpDeskAction[] = [];

  // 1. Currently Borrowed Books
  if (wantsBorrowed) {
    actions.push({ label: 'Borrowed Books', page: 'borrowed' });
    if (activeBorrowed.length === 0) {
      sections.push(
        isBn
          ? `**আপনার বর্তমানে Borrow করা বই (0 / ${db.settings.maxBooksPerMember}):**\nবর্তমানে আপনার অ্যাকাউন্টে কোনো বই borrow করা নেই। আপনি আরও **${remainingQuota}টি বই** borrow করতে পারবেন।`
          : `**Currently Borrowed Books (0 / ${db.settings.maxBooksPerMember}):**\nYou have no active borrowed books right now. You can borrow up to **${remainingQuota} book(s)** from the Library Catalog.`
      );
    } else {
      const lines = activeBorrowed.map((loan) => {
        const book = bookMap.get(loan.bookId);
        const overdueDays = computeLoanOverdueDays(loan, today);
        const daysLeft = diffDays(today, loan.expectedReturnDate);
        const renewed = loan.renewedCount ?? 0;
        const canRenew = overdueDays === 0 && renewed < MAX_LOAN_RENEWALS;
        const fine = computeLoanFine(loan, db.settings.fineRatePerDay, today);

        if (isBn) {
          const statusNote =
            overdueDays > 0
              ? `**${overdueDays} দিন Overdue** (চলমান জরিমানা: ${formatCurrency(fine, currency)})`
              : daysLeft === 0
              ? `আজই ফেরতের শেষ দিন`
              : `${daysLeft} দিন বাকি`;
          const renewNote = canRenew
            ? `Renew করা যাবে (${renewed}/${MAX_LOAN_RENEWALS} ব্যবহৃত)`
            : overdueDays > 0
            ? `Overdue থাকায় Renew করা যাবে না`
            : `সর্বোচ্চ Renew সীমা শেষ (${renewed}/${MAX_LOAN_RENEWALS})`;
          return `- **${book?.title ?? 'Unknown Book'}** (${book?.author ?? '—'}) — Shelf: **${book?.shelfNumber ?? '—'}** | Issue: ${formatDate(loan.issueDate)} | Due: **${formatDate(loan.expectedReturnDate)}** (${statusNote}) | ${renewNote}`;
        }

        const statusNote =
          overdueDays > 0
            ? `**Overdue by ${overdueDays} day(s)** (Accruing fine: ${formatCurrency(fine, currency)})`
            : daysLeft === 0
            ? `Due **today**`
            : `${daysLeft} day(s) remaining`;
        const renewNote = canRenew
          ? `Eligible to renew (${renewed}/${MAX_LOAN_RENEWALS} used)`
          : overdueDays > 0
          ? `Not eligible to renew (overdue)`
          : `Max renewals reached (${renewed}/${MAX_LOAN_RENEWALS})`;
        return `- **${book?.title ?? 'Unknown Book'}** by ${book?.author ?? '—'} — Shelf **${book?.shelfNumber ?? '—'}** | Issued: ${formatDate(loan.issueDate)} | Due: **${formatDate(loan.expectedReturnDate)}** (${statusNote}) | ${renewNote}`;
      });

      sections.push(
        isBn
          ? `**আপনার বর্তমানে Borrow করা বই (${activeBorrowed.length} / ${db.settings.maxBooksPerMember}):**\n${lines.join('\n')}\nবাকি Borrowing Quota: **${remainingQuota}টি বই**।`
          : `**Your Currently Borrowed Books (${activeBorrowed.length} / ${db.settings.maxBooksPerMember}):**\n${lines.join('\n')}\nRemaining borrowing quota: **${remainingQuota} slot(s)**.`
      );
    }
  }

  // 2. Overdue Books, Fines & Payments
  if (wantsFines) {
    actions.push({ label: 'Dues & Payments', page: 'dues-payments' });
    const fineLines: string[] = [];

    if (overdueLoans.length === 0 && unpaidFinalized.length === 0) {
      fineLines.push(
        isBn
          ? `আপনার বর্তমানে কোনো Overdue বই বা বকেয়া জরিমানা নেই (**${formatCurrency(0, currency)}**)।`
          : `Great news — you have **no overdue books** and **${formatCurrency(0, currency)}** in outstanding fines.`
      );
    } else {
      if (overdueLoans.length > 0) {
        fineLines.push(
          isBn
            ? `**Overdue বইসমূহ (${overdueLoans.length}টি):**`
            : `**Overdue Active Loans (${overdueLoans.length}):**`
        );
        for (const loan of overdueLoans) {
          const book = bookMap.get(loan.bookId);
          const days = computeLoanOverdueDays(loan, today);
          const fine = computeLoanFine(loan, db.settings.fineRatePerDay, today);
          fineLines.push(
            `- **${book?.title ?? 'Unknown Book'}** — Due: ${formatDate(loan.expectedReturnDate)} | **${days} day(s) overdue** | Accruing Fine: **${formatCurrency(fine, currency)}**`
          );
        }
      }
      if (unpaidFinalized.length > 0) {
        fineLines.push(
          isBn
            ? `**ফেরত দেওয়া বইয়ের অপরিশোধিত জরিমানা (${unpaidFinalized.length}টি):**`
            : `**Unpaid Finalized Fines (${unpaidFinalized.length}):**`
        );
        for (const loan of unpaidFinalized) {
          const book = bookMap.get(loan.bookId);
          fineLines.push(
            `- **${book?.title ?? 'Unknown Book'}** (Returned ${formatDate(loan.actualReturnDate)}) — Unpaid Fine: **${formatCurrency(loan.fineAmount, currency)}**`
          );
        }
      }
      fineLines.push(
        isBn
          ? `মোট বকেয়া: **${formatCurrency(totalOutstanding, currency)}** (প্রতিদিন জরিমানার হার: ${formatCurrency(db.settings.fineRatePerDay, currency)}/দিন)। পরিশোধ করতে **Dues & Payments** পেজে যান।`
          : `Total outstanding dues: **${formatCurrency(totalOutstanding, currency)}** (late fine rate: ${formatCurrency(db.settings.fineRatePerDay, currency)}/day). You can pay finalized fines from **Dues & Payments**.`
      );
    }

    if (myPayments.length > 0) {
      fineLines.push(
        isBn
          ? `মোট পরিশোধিত জরিমানা: **${formatCurrency(totalPaid, currency)}** (${myPayments.length}টি পেমেন্ট রেকর্ড)।`
          : `Total fines paid to date: **${formatCurrency(totalPaid, currency)}** across ${myPayments.length} payment record(s).`
      );
    }

    sections.push(
      isBn
        ? `**জরিমানা ও পেমেন্টের তথ্য:**\n${fineLines.join('\n')}`
        : `**Overdue & Fines Summary:**\n${fineLines.join('\n')}`
    );
  }

  // 3. Active Holds / Reservations
  if (wantsHolds && !(wantsRules && !hasAny(q, [/\bmy\s+hold/, /\bmy\s+reserv/, /\bwhat.*hold/, /\bactive\s+hold/, /আমার.*হোল্ড/]))) {
    actions.push({ label: 'Borrowed Books', page: 'borrowed' });
    if (activeReservations.length === 0) {
      sections.push(
        isBn
          ? `**আপনার Active Book Holds (0):**\nবর্তমানে আপনার কোনো active hold/reservation নেই। কোনো বইয়ের কপি শেষ থাকলে **Library Catalog** থেকে **Place Hold** করতে পারবেন।`
          : `**Your Active Book Holds (0):**\nYou do not have any active book holds right now. When a book has 0 available copies, you can reserve it via **Place Hold** in the Library Catalog.`
      );
    } else {
      const holdLines = activeReservations.map((res) => {
        const book = bookMap.get(res.bookId);
        const ready = (book?.availableCopies ?? 0) > 0;
        return `- **${book?.title ?? 'Unknown Book'}** (Shelf ${book?.shelfNumber ?? '—'}) — Requested: ${formatDate(res.requestedAt)} | Status: **${ready ? 'Copy Ready to Borrow' : 'Waiting for Copy'}**`;
      });
      sections.push(
        isBn
          ? `**আপনার Active Book Holds (${activeReservations.length}টি):**\n${holdLines.join('\n')}`
          : `**Your Active Book Holds (${activeReservations.length}):**\n${holdLines.join('\n')}`
      );
    }
  }

  // 4. Saved Reading List / Wishlist
  if (wantsSaved) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    if (savedBooks.length === 0) {
      sections.push(
        isBn
          ? `**Saved Reading List (0):**\nআপনার Saved Reading List বর্তমানে খালি। **Library Catalog**-এ যেকোনো বইয়ের বুকমার্ক আইকনে ক্লিক করে সেভ করতে পারবেন।`
          : `**Saved Reading List (0):**\nYour Saved Reading List is currently empty. Click the bookmark button on any book in **Library Catalog** to save it for later.`
      );
    } else {
      const savedLines = savedBooks.map(
        (b) =>
          `- **${b.title}** by ${b.author} — Shelf **${b.shelfNumber}** | **${b.availableCopies}/${b.totalCopies}** copies available`
      );
      sections.push(
        isBn
          ? `**আপনার Saved Reading List (${savedBooks.length}টি বই):**\n${savedLines.join('\n')}`
          : `**Your Saved Reading List (${savedBooks.length} book(s)):**\n${savedLines.join('\n')}`
      );
    }
  }

  // 5. Borrowing History
  if (wantsHistory) {
    actions.push({ label: 'Borrowing History', page: 'history' });
    if (returnedLoans.length === 0) {
      sections.push(
        isBn
          ? `**Borrowing History (0):**\nএখনো কোনো বই ফেরত দেওয়ার রেকর্ড নেই।`
          : `**Borrowing History (0):**\nYou have no returned book records in your history yet.`
      );
    } else {
      const histLines = returnedLoans.slice(0, 8).map((loan) => {
        const book = bookMap.get(loan.bookId);
        const fineInfo =
          loan.fineAmount > 0
            ? ` | Fine: ${formatCurrency(loan.fineAmount, currency)} (${loan.finePaid ? 'Paid' : 'Unpaid'})`
            : ' | No fine';
        return `- **${book?.title ?? 'Unknown Book'}** — Issued: ${formatDate(loan.issueDate)} | Returned: **${formatDate(loan.actualReturnDate)}**${fineInfo}`;
      });
      sections.push(
        isBn
          ? `**আপনার Borrowing History (মোট ${returnedLoans.length}টি ফেরত দেওয়া বই):**\n${histLines.join('\n')}`
          : `**Your Borrowing History (${returnedLoans.length} returned book(s)):**\n${histLines.join('\n')}`
      );
    }
  }

  // 6. Borrowing Rules & How-To Guide
  if (wantsRules) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    actions.push({ label: 'Borrowed Books', page: 'borrowed' });
    if (isBn) {
      sections.push(
        [
          `**${db.settings.libraryName} — বই Borrow, Renew ও Hold করার নিয়মাবলি:**`,
          `- **ধারের মেয়াদ (Loan Period):** প্রতিটি বই সর্বোচ্চ **${db.settings.borrowingDurationDays} দিন** রাখা যায়।`,
          `- **সর্বোচ্চ বই সীমা (Quota):** একসাথে সর্বোচ্চ **${db.settings.maxBooksPerMember}টি বই** borrow করা যায় (আপনার বাকি আছে **${remainingQuota}টি স্লট**)।`,
          `- **Renew নিয়ম:** সময় শেষ হওয়ার আগেই প্রতিটি বই সর্বোচ্চ **${MAX_LOAN_RENEWALS} বার** (+${db.settings.borrowingDurationDays} দিন করে) Renew করা যায়। Overdue হলে Renew করা যাবে না।`,
          `- **বিলম্ব জরিমানা (Late Fine):** নির্ধারিত তারিখের পর প্রতিদিন **${formatCurrency(db.settings.fineRatePerDay, currency)}** জরিমানা প্রযোজ্য।`,
          `- **কিভাবে Borrow করবেন:** **Library Catalog** পেজে গিয়ে পছন্দের বইয়ের **Borrow** বাটনে ক্লিক করে কনফার্মেশন মডাল কনফার্ম করুন। কপি শেষ থাকলে **Place Hold** করুন।`,
          `- **কিভাবে ফেরত দেবেন:** বইয়ের হার্ড কপি লাইব্রেরি ডেস্কে জমা দিলে অ্যাডমিন সেটি Check-In করে দেবেন।`,
        ].join('\n')
      );
    } else {
      sections.push(
        [
          `**${db.settings.libraryName} — Borrowing, Renewal & Hold Rules:**`,
          `- **Loan Duration:** **${db.settings.borrowingDurationDays} days** per borrowed book.`,
          `- **Borrowing Limit:** Up to **${db.settings.maxBooksPerMember} active books** at a time (you currently have **${remainingQuota} slot(s)** left).`,
          `- **Renewals:** Up to **${MAX_LOAN_RENEWALS} renewals** per loan (+${db.settings.borrowingDurationDays} days each) from **Borrowed Books**, as long as the book is not overdue.`,
          `- **Late Fine Rate:** **${formatCurrency(db.settings.fineRatePerDay, currency)}/day** after the due date.`,
          `- **How to Borrow or Hold:** Open **Library Catalog** → click **Borrow** on an available book (or **Place Hold** if 0 copies are available) and confirm in the warning dialog.`,
          `- **How to Return:** Bring the physical copy to the library circulation desk for librarian check-in.`,
        ].join('\n')
      );
    }
  }

  // 7. Specific Catalog Search Results (Books, Journals, Theses)
  if (hasSpecificCatalogMatches && !wantsSummary) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    const matchLines: string[] = [];

    if (catalogMatches.books.length > 0) {
      matchLines.push(
        isBn
          ? `**ক্যাটালগে পাওয়া বই (${catalogMatches.books.length}টি):**`
          : `**Matching Books in Catalog (${catalogMatches.books.length}):**`
      );
      for (const b of catalogMatches.books.slice(0, 6)) {
        const cat = categoryMap.get(b.categoryId) ?? 'General';
        const isBorrowedByMe = activeBorrowed.some((l) => l.bookId === b.id);
        const isHeldByMe = activeReservations.some((r) => r.bookId === b.id);
        const myTag = isBorrowedByMe
          ? ' · **[Currently Borrowed by You]**'
          : isHeldByMe
          ? ' · **[On Hold by You]**'
          : '';
        const availText =
          b.availableCopies > 0
            ? `**${b.availableCopies}/${b.totalCopies} available**`
            : `**Out of stock (0/${b.totalCopies} — Hold available)**`;
        matchLines.push(
          `- **${b.title}** by ${b.author} (${b.publicationYear}) | Category: ${cat} | Shelf: **${b.shelfNumber}** | ISBN: ${b.isbn} | ${availText}${myTag}`
        );
      }
    }

    if (catalogMatches.journals.length > 0) {
      matchLines.push(
        isBn
          ? `**ক্যাটালগে পাওয়া জার্নাল (${catalogMatches.journals.length}টি):**`
          : `**Matching Journals (${catalogMatches.journals.length}):**`
      );
      for (const j of catalogMatches.journals.slice(0, 4)) {
        matchLines.push(
          `- **${j.title}** — ${j.author} (${j.publisher}, Vol. ${j.volume} Issue ${j.issue}, ${j.publicationYear})`
        );
      }
    }

    if (catalogMatches.theses.length > 0) {
      matchLines.push(
        isBn
          ? `**ক্যাটালগে পাওয়া থিসিস (${catalogMatches.theses.length}টি):**`
          : `**Matching Theses (${catalogMatches.theses.length}):**`
      );
      for (const t of catalogMatches.theses.slice(0, 4)) {
        matchLines.push(
          `- **${t.title}** — Researcher: ${t.researcher} | Supervisor: ${t.supervisor} | Dept: ${t.department} (${t.publicationYear})`
        );
      }
    }

    sections.push(matchLines.join('\n'));
  }

  // 8. General Available Books / Catalog Overview
  if (wantsAvailableCatalog && catalogMatches.books.length === 0) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    const availableBooks = db.books.filter((b) => b.availableCopies > 0);
    const totalCopies = db.books.reduce((s, b) => s + b.totalCopies, 0);
    const availCopies = db.books.reduce((s, b) => s + b.availableCopies, 0);
    const catNames = db.categories.map((c) => c.name).join(', ');

    const previewLines = availableBooks.slice(0, 8).map((b) => {
      const cat = categoryMap.get(b.categoryId) ?? 'General';
      return `- **${b.title}** by ${b.author} (${cat}) — Shelf **${b.shelfNumber}** · **${b.availableCopies}/${b.totalCopies}** available`;
    });

    sections.push(
      isBn
        ? `**লাইব্রেরি ক্যাটালগ স্ট্যাটাস:**\nমোট **${db.books.length}টি বইয়ের শিরোনাম** (${availCopies}/${totalCopies} কপি available), **${db.journals.length}টি জার্নাল**, এবং **${db.theses.length}টি থিসিস** রয়েছে।\nক্যাটাগরি: ${catNames}\n\n**বর্তমানে Available বই (${availableBooks.length}টি শিরোনাম):**\n${previewLines.join('\n')}${availableBooks.length > 8 ? `\n- ...এবং আরও ${availableBooks.length - 8}টি বই **Library Catalog** পেজে দেখুন।` : ''}`
        : `**Library Catalog Availability:**\nWe have **${db.books.length} book titles** (${availCopies}/${totalCopies} copies available), **${db.journals.length} journals**, and **${db.theses.length} theses**.\nCategories: ${catNames}\n\n**Currently Available Books (${availableBooks.length} titles):**\n${previewLines.join('\n')}${availableBooks.length > 8 ? `\n- ...and ${availableBooks.length - 8} more title(s) in **Library Catalog**.` : ''}`
    );
  }

  // 9. Journals list
  if (wantsJournals && catalogMatches.journals.length === 0) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    const lines = db.journals.slice(0, 6).map(
      (j) => `- **${j.title}** — ${j.publisher} (Vol. ${j.volume}, Issue ${j.issue}, ${j.publicationYear})`
    );
    sections.push(
      isBn
        ? `**লাইব্রেরি জার্নাল কালেকশন (${db.journals.length}টি):**\n${lines.join('\n')}`
        : `**Library Journals Collection (${db.journals.length} total):**\n${lines.join('\n')}`
    );
  }

  // 10. Theses list
  if (wantsTheses && catalogMatches.theses.length === 0) {
    actions.push({ label: 'Library Catalog', page: 'catalog' });
    const lines = db.theses.slice(0, 6).map(
      (t) => `- **${t.title}** — ${t.researcher} (${t.department}, ${t.publicationYear}) · Supervisor: ${t.supervisor}`
    );
    sections.push(
      isBn
        ? `**রিসার্চ থিসিস কালেকশন (${db.theses.length}টি):**\n${lines.join('\n')}`
        : `**Research Theses Collection (${db.theses.length} total):**\n${lines.join('\n')}`
    );
  }

  // 11. Unread Notifications
  if (wantsNotifications) {
    actions.push({ label: 'Notifications', page: 'notifications' });
    if (myUnreadNotifications.length === 0) {
      sections.push(
        isBn
          ? `**নোটিফিকেশন:** আপনার কোনো অপঠিত (unread) নোটিফিকেশন নেই।`
          : `**Notifications:** You have **0 unread notifications** right now.`
      );
    } else {
      const notifLines = myUnreadNotifications
        .slice(0, 5)
        .map((n) => `- **${n.title}:** ${n.message}`);
      sections.push(
        isBn
          ? `**আপনার অপঠিত নোটিফিকেশন (${myUnreadNotifications.length}টি):**\n${notifLines.join('\n')}`
          : `**Your Unread Notifications (${myUnreadNotifications.length}):**\n${notifLines.join('\n')}`
      );
    }
  }

  // 12. Member Profile & Library Contact Info
  if (wantsProfileOrContact) {
    actions.push({ label: 'Member Profile', page: 'profile' });
    const academicMeta = [
      member?.semester ? `Semester: ${member.semester}` : null,
      member?.currentSession ? `Session: ${member.currentSession}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const academicSuffix = academicMeta ? ` (${academicMeta})` : '';
    sections.push(
      isBn
        ? `**আপনার মেম্বার প্রোফাইল ও লাইব্রেরি যোগাযোগ:**\n- **নাম:** ${member?.fullName ?? 'Member'} (**${member?.memberCode ?? '—'}**)\n- **ডিপার্টমেন্ট:** ${member?.department ?? '—'}${academicSuffix} | **স্ট্যাটাস:** ${member?.status ?? 'Active'} | **নিবন্ধনের তারিখ:** ${formatDate(member?.registrationDate)}\n- **লাইব্রেরি:** ${db.settings.libraryName} (${db.settings.libraryCode})\n- **অফিস সময়:** সকাল ৯:০০ – বিকাল ৫:০০ (09:00 AM – 05:00 PM)\n- **লাইব্রেরি পোর্টাল:** https://library.pundrauniversity.ac.bd/\n- **ইমেইল ও ফোন:** ${db.settings.contactEmail} · ${db.settings.contactPhone}\n- **লাইব্রেরি দায়িত্বপ্রাপ্ত:** ${db.settings.adminName} (${db.settings.adminDesignation || 'Assistant Librarian'}) · Most. Rehena Khatun (Administrator, Library Office: +880 1571-786959)\n- **ঠিকানা:** ${db.settings.address}`
        : `**Your Member Profile & Library Contact:**\n- **Member:** ${member?.fullName ?? 'Member'} (**${member?.memberCode ?? '—'}**)\n- **Department:** ${member?.department ?? '—'}${academicSuffix} | **Status:** ${member?.status ?? 'Active'} | **Registered:** ${formatDate(member?.registrationDate)}\n- **Library:** ${db.settings.libraryName} (${db.settings.libraryCode})\n- **Library Hours:** 09:00 AM – 05:00 PM\n- **Official Portal:** https://library.pundrauniversity.ac.bd/\n- **Contact:** ${db.settings.contactEmail} · ${db.settings.contactPhone}\n- **Library Personnel:** ${db.settings.adminName} (${db.settings.adminDesignation || 'Assistant Librarian'}) · Most. Rehena Khatun (Administrator, Library Office: +880 1571-786959)\n- **Address:** ${db.settings.address}`
    );
  }

  // Fallback / Greeting / Full Live Account Snapshot
  if (sections.length === 0) {
    const availableCount = db.books.filter((b) => b.availableCopies > 0).length;
    actions.push(
      { label: 'Library Catalog', page: 'catalog' },
      { label: 'Borrowed Books', page: 'borrowed' },
      { label: 'Dues & Payments', page: 'dues-payments' }
    );

    const header = wantsSummary
      ? isBn
        ? `হ্যালো **${member?.fullName ?? 'Member'}**! **${db.settings.libraryName}** এর লাইভ ডাটাবেস থেকে আপনার অ্যাকাউন্টের বর্তমান অবস্থা:`
        : `Hello **${member?.fullName ?? 'Member'}**! Here is your live account snapshot from the **${db.settings.libraryName}** database:`
      : isBn
      ? `"${query}" এর সাথে সরাসরি কোনো বই বা রেকর্ড পাওয়া যায়নি। তবে ডাটাবেস থেকে আপনার অ্যাকাউন্টের বর্তমান সারসংক্ষেপ নিচে দেওয়া হলো:`
      : `I didn't find an exact catalog title matching "${query}", but here is your live account summary from the **${db.settings.libraryName}** database:`;

    const summaryBullets = isBn
      ? [
          `- **বর্তমানে Borrow করা বই:** ${activeBorrowed.length} / ${db.settings.maxBooksPerMember}টি (বাকি স্লট: ${remainingQuota}টি)`,
          `- **Overdue বই ও বকেয়া জরিমানা:** ${overdueLoans.length}টি Overdue | মোট বকেয়া **${formatCurrency(totalOutstanding, currency)}**`,
          `- **Active Book Holds:** ${activeReservations.length}টি | **Saved Reading List:** ${savedBooks.length}টি বই`,
          `- **ক্যাটালগ:** ${availableCount}/${db.books.length}টি বই বর্তমানে Available, ${db.journals.length}টি জার্নাল, ${db.theses.length}টি থিসিস`,
          `\nআপনি নির্দিষ্ট কোনো **বইয়ের নাম, লেখকের নাম, ISBN, ক্যাটাগরি**, অথবা আপনার **borrow করা বই, due date, নিয়মাবলি, জরিমানা বা hold** সম্পর্কে জিজ্ঞেস করতে পারেন।`,
        ]
      : [
          `- **Active Borrowed Books:** ${activeBorrowed.length} / ${db.settings.maxBooksPerMember} (${remainingQuota} slot(s) remaining)`,
          `- **Overdue & Outstanding Dues:** ${overdueLoans.length} overdue loan(s) | **${formatCurrency(totalOutstanding, currency)}** total dues`,
          `- **Active Holds & Saved List:** ${activeReservations.length} active hold(s) · ${savedBooks.length} saved book(s)`,
          `- **Live Catalog:** ${availableCount}/${db.books.length} book titles available · ${db.journals.length} journals · ${db.theses.length} theses`,
          `\nTry asking about a specific **book title, author, ISBN, or category**, or ask about your **borrowed books, due dates, borrowing rules, holds, history, or fines**.`,
        ];

    sections.push(`${header}\n${summaryBullets.join('\n')}`);
  }

  return {
    text: sections.join('\n\n'),
    actions: dedupeActions(actions).slice(0, 3),
  };
}
