const it = (id, en, pl, why) => ({ id, label: { en, pl }, why })
const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
export default {
  id: 'incident-response', title: 'Incident response and evidence', titlePl: 'Reagowanie na incydent i dowody', day: 4, modules: [12], objectives: ['4.7', '4.8'], domain: 4, minutes: 8, difficulty: 2,
  brief: {
    en: 'Ransomware has been found on a file server at **Halden Logistics**. The case may go to court.\n\n---\n\n1. Put the response activities in the correct order.\n2. Put the evidence sources in the order of collection, starting with the MOST volatile.\n3. Complete the evidence handling form.',
    pl: 'Na serwerze plików **Halden Logistics** wykryto ransomware. Sprawa może trafić do sądu.\n\n1. Ustaw działania we właściwej kolejności.\n2. Ustaw źródła dowodów w kolejności zbierania, od NAJBARDZIEJ ulotnego.\n3. Uzupełnij formularz postępowania z dowodami.',
  },
  exam: { title: 'Incident on FILE02', zones: [{ label: 'Security operations', x: 2, y: 4, w: 30, h: 50 }, { label: 'Server room', x: 38, y: 4, w: 60, h: 50 }, { label: 'Forensic lab', x: 2, y: 62, w: 96, h: 34 }], nodes: [
    { id: 'siem', label: 'SIEM', icon: 'log', x: 16, y: 28, tabs: [{ label: 'Response playbook', panel: 'phases' }] },
    { id: 'fs', label: 'FILE02 (encrypted)', icon: 'server', x: 58, y: 28, tabs: [{ label: 'Evidence sources', panel: 'vol' }] }, { id: 'tape', label: 'Tape library', icon: 'archive', x: 87, y: 28 },
    { id: 'kit', label: 'Forensic workstation', icon: 'laptop', x: 30, y: 80, tabs: [{ label: 'Evidence handling', panel: 'form' }] }, { id: 'locker', label: 'Evidence locker', icon: 'archive', x: 72, y: 80 } ],
    links: [['siem', 'fs'], ['fs', 'tape'], ['fs', 'kit'], ['kit', 'locker']] },
  panels: [
    { id: 'phases', type: 'order', title: { en: 'Response activities', pl: 'Działania' }, items: [
      it('rec', 'Restore data from a clean backup and monitor the server', 'Odtworzenie danych z czystej kopii i monitorowanie serwera', { en: 'Recovery: only on a cleaned system.', pl: 'Recovery: dopiero na oczyszczonym systemie.' }),
      it('det', 'A SIEM alert about mass file changes is reported', 'Zgłoszenie alertu SIEM o masowych zmianach plików', { en: 'Detection: this is where the incident begins.', pl: 'Detection: od tego zaczyna się incydent.' }),
      it('les', 'Document the root cause and improve the playbook', 'Opisanie przyczyny źródłowej i poprawa playbooka', { en: 'Lessons learned: after the incident is closed.', pl: 'Lessons learned: po zakończeniu incydentu.' }),
      it('con', 'Disconnect the server from the network', 'Odłączenie serwera od sieci', { en: 'Containment: stops the spread before you start cleaning up.', pl: 'Containment: zatrzymuje rozprzestrzenianie, zanim zaczniesz czyścić.' }),
      it('era', 'Remove the malware and close the exploited vulnerability', 'Usunięcie malware i załatanie wykorzystanej podatności', { en: 'Eradication: before recovery, otherwise the attack will happen again.', pl: 'Eradication: przed odtwarzaniem, inaczej atak się powtórzy.' }),
      it('ana', 'Confirm the incident and determine which systems are affected', 'Potwierdzenie incydentu i ustalenie, których systemów dotyczy', { en: 'Analysis: determines the scope and priority.', pl: 'Analysis: określa zakres i priorytet.' }),
    ], answer: ['det', 'ana', 'con', 'era', 'rec', 'les'] },
    { id: 'vol', type: 'order', title: { en: 'Order of volatility', pl: 'Kolejność ulotności' }, items: [
      it('remote', 'Logs on the remote SIEM', 'Logi w zdalnym SIEM', { en: 'They are stored off the server, so shutting the server down does not affect them.', pl: 'Są poza serwerem, więc jego wyłączenie im nie szkodzi.' }),
      it('disk', 'Data on the server disk', 'Dane na dysku serwera', { en: 'A disk retains its data after the power is turned off.', pl: 'Dysk zachowuje dane po wyłączeniu zasilania.' }),
      it('arch', 'Archival backup tapes', 'Archiwalne taśmy z kopiami', { en: 'Archival media change the least often.', pl: 'Nośniki archiwalne zmieniają się najrzadziej.' }),
      it('cpu', 'CPU registers and cache', 'Rejestry CPU i cache', { en: 'They change within nanoseconds.', pl: 'Zmieniają się w nanosekundach.' }),
      it('ram', 'System memory (RAM)', 'Pamięć operacyjna (RAM)', { en: 'It is lost when the power is turned off. It may contain encryption keys.', pl: 'Znika po wyłączeniu zasilania. Może zawierać klucze szyfrujące.' }),
    ], answer: ['cpu', 'ram', 'disk', 'remote', 'arch'] },
    { id: 'form', type: 'form', wide: true, device: 'Evidence handling form', title: { en: 'Evidence handling', pl: 'Postępowanie z dowodami' }, fields: [
      { key: 'tool', kind: 'select', label: { en: 'Prevents changes to the source disk during imaging', pl: 'Zapobiega zmianom na dysku źródłowym podczas kopiowania' }, options: opt(['wb', 'Write blocker'], ['raid', 'RAID controller'], ['dlp', 'DLP agent'], ['tap', 'Network TAP']), answer: 'wb', why: { en: 'A write blocker allows reads and blocks writes.', pl: 'Write blocker przepuszcza odczyt i blokuje zapis.' } },
      { key: 'copy', kind: 'select', label: { en: 'Type of copy', pl: 'Rodzaj kopii' }, options: opt(['file', 'Copy of user files'], ['bit', 'Bit-level image'], ['inc', 'Incremental backup'], ['zip', 'Compressed archive']), answer: 'bit', why: { en: 'A bit-level copy also captures deleted files and free space.', pl: 'Kopia na poziomie bitów obejmuje też usunięte pliki i wolne miejsce.' } },
      { key: 'int', kind: 'select', label: { en: 'Proves that the image was not changed', pl: 'Dowodzi, że obraz nie został zmieniony' }, options: opt(['enc', 'Encryption'], ['hash', 'Hash of the source and the image'], ['mask', 'Masking'], ['esc', 'Key escrow']), answer: 'hash', why: { en: 'Identical hashes of the source and the image confirm integrity.', pl: 'Identyczne skróty źródła i obrazu potwierdzają integralność.' } },
      { key: 'doc', kind: 'select', label: { en: 'Records everyone who handled the evidence', pl: 'Zapisuje każdego, kto miał dowód w rękach' }, options: opt(['coc', 'Chain of custody'], ['sla', 'SLA'], ['aup', 'AUP'], ['bia', 'BIA']), answer: 'coc', why: { en: 'Chain of custody documents who had access to the evidence, when, and for what purpose.', pl: 'Chain of custody dokumentuje, kto, kiedy i po co miał dostęp do dowodu.' } },
      { key: 'hold', kind: 'select', label: { en: 'Stops the deletion of related e-mail', pl: 'Wstrzymuje kasowanie powiązanej poczty' }, options: opt(['hold', 'Legal hold'], ['ret', 'Shorter retention'], ['san', 'Sanitization'], ['tok', 'Tokenization']), answer: 'hold', why: { en: 'A legal hold suspends the routine deletion of data that may be evidence.', pl: 'Legal hold zawiesza zwykłe kasowanie danych, które mogą być dowodem.' } },
    ] },
  ],
  explain: { en: 'The phases are **detection, analysis, containment, eradication, recovery, lessons learned**. Preparation comes before all of them.\n\nThe most common mistake is restoring before the root cause is removed. For the order of volatility, ask **what will disappear first**: registers and cache, RAM, disk, remote logs, archives.', pl: 'Fazy: **detection, analysis, containment, eradication, recovery, lessons learned**. Przed nimi jest jeszcze preparation.\n\nNajczęstszy błąd to odtwarzanie przed usunięciem przyczyny. W kolejności ulotności pytaj, **co zniknie najszybciej**: rejestry i cache, RAM, dysk, zdalne logi, archiwa.' },
}
