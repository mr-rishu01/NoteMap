/* ============================================================
   NoteMap — Rich Built-in Sample Lectures (Instant Preview)
   ============================================================ */

export const SAMPLE_HANDBOOKS = {
  math: {
    id: 'sample_math_percentage',
    title: 'Percentage, Profit & Loss — Complete Revision Handbook',
    subtitle: 'Fraction-to-Percentage Conversions, Successive Change Shortcuts & Worked Exam Problems',
    author: 'Sample Lecture • Quantitative Aptitude',
    videoId: '',
    videoUrl: '',
    language: 'en',
    subject: 'math',
    depth: 'handbook',
    engineUsed: 'Sample Handbook (Instant Preview)',
    createdAt: '2026-12-20T10:00:00.000Z',
    overview:
      'A high-yield competitive exam handbook (SSC CGL, CHSL, Banking, Railways) covering core **percentage-fraction conversions**, **successive percentage change**, **profit-loss markup formulas**, and **dishonest shopkeeper shortcuts**. Every rule is paired with step-by-step solved numericals so you never have to pause a lecture again.',
    sections: [
      {
        id: 'sec-1',
        title: 'Fraction-to-Percentage Conversion Table',
        timestamp: '00:00',
        startSec: 0,
        summary: 'Memorizing standard fraction equivalents eliminates tedious multiplication and saves 20–30 seconds per question.',
        bullets: [
          '**Base rule:** Multiply a fraction by 100 to convert to percentage; divide a percentage by 100 to recover the fraction.',
          '**Reciprocal speed trick:** Once you know `1/7 = 14.28%`, simply multiply by 2, 3, or 4 for `2/7 = 28.57%`, `3/7 = 42.85%`.',
          '**Complement rule:** For numbers close to 100%, subtract the remainder — e.g. `87.5% = 1 - 1/8 = 7/8`.',
        ],
        formulas: [
          'x% of y = y% of x  (Reversibility Property)',
          '% Change = ((New Value − Old Value) / Old Value) × 100',
        ],
        table: {
          headers: ['Fraction', 'Percentage', 'Fraction', 'Percentage'],
          rows: [
            ['1/2', '50%', '1/7', '14.28% (14 2/7%)'],
            ['1/3', '33.33%', '1/8', '12.5%'],
            ['1/4', '25%', '1/9', '11.11%'],
            ['1/5', '20%', '1/11', '9.09%'],
            ['1/6', '16.67%', '1/12', '8.33%'],
          ],
        },
        workedExamples: [
          {
            problem: 'Find 37.5% of 480 + 16.67% of 360 quickly without long division.',
            steps: [
              'Recognize standard fractions: 37.5% = 3/8 and 16.67% = 1/6.',
              'Compute (3/8) × 480 = 3 × 60 = 180.',
              'Compute (1/6) × 360 = 60.',
              'Add both values: 180 + 60 = 240.',
            ],
            answer: '240',
          },
        ],
        tip: 'Always check whether the base after "of" or "than" is the denominator — misreading the base is the #1 percentage mistake in SSC exams.',
        keyTerms: ['Base Value', 'Fraction Equivalent', 'Reversibility'],
      },
      {
        id: 'sec-2',
        title: 'Successive Percentage Change & Ratio Method',
        timestamp: '14:20',
        startSec: 860,
        summary: 'Use the net-effect formula for two changes and the ratio multiplier chain for three or more changes.',
        bullets: [
          '**Two changes (`a%` and `b%`):** Increases are positive (`+`), decreases/discounts are negative (`−`).',
          '**Price × Consumption = Expenditure:** If expenditure stays fixed and price rises by `1/n`, reduce consumption by `1/(n + 1)` (AB Rule).',
          '**Equal increase & decrease:** Raising a value by `x%` and then cutting by `x%` always gives a net **loss** of `x²/100 %`.',
        ],
        formulas: [
          'Net % = a + b + (a × b) / 100',
          'Equal ±x% Net Change = −(x² / 100)%',
          'AB Rule: If Price ↑ by +1/n → Consumption ↓ by −1/(n+1)',
        ],
        workedExamples: [
          {
            problem: 'A town population grows by 20% in Year 1 and falls by 10% in Year 2. Find the net percentage change.',
            steps: [
              'Take a = +20 and b = −10.',
              'Apply Net % = 20 + (−10) + (20 × −10) / 100.',
              'Simplify: 10 − 2 = +8%.',
              'Cross-check by ratio: (6/5) × (9/10) = 54/50 = 108/100 → +8%.',
            ],
            answer: '+8% increase',
          },
          {
            problem: 'If sugar price increases by 25%, by what % must a family reduce consumption to keep expenditure unchanged?',
            steps: [
              'Convert +25% to fraction: +1/4 (so n = 4).',
              'Apply AB Rule: −1/(n + 1) = −1/5.',
              'Convert back to %: −20%.',
            ],
            answer: '20% reduction',
          },
        ],
        tip: 'For 3 changes (e.g. successive discounts 10%, 20%, 25%), ratio chain `(9/10)(4/5)(3/4) = 27/50` is far faster than using the `a+b` formula twice.',
        keyTerms: ['Successive Change', 'AB Rule', 'Ratio Multiplier'],
      },
      {
        id: 'sec-3',
        title: 'Profit, Loss, Discount & Markup Relationship',
        timestamp: '31:05',
        startSec: 1865,
        summary: 'Profit and loss are always measured on Cost Price (CP), while discount is always measured on Marked Price (MP).',
        bullets: [
          '**Selling Price (SP) bridge:** SP connects CP (via profit/loss) and MP (via discount).',
          '**Direct CP : MP ratio:** Relates discount % and profit % in a single line without assuming CP = 100.',
          '**Same SP trap:** Selling two items at the same SP — one at `x%` gain and one at `x%` loss — always yields an overall loss of `(x²/100)%`.',
        ],
        formulas: [
          'Profit% = ((SP − CP) / CP) × 100',
          'CP / MP = (100 − Discount%) / (100 + Profit%)',
          'Discount% = ((MP − SP) / MP) × 100',
        ],
        workedExamples: [
          {
            problem: 'After allowing a 20% discount on Marked Price, a shopkeeper still earns 20% profit. If CP = ₹600, find the Marked Price.',
            steps: [
              'Use direct ratio: CP / MP = (100 − 20) / (100 + 20) = 80 / 120 = 2 / 3.',
              'Given 2 units = ₹600 → 1 unit = ₹300.',
              'Marked Price = 3 units = 3 × ₹300 = ₹900.',
            ],
            answer: 'MP = ₹900',
          },
        ],
        tip: 'When a dishonest dealer sells at CP using `w` grams instead of `1000` grams, Profit% = `((1000 − w) / w) × 100`.',
        keyTerms: ['Cost Price (CP)', 'Marked Price (MP)', 'Discount', 'Markup'],
      },
    ],
    cheatSheet: [
      '1/6 = 16.67% | 1/7 = 14.28% | 1/8 = 12.5% | 1/9 = 11.11% | 1/11 = 9.09%',
      'Net successive change = a + b + ab/100',
      'Equal +x% and −x% always results in −(x²/100)% loss',
      'AB Rule: +1/n price change requires −1/(n+1) consumption change',
      'Direct Ratio: CP : MP = (100 − D%) : (100 + P%)',
      'False weight profit% = ((True − False) / False) × 100',
    ],
    flashcards: [
      { front: 'What is the direct formula relating Cost Price (CP) and Marked Price (MP)?', back: 'CP / MP = (100 − Discount%) / (100 + Profit%)' },
      { front: 'If a price increases by 1/n, how much must consumption drop to keep expenditure constant?', back: 'Reduce consumption by 1/(n + 1). (Example: +25% = +1/4 → reduce by 1/5 = 20%)' },
      { front: 'Fraction equivalents for 14.28%, 12.5%, and 8.33%?', back: '1/7 = 14.28%, 1/8 = 12.5%, 1/12 = 8.33%' },
      { front: 'Two items sold at same SP, one at +x% profit and one at −x% loss. Net result?', back: 'Always a net LOSS of (x² / 100)%.' },
    ],
    quiz: [
      {
        question: 'What is 12.5% of 640 + 14.28% of 490?',
        options: ['140', '150', '160', '175'],
        answerIndex: 1,
        explanation: '12.5% = 1/8 → (1/8)×640 = 80. 14.28% = 1/7 → (1/7)×490 = 70. Total = 80 + 70 = 150.',
      },
      {
        question: 'A shirt price is raised by 20% and then lowered by 20%. What is the net change?',
        options: ['0% (no change)', '4% increase', '4% decrease', '2% decrease'],
        answerIndex: 2,
        explanation: 'Using −(x²/100)% = −(20²/100)% = −4% decrease.',
      },
      {
        question: 'If a merchant gives 10% discount and earns 20% profit, what is CP : MP?',
        options: ['2 : 3', '3 : 4', '4 : 5', '9 : 10'],
        answerIndex: 1,
        explanation: 'CP / MP = (100 − 10) / (100 + 20) = 90 / 120 = 3 : 4.',
      },
    ],
    transcript: [
      { start: 0, text: 'Welcome to Percentage and Profit-Loss one-shot revision. First memorize fractions from 1/2 to 1/12.' },
      { start: 420, text: 'Remember x percent of y is always equal to y percent of x. This reversibility property saves huge time.' },
      { start: 860, text: 'For successive percentage change use a plus b plus a b over 100. For a population growing 20% then falling 10%, net is plus 8%.' },
      { start: 1865, text: 'The golden ratio of profit and loss is CP over MP equals 100 minus discount percent over 100 plus profit percent.' },
    ],
  },

  polity: {
    id: 'sample_polity_constitution',
    title: 'Indian Constitution — Preamble & Fundamental Rights (Bilingual)',
    subtitle: 'भारतीय संविधान: प्रस्तावना, मौलिक अधिकार (Articles 12–35) एवं संवैधानिक उपचार',
    author: 'Sample Lecture • UPSC / State PCS Polity',
    videoId: '',
    videoUrl: '',
    language: 'bilingual',
    subject: 'humanities',
    depth: 'handbook',
    engineUsed: 'Sample Handbook (Instant Preview)',
    createdAt: '2026-12-21T09:00:00.000Z',
    overview:
      'Complete bilingual revision sheet covering the **Preamble (प्रस्तावना)**, **42nd Amendment additions**, and **Fundamental Rights (मौलिक अधिकार — Part III, Articles 12–35)** including the five constitutional writs under **Article 32 (अनुच्छेद 32)**.',
    sections: [
      {
        id: 'sec-1',
        title: 'The Preamble (प्रस्तावना) & Core Keywords',
        timestamp: '00:00',
        startSec: 0,
        summary: 'Adopted from the Objectives Resolution moved by Jawaharlal Nehru (13 Dec 1946); often called the "Identity Card of the Constitution".',
        bullets: [
          '**Five Nature Keywords:** Sovereign (संप्रभु), Socialist (समाजवादी), Secular (पंथनिरपेक्ष), Democratic (लोकतांत्रिक), Republic (गणराज्य).',
          '**42nd Amendment Act, 1976:** Added three words — **Socialist, Secular, and Integrity (समाजवादी, पंथनिरपेक्ष, अखंडता)** — amended only once.',
          '**Kesavananda Bharati Case (1973):** Held that the Preamble **is an integral part** of the Constitution and can be amended without violating the **Basic Structure Doctrine (मूल ढांचा सिद्धांत)**.',
        ],
        tip: 'Note the distinction: Preamble is non-justiciable (courts cannot directly enforce it) and is NOT a source of legislative power.',
        keyTerms: ['Basic Structure', '42nd Amendment', 'Objectives Resolution'],
      },
      {
        id: 'sec-2',
        title: 'Six Categories of Fundamental Rights (Part III)',
        timestamp: '16:40',
        startSec: 1000,
        summary: 'Inspired by the US Bill of Rights; justiciable in court. Right to Property (Art 31) was moved to Art 300A by the 44th Amendment (1978).',
        table: {
          headers: ['Fundamental Right', 'Articles', 'Key Highlight (मुख्य बिंदु)'],
          rows: [
            ['Right to Equality (समानता)', '14–18', 'Art 17: Abolition of Untouchability; Art 18: Titles'],
            ['Right to Freedom (स्वतंत्रता)', '19–22', 'Art 19: 6 freedoms; Art 21: Life & Personal Liberty'],
            ['Against Exploitation (शोषण के विरुद्ध)', '23–24', 'Ban on human trafficking & child labour (<14 yrs)'],
            ['Freedom of Religion (धार्मिक स्वतंत्रता)', '25–28', 'Conscience, profession, practice & propagation'],
            ['Cultural & Educational', '29–30', 'Protection of minority language, script & institutions'],
            ['Constitutional Remedies', '32', '"Heart & Soul of the Constitution" — Dr. Ambedkar'],
          ],
        },
        bullets: [
          '**Citizens only:** Articles `15, 16, 19, 29, 30` apply exclusively to Indian citizens.',
          '**Both citizens & foreigners:** Articles `14, 20, 21, 21A, 22, 23, 24, 25–28` apply to all persons (except enemy aliens).',
        ],
        tip: 'During a National Emergency (Art 352), Articles 20 and 21 can NEVER be suspended (44th Amendment, 1978).',
        keyTerms: ['Art 17', 'Art 21', 'Art 300A', 'Justiciable'],
      },
      {
        id: 'sec-3',
        title: 'Five Writs under Article 32 & 226 (रिट अधिकारिता)',
        timestamp: '35:15',
        startSec: 2115,
        summary: 'Supreme Court (Art 32) issues writs only for Fundamental Rights; High Courts (Art 226) enjoy wider scope including ordinary legal rights.',
        bullets: [
          '**Habeas Corpus (बंदी प्रत्यक्षीकरण):** "To have the body of" — releases unlawfully detained persons.',
          '**Mandamus (परमादेश):** "We command" — directs a public official to perform a mandatory duty.',
          '**Prohibition (प्रतिषेध):** Higher court stops a lower court from exceeding jurisdiction (preventive).',
          '**Certiorari (उत्प्रेषण):** Higher court quashes an order already passed by a lower court (curative).',
          '**Quo-Warranto (अधिकार पृच्छा):** "By what authority" — challenges illegal claim to a public office.',
        ],
        keyTerms: ['Habeas Corpus', 'Mandamus', 'Certiorari', 'Quo-Warranto'],
      },
    ],
    cheatSheet: [
      '42nd Amendment (1976): Added Socialist, Secular, Integrity to Preamble',
      '44th Amendment (1978): Right to Property → Legal Right under Art 300A',
      'Fundamental Rights exclusive to citizens: 15, 16, 19, 29, 30',
      'Art 20 & 21 cannot be suspended even during National Emergency',
      'Art 32 (SC) vs Art 226 (HC — wider writ jurisdiction)',
    ],
    flashcards: [
      { front: 'Which amendment added Socialist, Secular, and Integrity to the Preamble?', back: '42nd Constitutional Amendment Act, 1976.' },
      { front: 'Which Fundamental Rights are available ONLY to Indian citizens?', back: 'Articles 15, 16, 19, 29, and 30.' },
      { front: 'Which two articles can never be suspended during a National Emergency?', back: 'Article 20 (Protection in respect of conviction) and Article 21 (Life & Personal Liberty).' },
    ],
    quiz: [
      {
        question: 'Which writ translates to "To have the body of" against illegal detention?',
        options: ['Mandamus', 'Habeas Corpus', 'Quo-Warranto', 'Certiorari'],
        answerIndex: 1,
        explanation: 'Habeas Corpus (बंदी प्रत्यक्षीकरण) orders the detained person to be produced before the court.',
      },
      {
        question: 'Dr. B.R. Ambedkar described which article as the "Heart and Soul of the Constitution"?',
        options: ['Article 14', 'Article 19', 'Article 21', 'Article 32'],
        answerIndex: 3,
        explanation: 'Article 32 guarantees the Right to Constitutional Remedies directly before the Supreme Court.',
      },
    ],
    transcript: [
      { start: 0, text: 'In this polity class we revise the Preamble and Fundamental Rights of the Indian Constitution.' },
      { start: 1000, text: 'Part III spans Articles 12 to 35 and holds six fundamental rights after Article 31 was shifted to Article 300A.' },
      { start: 2115, text: 'Under Article 32 the Supreme Court issues five writs: Habeas Corpus, Mandamus, Prohibition, Certiorari, and Quo-Warranto.' },
    ],
  },

  cs: {
    id: 'sample_cs_async',
    title: 'JavaScript Event Loop, Promises & Async/Await Deep Dive',
    subtitle: 'Understanding Microtasks vs Macrotasks, Error Handling & Parallel Concurrency',
    author: 'Sample Lecture • Web Engineering',
    videoId: '',
    videoUrl: '',
    language: 'en',
    subject: 'cs',
    depth: 'handbook',
    engineUsed: 'Sample Handbook (Instant Preview)',
    createdAt: '2026-12-22T14:30:00.000Z',
    overview:
      'A crisp engineering handbook explaining how **single-threaded JavaScript** handles asynchronous work via the **Call Stack, Web APIs, Microtask Queue, and Callback Queue**, plus practical patterns for **Promise combinators** and **`async/await`** error handling.',
    sections: [
      {
        id: 'sec-1',
        title: 'Event Loop Execution Priority',
        timestamp: '00:00',
        startSec: 0,
        summary: 'Whenever the Call Stack is empty, the Event Loop drains ALL Microtasks before picking the next Macrotask.',
        bullets: [
          '**Synchronous code** executes immediately on the Call Stack (LIFO).',
          '**Microtask Queue (high priority):** `Promise.then/catch/finally`, `queueMicrotask()`, `MutationObserver`.',
          '**Macrotask Queue (lower priority):** `setTimeout`, `setInterval`, I/O callbacks, UI render frames.',
        ],
        code: `console.log("1: sync");
setTimeout(() => console.log("4: macrotask"), 0);
Promise.resolve().then(() => console.log("3: microtask"));
console.log("2: sync");`,
        tip: 'Output order is always 1 → 2 → 3 → 4, even when `setTimeout` has a 0 ms delay.',
        keyTerms: ['Call Stack', 'Microtask Queue', 'Macrotask Queue'],
      },
      {
        id: 'sec-2',
        title: 'Parallel Execution with Promise Combinators',
        timestamp: '12:10',
        startSec: 730,
        summary: 'Avoid accidental sequential `await` waterfalls when independent requests can run concurrently.',
        table: {
          headers: ['Combinator', 'Resolves When', 'Rejects When'],
          rows: [
            ['Promise.all()', 'All promises fulfill', 'Any single promise rejects (fail-fast)'],
            ['Promise.allSettled()', 'All settle (fulfilled or rejected)', 'Never rejects'],
            ['Promise.race()', 'First promise settles', 'First settled promise rejects'],
            ['Promise.any()', 'First promise fulfills', 'All promises reject (AggregateError)'],
          ],
        },
        workedExamples: [
          {
            problem: 'Convert two sequential 300ms API calls (600ms total) into parallel execution (300ms total).',
            steps: [
              'Remove the first `await` so both fetch promises start immediately.',
              'Pass both promises into `Promise.all([fetchUser(), fetchNotes()])`.',
              'Destructure the resolved array: `const [user, notes] = await Promise.all(...)`.',
            ],
            answer: 'Total runtime drops from ~600ms to ~300ms',
          },
        ],
        keyTerms: ['Waterfall', 'Promise.all', 'Promise.allSettled'],
      },
    ],
    cheatSheet: [
      'Priority: Call Stack → ALL Microtasks → One Macrotask → Render',
      '`async` function always returns a Promise',
      'Always wrap `await` calls in `try / catch` for error handling',
      'Use `Promise.allSettled()` when partial failures are acceptable',
    ],
    flashcards: [
      { front: 'Which runs first after synchronous code finishes: setTimeout(0) or Promise.then()?', back: 'Promise.then() runs first because it sits in the high-priority Microtask Queue.' },
      { front: 'Which Promise combinator never rejects even if every request fails?', back: 'Promise.allSettled() — returns an array of {status, value/reason} objects.' },
    ],
    quiz: [
      {
        question: 'Which combinator fulfills as soon as the FIRST promise succeeds (ignoring earlier rejections)?',
        options: ['Promise.all', 'Promise.race', 'Promise.any', 'Promise.allSettled'],
        answerIndex: 2,
        explanation: 'Promise.any() waits for the first fulfilled promise and only rejects if ALL reject.',
      },
    ],
    transcript: [
      { start: 0, text: 'JavaScript is single-threaded but non-blocking thanks to the event loop, microtask queue, and macrotask queue.' },
      { start: 730, text: 'Never await two independent API calls sequentially — wrap them in Promise.all or Promise.allSettled.' },
    ],
  },
};
