// Repeats vulnerability-priorities (06): put scan findings in order. New here: two scans of the same hosts, one
// non-credentialed and one credentialed, so the student validates findings before fixing them. One finding is a false
// positive that the credentialed scan disproves (the product is not installed), the remediation policy turns CVSS plus
// exposure from the asset inventory into a deadline, and a rescan confirms the fix. Kept at Security+ depth: no CVSS
// vector strings, no package version comparison.
const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const dec = { key: 'dec', label: 'Decision', options: opt(['d7', 'Fix within 7 days'], ['d30', 'Fix in the monthly patch cycle'], ['acc', 'Accept and record'], ['fp', 'Close as a false positive']) }
const row = (key, cells, d, why) => ({ key, cells, answer: { dec: d }, why })
export default {
  id: 'scan-validation', title: 'Validate and prioritize scan findings', titlePl: 'Weryfikacja i priorytety wyników skanowania', day: 3, modules: [8], objectives: ['4.3'], domain: 4, minutes: 9, difficulty: 2,
  brief: {
    en: 'The vulnerability scanner VS01 of **Halden Logistics** ran two scans of five hosts last night: first without credentials, then with a scan account that can sign in to the hosts. You prepare the remediation tracker for this week.\n\n---\n\n1. Compare both scans with the asset inventory.\n2. Set a decision for each finding according to the remediation policy.\n3. Answer the questions.',
    pl: 'Skaner podatności VS01 **Halden Logistics** wykonał w nocy dwa skany pięciu hostów: najpierw bez poświadczeń, potem z kontem skanującym, które loguje się na hosty. Przygotowujesz listę napraw na ten tydzień.\n\n1. Porównaj oba skany z inwentarzem zasobów.\n2. Ustaw decyzję dla każdego wyniku zgodnie z polityką napraw.\n3. Odpowiedz na pytania.',
  },
  exam: { title: 'Vulnerability management', zones: [{ label: 'Screened subnet', x: 64, y: 3, w: 34, h: 40 }, { label: 'Internal', x: 64, y: 48, w: 34, h: 50 }], nodes: [
    { id: 'vs', label: 'VS01 scanner', icon: 'checklist', x: 16, y: 50, tabs: [{ label: 'Scan 1: no credentials', panel: 'scan1' }, { label: 'Scan 2: credentialed', panel: 'scan2' }] },
    { id: 'fw', label: 'Firewall', icon: 'firewall', x: 42, y: 50 },
    { id: 'web', label: 'WEB01', icon: 'server', x: 81, y: 14, tabs: [{ label: 'Inventory', panel: 'inv', match: 'WEB01' }] },
    { id: 'vpn', label: 'VPN01', icon: 'firewall', x: 81, y: 32, tabs: [{ label: 'Inventory', panel: 'inv', match: 'VPN01' }] },
    { id: 'fs', label: 'FS02', icon: 'server', x: 81, y: 60, tabs: [{ label: 'Inventory', panel: 'inv', match: 'FS02' }] },
    { id: 'lab', label: 'LAB07', icon: 'pc', x: 81, y: 75, tabs: [{ label: 'Inventory', panel: 'inv', match: 'LAB07' }] },
    { id: 'prn', label: 'PRN03', icon: 'printer', x: 81, y: 90, tabs: [{ label: 'Inventory', panel: 'inv', match: 'PRN03' }] } ],
  links: [['vs', 'fw'], ['fw', 'web'], ['fw', 'vpn'], ['fw', 'fs'], ['fw', 'lab'], ['fw', 'prn']], tools: [{ label: 'Remediation policy', panel: 'policy' }, { label: 'Remediation tracker', panel: 'track' }, { label: 'Questions', panel: 'q' }] },
  panels: [
    { id: 'policy', type: 'doc', title: { en: 'Remediation policy', pl: 'Polityka napraw' }, body: {
      en: '**Halden Logistics vulnerability remediation policy**\n\n1. Validate every finding before it enters the tracker. A finding that the credentialed scan disproves is closed as a false positive.\n2. Fix within **7 days**: CVSS 9.0 or higher on any host, and CVSS 4.0 or higher on hosts reachable from the Internet.\n3. Fix in the **monthly patch cycle**: other findings with CVSS 4.0 or higher.\n4. **Accept and record**: findings below CVSS 4.0 on hosts not reachable from the Internet.\n5. A fix counts only after a rescan shows the finding is gone.',
      pl: '**Polityka napraw podatności Halden Logistics**\n\n1. Każdy wynik zweryfikuj, zanim trafi na listę napraw. Wynik obalony przez skan z poświadczeniami zamyka się jako false positive.\n2. Naprawa w ciągu **7 dni**: CVSS 9.0 lub więcej na dowolnym hoście oraz CVSS 4.0 lub więcej na hostach osiągalnych z Internetu.\n3. Naprawa w **miesięcznym cyklu poprawek**: pozostałe wyniki z CVSS 4.0 lub więcej.\n4. **Akceptacja z zapisem**: wyniki poniżej CVSS 4.0 na hostach nieosiągalnych z Internetu.\n5. Naprawa liczy się dopiero wtedy, gdy ponowny skan pokaże, że wyniku już nie ma.' } },
    { id: 'inv', type: 'logs', wide: true, title: { en: 'Asset inventory', pl: 'Inwentarz zasobów' }, columns: ['host', 'role', 'reachable from the Internet', 'installed software'], rows: [
      ['WEB01', 'Customer web shop', 'Yes (tcp/443)', 'Web server, ShopCore 4.2'],
      ['VPN01', 'Remote access VPN gateway', 'Yes (tcp/443)', 'VPN gateway software 7.1'],
      ['FS02', 'File server', 'No', 'File sharing, backup agent with web console on tcp/8080'],
      ['LAB07', 'Test PC in the isolated training lab', 'No', 'Office suite, PDF reader'],
      ['PRN03', 'Office printer', 'No', 'Printer firmware 2.4'],
    ] },
    { id: 'scan1', type: 'logs', wide: true, title: { en: 'Scan 1: non-credentialed', pl: 'Skan 1: bez poświadczeń' }, columns: ['host', 'finding', 'CVSS', 'based on'], rows: [
      ['WEB01', 'ShopCore remote code execution', '9.8', 'Version in the HTTP header'],
      ['VPN01', 'VPN gateway information disclosure', '6.5', 'Response of the login page'],
      ['FS02', 'Old application server, remote code execution', '9.8', 'Guess from a web page on tcp/8080'],
      ['PRN03', 'Printer web page uses a self-signed certificate', '3.1', 'TLS handshake'],
    ] },
    { id: 'scan2', type: 'logs', wide: true, title: { en: 'Scan 2: credentialed', pl: 'Skan 2: z poświadczeniami' }, columns: ['host', 'finding', 'CVSS', 'based on'], rows: [
      ['WEB01', 'ShopCore remote code execution', '9.8', 'Installed version 4.2 confirmed'],
      ['VPN01', 'VPN gateway information disclosure', '6.5', 'Installed version 7.1 confirmed'],
      ['FS02', 'Old application server: not installed. tcp/8080 belongs to the backup agent', '-', 'Installed software list'],
      ['LAB07', 'PDF reader out of date, code execution when opening a file', '8.1', 'Installed version checked'],
      ['PRN03', 'Printer web page uses a self-signed certificate', '3.1', 'TLS handshake'],
    ] },
    { id: 'track', type: 'grid', wide: true, title: { en: 'Remediation tracker', pl: 'Lista napraw' }, head: [{ en: 'Host', pl: 'Host' }, { en: 'Finding', pl: 'Wynik' }], cols: [dec], rows: [
      row('web', ['WEB01', 'ShopCore remote code execution (9.8)'], 'd7', { en: 'CVSS 9.8 on a host reachable from the Internet. The credentialed scan confirmed the version, so this is not a guess.', pl: 'CVSS 9.8 i host z Internetu. Skan z poświadczeniami potwierdził wersję, więc to nie domysł.' }),
      row('vpn', ['VPN01', 'Information disclosure (6.5)'], 'd7', { en: 'CVSS is only 6.5, but VPN01 is reachable from the Internet, and the policy requires everything 4.0 or higher on such hosts to be fixed within 7 days. Exposure raises the priority.', pl: 'CVSS tylko 6.5, ale VPN01 jest osiągalny z Internetu, a polityka każe naprawić w 7 dni wszystko od 4.0 na takich hostach. Ekspozycja podnosi priorytet.' }),
      row('fs', ['FS02', 'Old application server, remote code execution (9.8)'], 'fp', { en: 'The non-credentialed scan guessed from a web page on tcp/8080. The credentialed scan sees the software list: the application server is not there, and the port belongs to the backup agent console. A high CVSS does not matter when the vulnerable software is not installed.', pl: 'Skan bez poświadczeń zgadywał po stronie na tcp/8080. Skan z poświadczeniami widzi listę oprogramowania: serwera aplikacji nie ma, a port należy do konsoli agenta backupu. Wysoki CVSS nie ma znaczenia, gdy podatnego programu nie ma.' }),
      row('lab', ['LAB07', 'PDF reader code execution (8.1)'], 'd30', { en: 'CVSS 8.1, but below 9.0, and the host sits in an isolated lab with no access from the Internet. That means the monthly cycle. Only the credentialed scan found this finding.', pl: 'CVSS 8.1, ale poniżej 9.0, a host stoi w odizolowanym labie bez dostępu z Internetu. To miesięczny cykl. Ten wynik znalazł dopiero skan z poświadczeniami.' }),
      row('prn', ['PRN03', 'Self-signed certificate (3.1)'], 'acc', { en: 'Below 4.0 and the host is not reachable from the Internet, so under item 4 we accept and record it.', pl: 'Poniżej 4.0 i host nieosiągalny z Internetu, więc według punktu 4 akceptujemy i zapisujemy.' }),
    ] },
    { id: 'q', type: 'form', wide: true, title: { en: 'Questions', pl: 'Pytania' }, fields: [
      { key: 'miss', kind: 'select', label: { en: 'For LAB07, what was the result of scan 1?', pl: 'Jaki był wynik skanu 1 dla LAB07?' }, options: opt(['fn', 'A false negative'], ['fp', 'A false positive'], ['tn', 'A true negative'], ['tp', 'A true positive']), answer: 'fn', why: { en: 'The vulnerability exists (scan 2 confirmed it), yet scan 1 did not report it. A missed real vulnerability is a false negative. A false positive is the opposite, as with FS02.', pl: 'Podatność istnieje (potwierdził ją skan 2), a skan 1 jej nie zgłosił. Przeoczona prawdziwa podatność to false negative. False positive to odwrotność, jak przy FS02.' } },
      { key: 'why2', kind: 'select', label: { en: 'Why did only the credentialed scan find the LAB07 issue?', pl: 'Dlaczego problem LAB07 znalazł tylko skan z poświadczeniami?' }, options: opt(['login', 'It signs in and checks installed software, not only open ports'], ['fast', 'It scans more ports per second'], ['ext', 'It runs from outside the firewall'], ['agent', 'It installs an agent that blocks attacks']), answer: 'login', why: { en: 'The PDF reader does not listen on any port, so a scan from the outside cannot see it. A credentialed scan signs in to the host and reads the list of installed software and its versions.', pl: 'Czytnik PDF nie nasłuchuje na żadnym porcie, więc skan z zewnątrz go nie widzi. Skan z poświadczeniami loguje się na host i czyta listę zainstalowanych programów i ich wersji.' } },
      { key: 'verify', kind: 'select', label: { en: 'WEB01 was patched on Tuesday. What must happen before the finding is closed?', pl: 'WEB01 dostał poprawkę we wtorek. Co musi się stać, zanim wynik zostanie zamknięty?' }, options: opt(['rescan', 'A rescan of WEB01 shows the finding is gone'], ['ticket', 'The administrator marks the change ticket as done'], ['wait', 'Nothing more, the patch was installed'], ['pentest', 'A full penetration test of the company']), answer: 'rescan', why: { en: 'Item 5 of the policy: a fix counts only after a rescan. The patch might have failed to install or might need a restart. Closing the ticket is only a claim.', pl: 'Punkt 5 polityki: naprawa liczy się dopiero po ponownym skanie. Poprawka mogła się nie zainstalować albo wymagać restartu. Zamknięcie zgłoszenia to tylko deklaracja.' } },
    ] },
  ],
  explain: { en: '**Validation** first, then priorities. A non-credentialed scan sees only what responds on the network and often guesses from banners. That is why it produces false positives (FS02) and false negatives (LAB07). A credentialed scan signs in to the host and reads the installed software.\n\nPriority is not CVSS alone. **Exposure** counts too: a medium finding on an Internet-facing host (VPN01) comes before a high finding in an isolated lab (LAB07).\n\nA fix is confirmed by a **rescan**, not by the administrator\'s word.', pl: 'Najpierw **walidacja**, potem priorytety. Skan bez poświadczeń widzi tylko to, co odpowiada w sieci, i często zgaduje po banerach. Dlatego daje false positives (FS02) i false negatives (LAB07). Skan z poświadczeniami loguje się na host i czyta zainstalowane oprogramowanie.\n\nPriorytet to nie sam CVSS. Liczy się też **ekspozycja**: średni wynik na hoście z Internetu (VPN01) idzie przed wysokim wynikiem w odizolowanym labie (LAB07).\n\nNaprawę potwierdza **ponowny skan**, nie deklaracja administratora.' },
}
