// The impact report's fixed words in Bahasa Malaysia. The API builds the report's sections in English
// (apps/api/src/features/reports/reportSections.ts and reportFacts.ts are the English source); on the Bahasa Malaysia
// report the Report step shows each heading, table label, caption and fixed sentence in these words instead. Every
// number is carried over from the English text as it is, never rebuilt: a pattern keeps its matched figures and only
// changes the words around them. Text that is the policy's own data (issue titles, step names, clause text, file and
// data table names, the officer's notes) is not in these tables and stays as written.

/** Whole strings: section headings, table column names, closed-vocabulary cells and fixed sentences. */
export const reportExactMs: Readonly<Record<string, string>> = {
  // The nine section headings.
  Summary: 'Ringkasan',
  'Policy and versions': 'Dasar dan versi',
  'Who was tested': 'Siapa yang diuji',
  'Issues by severity': 'Isu mengikut tahap keterukan',
  Examples: 'Contoh',
  'Changes and retest results': 'Perubahan dan keputusan ujian semula',
  'What we did not test': 'Perkara yang tidak diuji',
  'Limits of the evidence': 'Had bukti',
  'Sign-off record': 'Rekod pengesahan',
  // Table column names.
  Version: 'Versi',
  Confirmed: 'Disahkan',
  'What the change does': 'Kesan perubahan',
  'Clauses changed': 'Fasal yang diubah',
  Wording: 'Susunan kata',
  'Your note': 'Catatan anda',
  'Test citizens': 'Rakyat ujian',
  Total: 'Jumlah',
  Issue: 'Isu',
  Severity: 'Tahap keterukan',
  Clause: 'Fasal',
  'What happens': 'Apa yang berlaku',
  Status: 'Status',
  'People affected': 'Bilangan terjejas',
  'Test person': 'Individu ujian',
  'About them': 'Butiran individu',
  Outcome: 'Keputusan',
  Change: 'Perubahan',
  'New issues': 'Isu baharu',
  When: 'Tarikh dan masa',
  What: 'Perkara',
  // Outcomes, retest moves, severities and issue statuses.
  'Can claim': 'Boleh menuntut',
  Blocked: 'Disekat',
  'Not covered by this policy': 'Tidak diliputi oleh dasar ini',
  Unknown: 'Tidak pasti',
  Fixed: 'Telah dibaiki',
  'Still blocked': 'Masih disekat',
  'Side effect of your change': 'Kesan sampingan perubahan anda',
  'Intended change': 'Perubahan yang dihasratkan',
  'Can still claim': 'Masih boleh menuntut',
  'No change': 'Tiada perubahan',
  'Other change': 'Perubahan lain',
  Critical: 'Kritikal',
  Medium: 'Sederhana',
  Low: 'Rendah',
  New: 'Baharu',
  Open: 'Terbuka',
  Reopened: 'Dibuka semula',
  // What a version changes, whose wording it uses, and where its test citizens came from.
  'Add another way to complete a step': 'Menambah cara lain untuk melengkapkan sesuatu langkah',
  'Change who qualifies': 'Mengubah syarat kelayakan',
  'Make the wording clearer': 'Memperjelas susunan kata',
  'Suggested by AI': 'Dicadangkan oleh AI',
  'Written by you': 'Ditulis oleh anda',
  'From the PDF': 'Daripada PDF',
  'Not confirmed': 'Belum disahkan',
  'The uploaded policy': 'Dasar yang dimuat naik',
  'OpenDOSM-grounded simulated citizens': 'Rakyat simulasi berasaskan OpenDOSM',
  'Built by code for each situation': 'Dibina oleh kod bagi setiap situasi',
  'Edge cases proposed by the AI': 'Kes luar biasa yang dicadangkan oleh AI',
  'From your own list': 'Daripada senarai anda sendiri',
  Everyone: 'Semua',
  // A test person's notable facts (core's describeCitizen), joined by "; " in the Examples table.
  "Can't use the app": 'Tidak dapat menggunakan aplikasi',
  'App access unknown': 'Akses aplikasi tidak diketahui',
  "Can't reach a counter": 'Tidak dapat ke kaunter',
  'Has someone who can help': 'Ada orang yang boleh membantu',
  'Not on the recipient list': 'Tiada dalam senarai penerima',
  'Acts after the deadline': 'Bertindak selepas tarikh akhir',
  'No notable facts': 'Tiada fakta yang ketara',
  // Fixed section bodies.
  'Not tested yet.': 'Belum diuji.',
  'No policy uploaded yet.': 'Belum ada dasar yang dimuat naik.',
  'No issues found.': 'Tiada isu ditemui.',
  'No open issue has a test person to show.': 'Tiada isu terbuka yang mempunyai individu ujian untuk ditunjukkan.',
  'Each change was retested by replaying every test citizen on the old and the new version, with no AI.':
    'Setiap perubahan diuji semula dengan menjalankan semula setiap rakyat ujian pada versi lama dan versi baharu, tanpa AI.',
  'No changes retested yet.': 'Belum ada perubahan yang diuji semula.',
  'Projected household comparison across tested versions.': 'Perbandingan unjuran isi rumah antara versi yang diuji.',
  'Read the results with these limits in mind.': 'Baca keputusan ini dengan mengambil kira had berikut.',
  'Nothing signed off yet.': 'Belum ada apa-apa yang disahkan.',
  'Every confirmation and decision you made, oldest first.': 'Setiap pengesahan dan keputusan yang anda buat, bermula dengan yang terawal.',
  // The limits of the evidence.
  'Every test citizen is synthetic, with a made-up name. None of them is a real person.':
    'Setiap rakyat ujian adalah sintetik, dengan nama rekaan. Tiada seorang pun daripada mereka ialah orang sebenar.',
  "People built from your own list carry the figures from its rows under made-up names. Nobody's real claim was checked.":
    'Individu yang dibina daripada senarai anda membawa angka daripada baris senarai itu dengan nama rekaan. Tiada tuntutan sebenar sesiapa yang disemak.',
  'DOSM income figures come in percentile bins, so every share of households is approximate.':
    'Angka pendapatan DOSM diberikan dalam julat persentil, maka setiap bahagian isi rumah ialah anggaran.',
  'Projected Malaysian household figures are OpenDOSM-weighted estimates from synthetic stratified citizens, not individual claim records.':
    'Angka unjuran isi rumah Malaysia ialah anggaran berpemberat OpenDOSM daripada rakyat sintetik berstrata, bukan rekod tuntutan individu.',
  'People the AI proposed are marked Assumed for this test. Their facts do not come from data.':
    'Individu yang dicadangkan oleh AI ditandakan Diandaikan untuk ujian ini. Fakta mereka bukan daripada data.',
  'A fact nobody knows is marked Unknown and counted. It is never guessed.':
    'Fakta yang tidak diketahui ditandakan Tidak pasti dan dikira. Fakta itu tidak pernah diteka.',
  'Eligibility outcomes come from the rules engine, using the confirmed reading of the policy only. Anything that reading missed was not tested.':
    'Keputusan kelayakan ditentukan oleh enjin peraturan, berdasarkan bacaan dasar yang disahkan sahaja. Apa-apa yang tertinggal daripada bacaan itu tidak diuji.',
  "Who qualifies depends on facts the app can't check, so the Blocked changes are upper bounds: they hold only for households that qualify.":
    'Kelayakan bergantung pada fakta yang tidak dapat disemak oleh aplikasi, maka perubahan Disekat ialah had atas: perubahan itu hanya terpakai kepada isi rumah yang layak.',
  // The summary job's progress line.
  'Writing the summary.': 'Ringkasan sedang ditulis.',
};

