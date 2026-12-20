const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const n = (key, en, pl, answer, why) => ({ key, kind: 'text', label: { en, pl }, placeholder: '0', numeric: true, answer, why })
const treat = { key: 't', label: 'Treatment', options: opt(['mitigate', 'Mitigate'], ['transfer', 'Transfer'], ['avoid', 'Avoid'], ['accept', 'Accept']) }
const row = (key, en, pl, a, why) => ({ key, cells: [{ en, pl }], answer: { t: a }, why })
export default {
  id: 'risk-analysis', title: 'Calculate and treat risk', titlePl: 'Obliczanie i traktowanie ryzyka', day: 5, modules: [15, 7], objectives: ['5.2', '3.4'], domain: 5, minutes: 9, difficulty: 2,
  brief: {
    en: 'Prepare the risk report for the board of **Halden Logistics**.\n\n---\n\n1. Calculate the values for the warehouse flood risk. Enter whole numbers in PLN.\n2. Assess the last outage against the recovery objectives.\n3. Select the risk treatment for each decision.',
    pl: 'Przygotuj raport o ryzyku dla zarządu **Halden Logistics**.\n\n1. Oblicz wartości dla ryzyka zalania magazynu. Wpisz liczby całkowite w PLN.\n2. Porównaj ostatnią awarię z celami odtwarzania.\n3. Do każdej decyzji dobierz sposób traktowania ryzyka.',
  },
  exam: { title: 'Risk report', zones: [{ label: 'Warehouse', x: 2, y: 4, w: 44, h: 56 }, { label: 'Data center', x: 52, y: 4, w: 46, h: 56 }, { label: 'Board office', x: 2, y: 66, w: 96, h: 30 }], nodes: [
    { id: 'wh', label: 'Warehouse equipment', icon: 'truck', x: 24, y: 30, tabs: [{ label: 'Flood risk data', panel: 'data' }, { label: 'Calculations', panel: 'calc' }] },
    { id: 'ord', label: 'Order system', icon: 'server', x: 64, y: 30, tabs: [{ label: 'Outage report', panel: 'out' }, { label: 'Recovery objectives', panel: 'rec' }] }, { id: 'bak', label: 'Backup server', icon: 'disk', x: 88, y: 30 },
    { id: 'reg', label: 'Risk register', icon: 'checklist', x: 50, y: 82, tabs: [{ label: 'Risk treatment', panel: 'treat' }] } ],
    links: [['ord', 'bak']] },
  panels: [
    { id: 'data', type: 'doc', title: { en: 'Risk data: warehouse flood', pl: 'Dane: zalanie magazynu' }, body: { en: '- Value of the equipment: **400 000 PLN**\n- One flood destroys **25%** of it\n- A flood happens once every **2 years**\n- Proposed pumps cost **18 000 PLN per year** and would reduce floods to once every **10 years**. The damage in one flood stays the same.', pl: '- Wartość sprzętu: **400 000 PLN**\n- Jedno zalanie niszczy **25%** sprzętu\n- Zalanie zdarza się raz na **2 lata**\n- Proponowane pompy kosztują **18 000 PLN rocznie** i ograniczą zalania do jednego na **10 lat**. Szkoda przy jednym zalaniu się nie zmienia.' } },
    { id: 'out', type: 'doc', title: { en: 'Outage report: order system', pl: 'Raport z awarii: system zamówień' }, body: { en: '| Event | Time |\n|---|---|\n| Last good backup | 02:00 |\n| Server failure | 11:00 |\n| Service restored | 15:00 |\n\nObjectives: **RTO 6 hours, RPO 4 hours**', pl: '| Zdarzenie | Godzina |\n|---|---|\n| Ostatnia dobra kopia | 02:00 |\n| Awaria serwera | 11:00 |\n| Przywrócenie usługi | 15:00 |\n\nCele: **RTO 6 godzin, RPO 4 godziny**' } },
    { id: 'calc', type: 'form', title: { en: 'Calculations (PLN)', pl: 'Obliczenia (PLN)' }, fields: [
      n('sle', 'SLE', 'SLE', ['100000'], { en: 'SLE = asset value × exposure factor = 400,000 × 0.25 = 100,000.', pl: 'SLE = wartość zasobu × exposure factor = 400 000 × 0,25 = 100 000.' }),
      n('ale', 'ALE today', 'ALE dziś', ['50000'], { en: 'ARO = 1 / 2 = 0.5. ALE = SLE × ARO = 100,000 × 0.5 = 50,000.', pl: 'ARO = 1 / 2 = 0,5. ALE = SLE × ARO = 100 000 × 0,5 = 50 000.' }),
      n('ale2', 'ALE with the pumps', 'ALE z pompami', ['10000'], { en: 'ARO drops to 0.1, and SLE stays the same: 100,000 × 0.1 = 10,000.', pl: 'ARO spada do 0,1, a SLE się nie zmienia: 100 000 × 0,1 = 10 000.' }),
      n('gain', 'Yearly benefit after paying for the pumps', 'Roczny zysk po odjęciu kosztu pomp', ['22000'], { en: '50,000 - 10,000 - 18,000 = 22,000. The result is positive, so the purchase pays off.', pl: '50 000 - 10 000 - 18 000 = 22 000. Wynik jest dodatni, więc zakup się opłaca.' }),
    ] },
    { id: 'rec', type: 'form', title: { en: 'Recovery objectives', pl: 'Cele odtwarzania' }, fields: [
      { key: 'rto', kind: 'select', label: { en: 'RTO', pl: 'RTO' }, options: opt(['ok', 'Met: the outage lasted 4 hours'], ['no', 'Not met: the outage lasted 13 hours'], ['nine', 'Not met: the outage lasted 9 hours']), answer: 'ok', why: { en: 'The outage lasted from 11:00 to 15:00, which is 4 hours against an RTO of 6 hours.', pl: 'Przestój trwał od 11:00 do 15:00, czyli 4 godziny przy RTO 6 godzin.' } },
      { key: 'rpo', kind: 'select', label: { en: 'RPO', pl: 'RPO' }, options: opt(['ok', 'Met: 4 hours of data were lost'], ['no', 'Not met: 9 hours of data were lost'], ['thirteen', 'Not met: 13 hours of data were lost']), answer: 'no', why: { en: 'Data was lost from the 02:00 backup until the 11:00 failure, which is 9 hours against an RPO of 4 hours.', pl: 'Przepadły dane od kopii o 02:00 do awarii o 11:00, czyli 9 godzin przy RPO 4 godziny.' } },
      { key: 'fix', kind: 'select', label: { en: 'What fixes the problem?', pl: 'Co rozwiąże problem?' }, options: opt(['freq', 'Back up at least every 4 hours'], ['fast', 'Buy faster restore hardware'], ['keep', 'Keep backups for longer'], ['ups', 'Install a UPS']), answer: 'freq', why: { en: 'RPO depends on how often backups are taken. Faster restoration improves RTO.', pl: 'RPO zależy od częstotliwości kopii. Szybsze odtwarzanie poprawia RTO.' } },
    ] },
    { id: 'treat', type: 'grid', wide: true, title: { en: 'Risk treatment', pl: 'Traktowanie ryzyka' }, head: [{ en: 'Decision', pl: 'Decyzja' }], cols: [treat], rows: [
      row('r1', 'Buy insurance that covers the cost of a data breach', 'Zakup ubezpieczenia od kosztów wycieku danych', 'transfer', { en: 'The insurer takes on the cost of the loss.', pl: 'Koszt szkody przejmuje ubezpieczyciel.' }),
      row('r2', 'Drop the plan to store card data at all', 'Rezygnacja z planu przechowywania danych kart', 'avoid', { en: 'No activity means no risk.', pl: 'Nie ma działalności, więc nie ma ryzyka.' }),
      row('r3', 'Require MFA for remote access', 'Wymóg MFA przy dostępie zdalnym', 'mitigate', { en: 'The control reduces the likelihood.', pl: 'Zabezpieczenie zmniejsza prawdopodobieństwo.' }),
      row('r4', 'Keep an old label printer because a replacement costs more than any loss. The owner signs the decision', 'Pozostawienie starej drukarki etykiet, bo wymiana kosztuje więcej niż możliwa strata. Właściciel podpisuje decyzję', 'accept', { en: 'A deliberate, documented decision to change nothing.', pl: 'Świadoma i udokumentowana decyzja, żeby nic nie zmieniać.' }),
    ] },
  ],
  explain: { en: '**SLE = asset value × EF**, **ALE = SLE × ARO**. Once every 2 years is an ARO of 0.5, and once every 10 years is 0.1.\n\n**RTO** looks forward from the failure: how long the service is down. **RPO** looks backward: how much data was lost since the last backup.', pl: '**SLE = wartość zasobu × EF**, **ALE = SLE × ARO**. Raz na 2 lata to ARO 0,5, a raz na 10 lat to 0,1.\n\n**RTO** patrzy w przód od awarii: jak długo usługa nie działa. **RPO** patrzy wstecz: ile danych przepadło od ostatniej kopii.' },
}
