// Repeats malware-outbreak (10): find where an infection started from several hosts. New here: ransomware on a file
// share, patient zero is read from the file audit (account, client, time) and the EDR process tree instead of command
// prompts, persistence is a scheduled task, spread is a remote service, and the student picks how to contain (isolate,
// do not power off), which copy to restore from (RPO and immutability) and the order of the response.
const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const it = (id, en, pl, why) => ({ id, label: { en, pl }, why })
const FIN = '\\\\FS02\\Finance\\'
export default {
  id: 'ransomware-triage', title: 'Triage a ransomware attack', titlePl: 'Ransomware na udziale plików', day: 4, modules: [12, 13], objectives: ['4.8', '2.4'], domain: 4, minutes: 12, difficulty: 3,
  brief: {
    en: 'At 07:06 a user of **Halden Logistics** reported that the files on the Finance share of FS02 have the extension `.hldlock` and every folder holds a file README_RESTORE.txt. Three workstations of the finance team map this share. Select the devices to open their consoles.\n\n---\n\n1. Find where the attack started and how it got in.\n2. Answer the questions about containment and recovery.\n3. Put the response steps in the correct order.',
    pl: 'O 07:06 pracownica **Halden Logistics** zgłosiła, że pliki na udziale Finance serwera FS02 mają rozszerzenie `.hldlock`, a w każdym folderze leży plik README_RESTORE.txt. Ten udział mają podpięty trzy stacje zespołu finansów. Wybierz urządzenie, żeby otworzyć jego konsolę.\n\n1. Ustal, gdzie zaczął się atak i jak się dostał.\n2. Odpowiedz na pytania o izolację i odtworzenie.\n3. Ustaw kroki reakcji we właściwej kolejności.',
  },
  exam: { title: 'Finance team', zones: [{ label: 'Finance workstations 10.10.20.0/24', x: 2, y: 4, w: 30, h: 92 }, { label: 'Servers 10.10.30.0/24', x: 62, y: 4, w: 36, h: 92 }], nodes: [
    { id: 'ws14', label: 'WS-14', icon: 'pc', x: 16, y: 20, tabs: [{ label: 'EDR timeline', panel: 'edr', match: 'WS-14' }, { label: 'Scheduled tasks', panel: 'tasks', match: 'WS-14' }] },
    { id: 'ws31', label: 'WS-31', icon: 'pc', x: 16, y: 50, tabs: [{ label: 'EDR timeline', panel: 'edr', match: 'WS-31' }, { label: 'Scheduled tasks', panel: 'tasks', match: 'WS-31' }] },
    { id: 'ws35', label: 'WS-35', icon: 'pc', x: 16, y: 80, tabs: [{ label: 'EDR timeline', panel: 'edr', match: 'WS-35' }, { label: 'Scheduled tasks', panel: 'tasks', match: 'WS-35' }] },
    { id: 'sw', label: 'Core switch', icon: 'switch', x: 47, y: 50 },
    { id: 'fs', label: 'FS02', icon: 'server', x: 80, y: 20, tabs: [{ label: 'File audit', panel: 'audit' }] }, { id: 'mail', label: 'Mail gateway', icon: 'mail', x: 80, y: 50 },
    { id: 'bkp', label: 'BKP01', icon: 'archive', x: 80, y: 80, tabs: [{ label: 'Backup jobs', panel: 'backup' }] } ],
  links: [['ws14', 'sw'], ['ws31', 'sw'], ['ws35', 'sw'], ['sw', 'fs'], ['sw', 'mail'], ['sw', 'bkp']], tools: [{ label: 'Questions', panel: 'q' }, { label: 'Response plan', panel: 'steps' }] },
  panels: [
    { id: 'audit', type: 'logs', wide: true, title: { en: 'FS02 file audit, Finance share', pl: 'Audyt plików FS02, udział Finance' }, columns: ['time', 'client', 'account', 'action', 'object'], rows: [
      ['02:00:04', 'BKP01 (10.10.30.70)', 'svc-backup', 'Read', FIN + '* (4120 files)'],
      ['06:29:58', 'WS-14 (10.10.20.14)', 'a.nowak', 'Open', FIN + 'Budget\\Q4 plan.xlsx'],
      ['06:30:12', 'WS-14 (10.10.20.14)', 'a.nowak', 'Rename', FIN + 'Budget\\Q4 plan.xlsx > Q4 plan v2.xlsx'],
      ['06:41:03', 'WS-31 (10.10.20.31)', 'm.krol', 'Write', FIN + 'Invoices\\2026-11\\INV-4471.pdf.hldlock'],
      ['06:41:03', 'WS-31 (10.10.20.31)', 'm.krol', 'Delete', FIN + 'Invoices\\2026-11\\INV-4471.pdf'],
      ['06:41:05', 'WS-31 (10.10.20.31)', 'm.krol', 'Create', FIN + 'Invoices\\README_RESTORE.txt'],
      ['06:41:06 to 06:48:51', 'WS-31 (10.10.20.31)', 'm.krol', 'Write, Delete', FIN + 'Invoices\\* (812 files)'],
      ['06:52:10', 'WS-35 (10.10.20.35)', 'j.lis', 'Write', FIN + 'Payroll\\2026-12\\list.xlsx.hldlock'],
      ['06:52:11', 'WS-35 (10.10.20.35)', 'j.lis', 'Create', FIN + 'Payroll\\README_RESTORE.txt'],
      ['06:52:12 to 07:04:40', 'WS-35 (10.10.20.35)', 'j.lis', 'Write, Delete', FIN + 'Payroll\\* (1307 files)'],
      ['07:05:33', 'WS-14 (10.10.20.14)', 'a.nowak', 'Open', FIN + 'Invoices\\README_RESTORE.txt'],
    ] },
    { id: 'edr', type: 'logs', wide: true, title: { en: 'EDR process timeline', pl: 'Oś czasu procesów EDR' }, columns: ['time', 'host', 'process', 'parent', 'detail'], rows: [
      ['06:29:55', 'WS-14', 'EXCEL.EXE', 'explorer.exe', 'opened ' + FIN + 'Budget\\Q4 plan.xlsx'],
      ['07:05:31', 'WS-14', 'notepad.exe', 'explorer.exe', 'opened ' + FIN + 'Invoices\\README_RESTORE.txt'],
      ['06:35:40', 'WS-31', 'WINWORD.EXE', 'OUTLOOK.EXE', 'opened attachment Remittance_Dec.docm from billing@halden-payments.example'],
      ['06:35:52', 'WS-31', 'powershell.exe', 'WINWORD.EXE', '-nop -w hidden -enc SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoA... (download from 198.51.100.66)'],
      ['06:36:20', 'WS-31', 'svcupd.exe', 'powershell.exe', 'C:\\Users\\m.krol\\AppData\\Roaming\\upd\\svcupd.exe'],
      ['06:38:02', 'WS-31', 'schtasks.exe', 'svcupd.exe', '/create /tn SystemHealthCheck /sc onlogon /tr C:\\Users\\m.krol\\AppData\\Roaming\\upd\\svcupd.exe'],
      ['06:39:15', 'WS-31', 'vssadmin.exe', 'svcupd.exe', 'delete shadows /all /quiet'],
      ['06:41:00', 'WS-31', 'svcupd.exe', 'powershell.exe', 'mass file writes to ' + FIN + 'Invoices'],
      ['06:49:30', 'WS-31', 'svcupd.exe', 'powershell.exe', 'SMB to 10.10.20.35 ADMIN$, copied svcupd.exe, created service "updsvc"'],
      ['06:12:44', 'WS-35', 'OUTLOOK.EXE', 'explorer.exe', 'user j.lis signed in, mail client started'],
      ['06:49:31', 'WS-35', 'svcupd.exe', 'services.exe', 'service "updsvc" installed remotely from 10.10.20.31'],
      ['06:52:10', 'WS-35', 'svcupd.exe', 'services.exe', 'mass file writes to ' + FIN + 'Payroll'],
    ] },
    { id: 'tasks', type: 'logs', wide: true, title: { en: 'Scheduled tasks', pl: 'Zaplanowane zadania' }, columns: ['host', 'task', 'trigger', 'action', 'created', 'author'], rows: [
      ['WS-14', 'HaldenInventorySync', 'Daily 07:00', 'C:\\Program Files\\Halden\\InvSync\\sync.exe', '03/02/2026', 'HALDEN\\it-admin'],
      ['WS-14', 'DiskCleanupWeekly', 'Sundays 22:00', 'C:\\Windows\\System32\\cleanmgr.exe /sagerun:1', '11/20/2025', 'HALDEN\\it-admin'],
      ['WS-31', 'HaldenInventorySync', 'Daily 07:00', 'C:\\Program Files\\Halden\\InvSync\\sync.exe', '03/02/2026', 'HALDEN\\it-admin'],
      ['WS-31', 'DiskCleanupWeekly', 'Sundays 22:00', 'C:\\Windows\\System32\\cleanmgr.exe /sagerun:1', '11/20/2025', 'HALDEN\\it-admin'],
      ['WS-31', 'SystemHealthCheck', 'At log on', 'C:\\Users\\m.krol\\AppData\\Roaming\\upd\\svcupd.exe', '12/16/2026 06:38', 'HALDEN\\m.krol'],
      ['WS-35', 'HaldenInventorySync', 'Daily 07:00', 'C:\\Program Files\\Halden\\InvSync\\sync.exe', '03/02/2026', 'HALDEN\\it-admin'],
      ['WS-35', 'DiskCleanupWeekly', 'Sundays 22:00', 'C:\\Windows\\System32\\cleanmgr.exe /sagerun:1', '11/20/2025', 'HALDEN\\it-admin'],
    ] },
    { id: 'backup', type: 'logs', wide: true, title: { en: 'BKP01 jobs for FS02 Finance', pl: 'Zadania BKP01 dla FS02 Finance' }, columns: ['copy', 'taken', 'type', 'storage', 'status'], rows: [
      ['Finance-nightly', '12/16/2026 02:00-02:41', 'Full', 'Immutable object storage, lock 30 days', 'Success'],
      ['Finance-nightly', '12/15/2026 02:00-02:39', 'Full', 'Immutable object storage, lock 30 days', 'Success'],
      ['FS02 snapshot', '12/15/2026 18:00', 'Volume snapshot', 'On FS02', 'Available'],
      ['FS02 snapshot', '12/15/2026 12:00', 'Volume snapshot', 'On FS02', 'Available'],
    ] },
    { id: 'q', type: 'form', wide: true, title: { en: 'Questions', pl: 'Pytania' }, fields: [
      { key: 'pz', kind: 'select', label: { en: 'Which host is patient zero?', pl: 'Który host jest pacjentem zero?' }, options: opt(['ws14', 'WS-14'], ['ws31', 'WS-31'], ['ws35', 'WS-35'], ['fs02', 'FS02']), answer: 'ws31', why: { en: 'The first encrypted file came from WS-31 at 06:41. EDR shows the whole chain there starting at 06:35: the attachment, PowerShell, svcupd.exe. WS-35 got the malware only at 06:49, from WS-31. FS02 is a victim, the encryption ran over the share from the clients.', pl: 'Pierwszy zaszyfrowany plik pochodzi z WS-31 o 06:41. EDR pokazuje tam cały łańcuch od 06:35: załącznik, PowerShell, svcupd.exe. WS-35 dostał malware dopiero o 06:49 od WS-31. FS02 to ofiara, szyfrowanie szło przez udział z klientów.' } },
      { key: 'vector', kind: 'select', label: { en: 'How did the ransomware enter the company?', pl: 'Jak ransomware dostał się do firmy?' }, options: opt(['macro', 'A macro in an email attachment'], ['rdp', 'Exposed RDP'], ['usb', 'An infected USB drive'], ['exploit', 'An exploit against the file server']), answer: 'macro', why: { en: 'WINWORD.EXE, launched by OUTLOOK.EXE, opened Remittance_Dec.docm (.docm is a macro-enabled document) and immediately started PowerShell.', pl: 'WINWORD.EXE uruchomiony przez OUTLOOK.EXE otworzył Remittance_Dec.docm (.docm to dokument z makrami) i od razu uruchomił PowerShell.' } },
      { key: 'task', kind: 'select', label: { en: 'Which scheduled task on WS-31 is persistence of the malware?', pl: 'Które zadanie na WS-31 to persistence malware?' }, options: opt(['health', 'SystemHealthCheck'], ['inv', 'HaldenInventorySync'], ['disk', 'DiskCleanupWeekly'], ['none', 'None of them']), answer: 'health', why: { en: 'SystemHealthCheck runs svcupd.exe from the user profile at every logon. It was created at 06:38, and the process that created it was svcupd.exe. The other two tasks exist on every workstation and their author is it-admin.', pl: 'SystemHealthCheck uruchamia svcupd.exe z profilu użytkownika przy każdym logowaniu. Powstało o 06:38, a utworzył je proces svcupd.exe. Dwa pozostałe zadania są na wszystkich stacjach i mają autora it-admin.' } },
      { key: 'iso', kind: 'multi', label: { en: 'Which workstations must be isolated now?', pl: 'Które stacje trzeba teraz odizolować?' }, options: opt(['ws14', 'WS-14'], ['ws31', 'WS-31'], ['ws35', 'WS-35']), answer: ['ws31', 'ws35'], why: { en: 'Both are running svcupd.exe and both encrypted files. WS-14 only opened a file from the share and the README, and there is no malicious process on it.', pl: 'Na obu działa svcupd.exe i oba szyfrowały pliki. WS-14 tylko otworzył plik z udziału i README, nie ma tam złośliwego procesu.' } },
      { key: 'how', kind: 'select', label: { en: 'How should WS-31 be contained FIRST?', pl: 'Jak NAJPIERW powstrzymać WS-31?' }, options: opt(['iso', 'Isolate it from the network and leave it powered on'], ['off', 'Shut it down'], ['wipe', 'Reimage it'], ['scan', 'Run a full antivirus scan']), answer: 'iso', why: { en: 'Isolation stops the encryption of the share and any further spread. A computer that stays powered on keeps its RAM, which may hold keys and traces of the process. Shutting it down destroys them, reimaging erases the evidence, and a scan takes time while the encryption is still running.', pl: 'Izolacja zatrzymuje szyfrowanie udziału i dalsze rozprzestrzenianie. Włączony komputer zachowuje pamięć RAM, w której mogą być klucze i ślady procesu. Wyłączenie je niszczy, reinstalacja kasuje dowody, a skan trwa, gdy szyfrowanie wciąż idzie.' } },
      { key: 'copy', kind: 'select', label: { en: 'Which copy should be used to restore the Finance share?', pl: 'Z której kopii odtworzyć udział Finance?' }, options: opt(['n16', 'Finance-nightly 12/16 02:00'], ['n15', 'Finance-nightly 12/15 02:00'], ['s18', 'FS02 snapshot 12/15 18:00'], ['pay', 'None, pay the ransom for the decryptor']), answer: 'n16', why: { en: 'It is the newest copy from before the attack (06:41), so the least data is lost (RPO). It is stored on immutable storage, which the ransomware could not encrypt. The 18:00 snapshot is older and is stored on the attacked server. Paying the ransom guarantees nothing.', pl: 'To najnowsza kopia sprzed ataku (06:41), więc traci się najmniej danych (RPO). Leży na niezmiennym magazynie, którego ransomware nie mógł zaszyfrować. Migawka z 18:00 jest starsza i leży na zaatakowanym serwerze. Okup niczego nie gwarantuje.' } },
    ] },
    { id: 'steps', type: 'order', title: { en: 'Response steps', pl: 'Kroki reakcji' }, items: [
      it('rest', 'Restore the Finance share from the backup and watch for new encrypted files', 'Odtworzenie udziału Finance z kopii i obserwacja nowych zaszyfrowanych plików', { en: 'Recovery: only once nothing is encrypting anymore, otherwise the restored files will be encrypted again.', pl: 'Recovery: dopiero gdy nic już nie szyfruje, inaczej odtworzone pliki zostaną zaszyfrowane ponownie.' }),
      it('les', 'Block .docm attachments from outside and review local admin rights', 'Blokada załączników .docm z zewnątrz i przegląd lokalnych uprawnień administratora', { en: 'Lessons learned: fixes after the incident so that the same path does not work a second time.', pl: 'Lessons learned: poprawki po incydencie, żeby ta sama droga nie zadziałała drugi raz.' }),
      it('iso', 'Isolate WS-31 and WS-35 from the network', 'Odizolowanie WS-31 i WS-35 od sieci', { en: 'Containment: it stops the encryption and the spread, so it comes first.', pl: 'Containment: zatrzymuje szyfrowanie i rozprzestrzenianie, więc idzie pierwsze.' }),
      it('era', 'Remove svcupd.exe, the task and the service, and reset the credentials of m.krol and j.lis', 'Usunięcie svcupd.exe, zadania i usługi oraz reset poświadczeń m.krol i j.lis', { en: 'Eradication: after the evidence is preserved, because removal destroys traces.', pl: 'Eradication: po zabezpieczeniu dowodów, bo usuwanie niszczy ślady.' }),
      it('img', 'Capture memory and disk images of WS-31 and WS-35', 'Zrzut pamięci i obrazów dysków WS-31 i WS-35', { en: 'Evidence preservation: after isolation but before cleanup. Memory is lost when the computer is powered off.', pl: 'Zabezpieczenie dowodów: po izolacji, ale przed czyszczeniem. Pamięć znika po wyłączeniu komputera.' }),
    ], answer: ['iso', 'img', 'era', 'rest', 'les'] },
  ],
  explain: { en: 'Patient zero is identified by the **account, client and time** in the file audit: the first .hldlock file was written by m.krol from WS-31 at 06:41, and WS-35 started 11 minutes later. EDR confirms the direction: on WS-35 the malware was started by a service created remotely from 10.10.20.31.\n\nTwo traps. WS-14 also renamed a file on the share, but that is ordinary work on the budget, with no .hldlock extension. svc-backup read thousands of files at 02:00, but that is the nightly backup that is later used for the restore.\n\nThe order: **isolation, evidence, removal, restore, lessons learned**. The computer is not shut down right away, because RAM is the most volatile evidence.', pl: 'Pacjenta zero wskazują **konto, klient i czas** w audycie plików: pierwszy plik .hldlock zapisał m.krol z WS-31 o 06:41, a WS-35 zaczął 11 minut później. EDR potwierdza kierunek: na WS-35 malware uruchomiła usługa założona zdalnie z 10.10.20.31.\n\nDwie pułapki. WS-14 też zmieniał nazwę pliku na udziale, ale to zwykła praca nad budżetem, bez rozszerzenia .hldlock. svc-backup czytał tysiące plików o 02:00, ale to nocna kopia, z której później się odtwarza.\n\nKolejność: **izolacja, dowody, usunięcie, odtworzenie, wnioski**. Komputera nie wyłącza się od razu, bo pamięć RAM to najbardziej ulotny dowód.' },
}