/** A sentence pattern from the API and its Bahasa Malaysia form; $1, $2 … carry the matched figures over as they are. */
export interface ReportPatternMs {
  find: RegExp;
  to: string;
}

// Applied in order to any text that is not a whole string above. Each finds one English phrase anywhere in the text, so
// a body made of several sentences is put in Bahasa Malaysia one sentence at a time.
export const reportPatternsMs: readonly ReportPatternMs[] = [
  // Policy and versions.
  { find: /^(.+) has (\d+) versions?\. /, to: '$1 mempunyai $2 versi. ' },
  { find: /Version (\d+) is the latest confirmed reading\./g, to: 'Versi $1 ialah bacaan terkini yang disahkan.' },
  { find: /No reading is confirmed yet\./g, to: 'Belum ada bacaan yang disahkan.' },
  { find: /^Version (\d+)$/, to: 'Versi $1' },
  // Who was tested.
  { find: /We tested (\d+) citizens? on version (\d+)\./g, to: 'Kami menguji $1 rakyat pada versi $2.' },
  { find: /They were built from your own list of ([\d,]+) (?:person|people) \((.+)\)\./g, to: 'Mereka dibina daripada senarai anda sendiri yang mengandungi $1 orang ($2).' },
  { find: /They live in ([^.]+)\./g, to: 'Mereka tinggal di $1.' },
  { find: /This run did not finish\./g, to: 'Ujian ini tidak selesai.' },
  { find: /^Data source: Your own list of ([\d,]+) (?:person|people)$/, to: 'Sumber data: Senarai anda sendiri yang mengandungi $1 orang' },
  { find: /^Data source: /, to: 'Sumber data: ' },
  { find: /Projected Malaysian households \(([\d,]+) total, DOSM (\d{4}), modelled from ([\d,]+) synthetic profiles\): /g, to: 'Unjuran isi rumah Malaysia ($1 keseluruhan, DOSM $2, dimodelkan daripada $3 profil sintetik): ' },
  { find: /Projected Malaysian households \(([\d,]+) total, DOSM (\d{4})\): /g, to: 'Unjuran isi rumah Malaysia ($1 keseluruhan, DOSM $2): ' },
  { find: / out of ([\d,]+) households\./g, to: ' daripada $1 isi rumah.' },
  { find: /Population estimates are modelled from ([\d,]+) OpenDOSM synthetic profiles and are conditional on the synthetic population model\./g, to: 'Anggaran populasi dimodelkan daripada $1 profil sintetik OpenDOSM dan bergantung pada model populasi sintetik.' },
  { find: /Who qualifies depends on facts the app can't check: ([^.]+)\. /g, to: 'Kelayakan bergantung pada fakta yang tidak dapat disemak oleh aplikasi: $1. ' },
  { find: /The estimate assumed ([\d,]+) households \(([\d.]+)%\) qualify, to test their later steps\./g, to: 'Anggaran ini mengandaikan $1 isi rumah ($2%) layak, untuk menguji langkah seterusnya.' },
  { find: /So Blocked is an upper bound: up to ([\d,]+) of the Blocked households are Blocked only if they qualify, and how many households Can claim can't be estimated\./g, to: 'Maka Disekat ialah had atas: sehingga $1 daripada isi rumah yang Disekat hanya Disekat jika mereka layak, dan bilangan isi rumah yang Boleh menuntut tidak dapat dianggarkan.' },
  // Issues by severity.
  { find: /^([\d,]+) issues?: (\d+) critical, (\d+) medium, (\d+) low\. (\d+) (?:is|are) fixed\.$/, to: '$1 isu: $2 kritikal, $3 sederhana, $4 rendah. $5 telah dibaiki.' },
  { find: / \(Needs your judgement\)$/, to: ' (Memerlukan pertimbangan anda)' },
  { find: /^Clause (\S+)$/, to: 'Fasal $1' },
  // Examples.
  { find: /One test person for each of the most severe open issues, described by code from their facts\. The rules engine gave each outcome on version (\d+)\./g, to: 'Seorang individu ujian bagi setiap isu terbuka yang paling serius, diterangkan oleh kod berdasarkan fakta mereka. Enjin peraturan menentukan setiap keputusan pada versi $1.' },
  // Changes and retest results.
  { find: /Projected household delta \(/g, to: 'Perubahan unjuran isi rumah (' },
  { find: /\bV(\d+) to V(\d+)\b/g, to: 'V$1 kepada V$2' },
  { find: /: nothing got worse\./g, to: ': tiada yang menjadi lebih teruk.' },
  { find: /((?:CZ-\d+)(?:, CZ-\d+)*) got worse/g, to: '$1 menjadi lebih teruk' },
  { find: /([\d,]+) test citizens? lost their claim/g, to: '$1 rakyat ujian kehilangan tuntutan mereka' },
  { find: /up to an estimated ([\d,]+) more households now face a barrier, if they qualify/g, to: 'sehingga anggaran $1 lagi isi rumah kini menghadapi halangan, jika mereka layak' },
  { find: /an estimated ([\d,]+) more households now face a barrier/g, to: 'anggaran $1 lagi isi rumah kini menghadapi halangan' },
  { find: /([\d,]+) fewer households can claim/g, to: 'isi rumah yang boleh menuntut berkurang sebanyak $1' },
  { find: /(\d+) marked as intended, (\d+) asked to undo, (\d+) waiting for your decision\./g, to: '$1 ditandakan sebagai dihasratkan, $2 diminta dibatalkan, $3 menunggu keputusan anda.' },
  { find: /([\d.]+) pp\)/g, to: '$1 mata peratusan)' },
  // An outcome after its count, as in "(12.5%) Blocked" or "(+1.2 pp) Unknown".
  { find: /\) Can claim(?=[.,;]|$)/g, to: ') Boleh menuntut' },
  { find: /\) Blocked(?=[.,;]|$)/g, to: ') Disekat' },
  { find: /\) Not covered by this policy(?=[.,;]|$)/g, to: ') Tidak diliputi oleh dasar ini' },
  { find: /\) Unknown(?=[.,;]|$)/g, to: ') Tidak pasti' },
  // What we did not test.
  { find: /Test citizens reached (\d+) of ([\d,]+) situations?\./g, to: 'Rakyat ujian merangkumi $1 daripada $2 situasi.' },
  { find: /(\d+) more situations? could not be measured, because nobody knows whether those people can use the app\./g, to: '$1 lagi situasi tidak dapat diukur kerana tiada siapa yang tahu sama ada mereka boleh menggunakan aplikasi.' },
  { find: /^Clause (\S+) has no rule a computer can check\.$/, to: 'Fasal $1 tidak mempunyai peraturan yang boleh disemak oleh komputer.' },
  { find: /^Clause (\S+) is still unclear\.$/, to: 'Fasal $1 masih tidak jelas.' },
  { find: /^Clause (\S+) requires something the data can't check, so it was not tested: /, to: 'Fasal $1 memerlukan sesuatu yang tidak dapat disemak oleh data, maka ia tidak diuji: ' },
  // Sign-off record.
  { find: /^Confirmed the reading of version (\d+)$/, to: 'Mengesahkan bacaan versi $1' },
  { find: /^Marked (CZ-\d+) as fixed$/, to: 'Menandakan $1 sebagai telah dibaiki' },
  // Dates, as in "5 Dec 2026, 08:00": only the month's name changes.
  { find: /\b(\d{1,2}) Jan (\d{4})\b/g, to: '$1 Jan $2' },
  { find: /\b(\d{1,2}) Mar (\d{4})\b/g, to: '$1 Mac $2' },
  { find: /\b(\d{1,2}) May (\d{4})\b/g, to: '$1 Mei $2' },
  { find: /\b(\d{1,2}) Aug (\d{4})\b/g, to: '$1 Ogo $2' },
  { find: /\b(\d{1,2}) Sept? (\d{4})\b/g, to: '$1 Sep $2' },
  { find: /\b(\d{1,2}) Oct (\d{4})\b/g, to: '$1 Okt $2' },
  { find: /\b(\d{1,2}) Dec (\d{4})\b/g, to: '$1 Dis $2' },
];

