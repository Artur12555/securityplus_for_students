// Repeats email-security (11) and web-attacks (13): read logs and decide what happened. New here: a SIEM alert queue
// on a Wednesday morning, five alerts from different rules, and for each one the analyst decides true or false
// positive and what to do with it (escalate, close with a note, close and tune the rule). The evidence sits in the
// source logs, not in the alert. One true positive was already stopped by a control, one false positive repeats every
// week, one only looks like brute force. Kept at Security+ depth: no query language, no rule syntax.
const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const verdict = { key: 'verdict', label: 'Verdict', options: opt(['tp', 'True positive'], ['fp', 'False positive']) }
const action = { key: 'action', label: 'Action', options: opt(['esc', 'Escalate to incident response'], ['close', 'Close with a note'], ['tune', 'Close and tune the rule']) }
const row = (key, cells, v, a, why) => ({ key, cells, answer: { verdict: v, action: a }, why })
const ATT = '198.51.100.77', PHISH = 'halden-payrnents.example'
export default {
  id: 'siem-triage', title: 'Triage the SIEM alert queue', titlePl: 'Kolejka alertów w SIEM', day: 4, modules: [12], objectives: ['4.4', '4.8'], domain: 4, minutes: 10, difficulty: 2,
  brief: {
    en: 'You start the morning shift in the security operations team of **Halden Logistics** on Wednesday 16 December 2026. Five alerts wait in the queue of SIEM01. Select the devices to open their logs.\n\n---\n\n1. For each alert, decide whether it is a true positive or a false positive.\n2. Choose the action for each alert according to the SOC runbook.\n3. Answer the question.',
    pl: 'Zaczynasz poranną zmianę w zespole bezpieczeństwa **Halden Logistics** w środę 16 grudnia 2026. W kolejce SIEM01 czeka pięć alertów. Wybierz urządzenie, żeby otworzyć jego logi.\n\n1. Przy każdym alercie zdecyduj, czy to true positive, czy false positive.\n2. Wybierz działanie dla każdego alertu zgodnie z runbookiem SOC.\n3. Odpowiedz na pytanie.',
  },
  exam: { title: 'Security monitoring', zones: [{ label: 'Edge', x: 2, y: 4, w: 30, h: 92 }, { label: 'Internal 10.10.0.0/16', x: 68, y: 4, w: 30, h: 92 }], nodes: [
    { id: 'vpn', label: 'VPN gateway', icon: 'firewall', x: 16, y: 20, tabs: [{ label: 'Sign-in log', panel: 'vpnlog' }] },
    { id: 'mail', label: 'Mail gateway', icon: 'mail', x: 16, y: 50, tabs: [{ label: 'Message log', panel: 'maillog' }] },
    { id: 'proxy', label: 'Web proxy', icon: 'globe', x: 16, y: 80, tabs: [{ label: 'Access log', panel: 'proxylog' }] },
    { id: 'siem', label: 'SIEM01', icon: 'log', x: 50, y: 50, tabs: [{ label: 'Alert queue', panel: 'alerts' }, { label: 'SOC runbook', panel: 'runbook' }] },
    { id: 'dc', label: 'DC01', icon: 'server', x: 84, y: 20, tabs: [{ label: 'Security log', panel: 'dclog' }] },
    { id: 'edr', label: 'EDR console', icon: 'alert', x: 84, y: 50, tabs: [{ label: 'Detections', panel: 'edrlog' }] },
    { id: 'vs', label: 'VS01 10.10.99.20', icon: 'checklist', x: 84, y: 80, tabs: [{ label: 'Asset record', panel: 'vsrec' }] } ],
  links: [['vpn', 'siem'], ['mail', 'siem'], ['proxy', 'siem'], ['dc', 'siem'], ['edr', 'siem'], ['vs', 'siem']], tools: [{ label: 'Question', panel: 'q' }] },
  panels: [
    { id: 'alerts', type: 'grid', wide: true, title: { en: 'SIEM01 alert queue', pl: 'Kolejka alertów SIEM01' }, head: [{ en: 'Alert', pl: 'Alert' }, { en: 'Time', pl: 'Czas' }, { en: 'Rule and detail', pl: 'Reguła i szczegóły' }], cols: [verdict, action], rows: [
      row('a1', ['SIEM-4411', '01:12', 'Port scan: 10.10.99.20 probed 1240 ports on 86 hosts. This rule fired on 18, 25 Nov and 2, 9 Dec, every time for 10.10.99.20.'], 'fp', 'tune', { en: 'VS01 is an authorized vulnerability scanner with a weekly scan on Wednesdays from 01:00 to 03:00. The same harmless cause repeats every week, so the alert is closed and the rule is tuned (an exception for VS01 during the scan window). Just closing it would leave this noise every Wednesday.', pl: 'VS01 to autoryzowany skaner podatności z cotygodniowym skanem w środy 01:00 do 03:00. Ten sam niegroźny powód powtarza się co tydzień, więc alert się zamyka, a regułę stroi (wyjątek dla VS01 w oknie skanu). Samo zamknięcie zostawiłoby ten szum na każdą środę.' }),
      row('a2', ['SIEM-4415', '06:58', `Password spraying: ${ATT} failed against 40 VPN accounts, 1 success`], 'tp', 'esc', { en: `One address, one password against many accounts and one hit: m.krol signed in from ${ATT} at 06:58:40, and at 06:59 opened a share on FS01 from the VPN pool. The attacker is inside the network, so this is an incident to escalate.`, pl: `Jeden adres, jedno hasło na wiele kont i jedno trafienie: m.krol zalogował się z ${ATT} o 06:58:40, a o 06:59 z puli VPN otworzył udział na FS01. Atakujący jest w sieci, więc to incydent do eskalacji.` }),
      row('a3', ['SIEM-4417', '08:01', 'Brute force: 5 failed logons for a.lis on WS-12 in 30 seconds'], 'fp', 'close', { en: 'Five wrong passwords from her own workstation WS-12, then a password reset by the help desk (HD-2291) and a successful logon from the same workstation. That is a password forgotten after leave, not an attack. The cause is one-off, so a note is enough, with no rule tuning.', pl: 'Pięć błędnych haseł z jej własnej stacji WS-12, potem reset hasła przez helpdesk (HD-2291) i udane logowanie z tej samej stacji. To zapomniane hasło po urlopie, nie atak. Powód jest jednorazowy, więc wystarczy notatka, bez strojenia reguły.' }),
      row('a4', ['SIEM-4418', '08:16', 'Malware: Trojan detected in invoice.zip on WS-22'], 'tp', 'close', { en: 'The malware was real, so this is a true positive. EDR quarantined the file on download, and invoice.exe never ran. The runbook says to close with a note a true positive that a security control stopped when nothing ran.', pl: 'Malware był prawdziwy, więc to true positive. EDR poddał plik kwarantannie przy pobraniu, a invoice.exe nigdy się nie uruchomił. Runbook każe zamknąć z notatką true positive zatrzymany przez zabezpieczenie, gdy nic nie zostało uruchomione.' }),
      row('a5', ['SIEM-4422', '09:44', `User report: phishing from invoices@${PHISH} (12 recipients)`], 'tp', 'esc', { en: `The domain ${PHISH} impersonates halden-payments (rn instead of m). The proxy log shows a POST from WS-31 to the sign-in page of this domain, which means someone entered a password there. This must be escalated.`, pl: `Domena ${PHISH} podszywa się pod halden-payments (rn zamiast m). Log proxy pokazuje POST z WS-31 na stronę logowania tej domeny, czyli ktoś wpisał tam hasło. To trzeba eskalować.` }),
    ] },
    { id: 'runbook', type: 'doc', title: { en: 'SOC runbook: closing alerts', pl: 'Runbook SOC: zamykanie alertów' }, body: {
      en: '**Halden Logistics SOC runbook, alert handling**\n\n1. Check every alert against the source logs before you decide.\n2. **Escalate** a true positive to incident response unless rule 3 applies.\n3. **Close with a note** a true positive that a security control stopped before anything ran or any account was used.\n4. **Close with a note** a false positive with a one-off cause.\n5. **Close and tune the rule** when a false positive has a known, harmless cause that repeats.',
      pl: '**Runbook SOC Halden Logistics, obsługa alertów**\n\n1. Każdy alert sprawdź w logach źródłowych, zanim zdecydujesz.\n2. **Eskaluj** true positive do zespołu reagowania, chyba że pasuje punkt 3.\n3. **Zamknij z notatką** true positive, który zabezpieczenie zatrzymało, zanim cokolwiek się uruchomiło albo ktoś użył konta.\n4. **Zamknij z notatką** false positive z jednorazową przyczyną.\n5. **Zamknij i dostrój regułę**, gdy false positive ma znaną, nieszkodliwą przyczynę, która się powtarza.' } },
    { id: 'vpnlog', type: 'logs', wide: true, title: { en: 'VPN gateway sign-in log', pl: 'Log logowań bramy VPN' }, columns: ['time', 'account', 'source IP', 'result'], rows: [
      ['06:31:12', 'j.lis', '192.0.2.140', 'Success, MFA approved'],
      ['06:57:10 to 06:58:39', '40 different accounts, 1 attempt each', ATT, 'Failed: wrong password'],
      ['06:58:40', 'm.krol', ATT, 'Success, MFA approved'],
      ['06:59:05', 'm.krol', ATT, 'Session started, address 10.10.200.14'],
      ['07:40:51', 't.nowak', '192.0.2.77', 'Success, MFA approved'],
    ] },
    { id: 'dclog', type: 'logs', wide: true, title: { en: 'DC01 security log', pl: 'Log zabezpieczeń DC01' }, columns: ['time', 'account', 'from', 'event'], rows: [
      ['06:59:20', 'm.krol', '10.10.200.14 (VPN pool)', 'Logon to FS01, share \\\\FS01\\Contracts'],
      ['07:58:10 to 07:58:40', 'a.lis', 'WS-12 (assigned to a.lis)', '5 failed logons: bad password'],
      ['08:00:02', 'helpdesk.k', 'HD01', 'Password reset for a.lis, ticket HD-2291 "back from leave, forgot password"'],
      ['08:01:15', 'a.lis', 'WS-12 (assigned to a.lis)', 'Logon success'],
    ] },
    { id: 'maillog', type: 'logs', wide: true, title: { en: 'Mail gateway message log', pl: 'Log wiadomości bramy pocztowej' }, columns: ['time', 'from', 'to', 'subject', 'result'], rows: [
      ['08:14:30', 'ap@nordfrakt.example', 't.nowak', 'Invoice 2026-1188 (invoice.zip)', 'Delivered'],
      ['09:10:05', `invoices@${PHISH}`, '12 recipients', 'Your payment portal password expires today', 'Delivered, link to https://' + PHISH + '/login'],
      ['09:44:12', 'j.lis', 'phishing report', `Reported message from invoices@${PHISH}`, 'Report received'],
    ] },
    { id: 'proxylog', type: 'logs', wide: true, title: { en: 'Web proxy access log', pl: 'Log dostępu proxy' }, columns: ['time', 'client', 'method', 'URL', 'status'], rows: [
      ['09:11:40', 'WS-14', 'GET', `https://${PHISH}/login`, '200'],
      ['09:12:02', 'WS-31', 'GET', `https://${PHISH}/login`, '200'],
      ['09:12:31', 'WS-31', 'POST', `https://${PHISH}/login`, '302 to /thank-you'],
      ['09:15:08', 'WS-22', 'GET', 'https://www.nordfrakt.example/tracking', '200'],
    ] },
    { id: 'edrlog', type: 'logs', wide: true, title: { en: 'EDR detections', pl: 'Wykrycia EDR' }, columns: ['time', 'host', 'detection', 'file', 'action'], rows: [
      ['08:16:02', 'WS-22', 'Trojan', 'C:\\Users\\t.nowak\\Downloads\\invoice.zip > invoice.exe', 'Quarantined on download, process never started'],
      ['08:30:00', 'WS-22', 'Signature update', '-', 'Completed'],
    ] },
    { id: 'vsrec', type: 'doc', title: { en: 'Asset record: VS01', pl: 'Karta zasobu: VS01' }, body: {
      en: '| | |\n|---|---|\n| Host | VS01, 10.10.99.20 |\n| Role | Vulnerability scanner (authorised) |\n| Owner | Security team |\n| Schedule | Weekly scan of 10.10.0.0/16, Wednesdays 01:00 to 03:00 |',
      pl: '| | |\n|---|---|\n| Host | VS01, 10.10.99.20 |\n| Rola | Skaner podatności (autoryzowany) |\n| Właściciel | Zespół bezpieczeństwa |\n| Harmonogram | Cotygodniowy skan 10.10.0.0/16, środy 01:00 do 03:00 |' } },
    { id: 'q', type: 'form', title: { en: 'Question', pl: 'Pytanie' }, fields: [
      { key: 'proof', kind: 'select', label: { en: 'Which log shows that a user gave a password to the phishing site?', pl: 'Który log pokazuje, że użytkownik podał hasło na stronie phishingowej?' }, options: opt(['proxy', 'Web proxy access log'], ['mail', 'Mail gateway message log'], ['edr', 'EDR detections'], ['dc', 'DC01 security log']), answer: 'proxy', why: { en: 'Only the proxy sees what the workstation sent to the site. A POST from WS-31 to /login is a submitted form. The mail gateway only knows that the message was delivered, and EDR and DC01 do not see this site.', pl: 'Tylko proxy widzi, co stacja wysłała do strony. POST z WS-31 na /login to wysłany formularz. Brama pocztowa wie tylko, że wiadomość doszła, a EDR i DC01 tej strony nie widzą.' } },
    ] },
  ],
  explain: { en: 'An alert is only a **hypothesis**. The decision comes from the source log: who, from where, and what happened next.\n\nA true positive does not always mean escalation. Malware quarantined before it ran is real, but already contained. A false positive also comes in two variants: a one-off (a forgotten password) you close with a note, and a recurring one (a scheduled scanner) you close and then tune the rule so it does not flood the queue.\n\nPassword spraying differs from brute force: one password against many accounts and few attempts per account, so account lockouts will not kick in. Every successful sign-in from that address counts.', pl: 'Alert to dopiero **hipoteza**. Decyzję daje log źródłowy: kto, skąd, co dalej się stało.\n\nTrue positive nie zawsze oznacza eskalację. Malware zatrzymany w kwarantannie przed uruchomieniem jest prawdziwy, ale już opanowany. False positive też ma dwa warianty: jednorazowy (zapomniane hasło) zamykasz z notatką, a powtarzalny (zaplanowany skaner) zamykasz i stroisz regułę, żeby nie zasypywał kolejki.\n\nPassword spraying różni się od brute force: jedno hasło na wiele kont, mało prób na konto, więc blokady kont nie zadziałają. Liczy się każde udane logowanie z tego adresu.' },
}