/** A situation no test person reached, as it follows "Someone who": each level's words in Bahasa Malaysia. */
export const situationLevelsMs: Readonly<Record<string, string>> = {
  'earns below the limit': 'berpendapatan di bawah had',
  'earns exactly the limit': 'berpendapatan tepat pada had',
  'earns above the limit': 'berpendapatan melebihi had',
  'is younger than the age limit': 'berumur di bawah had umur',
  'is exactly the age limit': 'berumur tepat pada had umur',
  'is older than the age limit': 'berumur melebihi had umur',
  'can use the app': 'boleh menggunakan aplikasi',
  "can't use the app": 'tidak dapat menggunakan aplikasi',
  'may or may not be able to use the app': 'mungkin boleh atau tidak boleh menggunakan aplikasi',
  'can reach a counter': 'boleh ke kaunter',
  "can't reach a counter": 'tidak dapat ke kaunter',
  'has someone who can help': 'ada orang yang boleh membantu',
  'has nobody who can help': 'tiada sesiapa yang boleh membantu',
  'is on the recipient list': 'tersenarai dalam senarai penerima',
  'is not on the recipient list': 'tiada dalam senarai penerima',
  'acts in time': 'bertindak dalam tempoh',
  'acts after the deadline': 'bertindak selepas tarikh akhir',
};

/** How a situation sentence is put together in Bahasa Malaysia, and how a state reads after "lives in". */
export const situationWordsMs = {
  sentence: (first: string, second: string) => `Seseorang yang ${first} dan ${second}.`,
  livesIn: (state: string) => `tinggal di ${state}`,
} as const;
