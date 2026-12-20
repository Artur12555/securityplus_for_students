// New type: asset management (objective 4.2). A network discovery scan is compared with the CMDB to find what is
// missing (a device bought through IT but never recorded, an unknown device nobody bought, a server marked as
// decommissioned that still runs). Then four media on the disposal cart get the method that fits the medium and what
// happens to it next (SSD: ATA Secure Erase, HDD: overwrite, broken SSD: destruction, encrypted phone: wipe), and one
// question asks what proves the destruction. Kept at Security+ depth: no wiping standards or pass counts.
const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const act = { key: 'act', label: 'Action', options: opt(['ok', 'No action, matches the CMDB'], ['add', 'Add to the CMDB with its owner'], ['iso', 'Disconnect it and investigate'], ['decom', 'Finish decommissioning: shut down, wipe and dispose']) }
const how = { key: 'how', label: 'Method', options: opt(['ata', 'ATA Secure Erase'], ['over', 'Overwrite the whole disk'], ['degauss', 'Degaussing'], ['shred', 'Physical destruction by the certified vendor'], ['wipe', 'Factory reset of the encrypted device from MDM']) }
export default {
  id: 'asset-lifecycle', title: 'Reconcile assets and dispose of media', titlePl: 'Inwentaryzacja zasobów i utylizacja nośników', day: 3, modules: [7], objectives: ['4.2'], domain: 4, minutes: 9, difficulty: 2,
  brief: {
    en: 'Before the year-end audit, **Halden Logistics** ran a discovery scan of the warehouse network 10.20.1.0/24 and compared it with the CMDB. Four retired storage media also wait on the disposal cart. Select the devices to open their records.\n\n---\n\n1. Choose the action for each host the scan found.\n2. Choose the disposal method for each medium according to the disposal standard.\n3. Answer the question.',
    pl: 'Przed audytem na koniec roku **Halden Logistics** przeskanowała sieć magazynu 10.20.1.0/24 i porównała wynik z CMDB. Na wózku do utylizacji czekają też cztery wycofane nośniki. Wybierz urządzenie, żeby otworzyć jego kartę.\n\n1. Wybierz działanie dla każdego hosta, którego znalazł skan.\n2. Wybierz metodę utylizacji każdego nośnika zgodnie ze standardem utylizacji.\n3. Odpowiedz na pytanie.',
  },
  exam: { title: 'Asset management', zones: [{ label: 'Warehouse network 10.20.1.0/24', x: 2, y: 4, w: 30, h: 92 }, { label: 'IT store room', x: 68, y: 4, w: 30, h: 92 }], nodes: [
    { id: 'scan', label: 'Discovery scan', icon: 'checklist', x: 16, y: 20, tabs: [{ label: 'Scan results', panel: 'scanres' }] },
    { id: 'sw', label: 'SW-WH1', icon: 'switch', x: 16, y: 50 },
    { id: 'buy', label: 'Purchasing', icon: 'doc', x: 16, y: 80, tabs: [{ label: 'Purchase orders', panel: 'po' }] },
    { id: 'cmdb', label: 'CMDB01', icon: 'db', x: 50, y: 50, tabs: [{ label: 'CMDB records', panel: 'records' }, { label: 'Reconciliation', panel: 'recon' }] },
    { id: 'cart', label: 'Disposal cart', icon: 'archive', x: 84, y: 20, tabs: [{ label: 'Media on the cart', panel: 'media' }, { label: 'Disposal', panel: 'disp' }] },
    { id: 'std', label: 'Disposal standard', icon: 'legal', x: 84, y: 50, tabs: [{ label: 'Standard', panel: 'standard' }] },
    { id: 'vendor', label: 'Disposal vendor', icon: 'truck', x: 84, y: 80, tabs: [{ label: 'Question', panel: 'q' }] } ],
  links: [['scan', 'cmdb'], ['sw', 'cmdb'], ['buy', 'cmdb'], ['cart', 'cmdb'], ['std', 'cmdb'], ['vendor', 'cmdb']], tools: [{ label: 'Question', panel: 'q' }] },
  panels: [
    { id: 'scanres', type: 'logs', wide: true, title: { en: 'Discovery scan, 10.20.1.0/24, 16 Dec 2026', pl: 'Skan sieci 10.20.1.0/24, 16 grudnia 2026' }, columns: ['IP', 'host name', 'device type', 'MAC vendor'], rows: [
      ['10.20.1.15', 'WS-41', 'Windows 11 PC', 'Dell'],
      ['10.20.1.33', 'SRV-OLD', 'Windows Server 2012', 'HPE'],
      ['10.20.1.62', 'LT-118', 'Windows 11 laptop', 'Lenovo'],
      ['10.20.1.77', 'PRN-05', 'Label printer', 'Zebra'],
      ['10.20.1.90', '(no name)', 'Linux, camera stream on port 554', 'Raspberry Pi'],
    ] },
    { id: 'records', type: 'logs', wide: true, title: { en: 'CMDB records for 10.20.1.0/24', pl: 'Karty CMDB dla 10.20.1.0/24' }, columns: ['item', 'owner', 'status'], rows: [
      ['WS-41', 'Warehouse planning', 'In use'],
      ['LT-118', 'J. Wrona, warehouse manager', 'In use'],
      ['SRV-OLD', 'Warehouse IT', 'Decommissioned 30 Oct 2026, replaced by SRV-WH2'],
    ] },
    { id: 'po', type: 'logs', wide: true, title: { en: 'Purchase orders, Q4 2026', pl: 'Zamówienia zakupu, Q4 2026' }, columns: ['order', 'item', 'requested by', 'approved by'], rows: [
      ['PO-5512', 'Label printer Zebra, 1 pc', 'Warehouse dispatch team', 'IT procurement, 2 Dec 2026'],
      ['PO-5530', 'Office chairs, 6 pcs', 'Warehouse office', 'Facilities'],
    ] },
    { id: 'recon', type: 'grid', wide: true, title: { en: 'Reconciliation', pl: 'Uzgodnienie' }, head: [{ en: 'IP', pl: 'IP' }, { en: 'Host', pl: 'Host' }], cols: [act], rows: [
      { key: 'h15', cells: ['10.20.1.15', 'WS-41'], answer: { act: 'ok' }, why: { en: 'It is in the CMDB, has an owner and the status in use. Nothing to do.', pl: 'Jest w CMDB, ma właściciela i status w użyciu. Nic do zrobienia.' } },
      { key: 'h33', cells: ['10.20.1.33', 'SRV-OLD'], answer: { act: 'decom' }, why: { en: 'The CMDB says the server was decommissioned on 30 October, yet it is still running on the network, and on an unsupported operating system at that. The decommissioning must be finished: shut it down, wipe the data and dispose of it. Disconnecting and investigating are not needed, because we know what it is and who owns it.', pl: 'CMDB mówi, że serwer wycofano 30 października, a on nadal działa w sieci, do tego na systemie bez wsparcia. Wycofanie trzeba dokończyć: wyłączyć, wyczyścić dane i zutylizować. Odłączanie i śledztwo nie są potrzebne, bo wiadomo, czym jest i czyj jest.' } },
      { key: 'h62', cells: ['10.20.1.62', 'LT-118'], answer: { act: 'ok' }, why: { en: 'The warehouse manager\'s laptop is in the CMDB with an owner. It matches.', pl: 'Laptop kierownika magazynu jest w CMDB z właścicielem. Zgadza się.' } },
      { key: 'h77', cells: ['10.20.1.77', 'PRN-05'], answer: { act: 'add' }, why: { en: 'The printer was bought through IT (PO-5512), but nobody recorded it in the CMDB. It is known hardware, so it is enough to add it and assign an owner, the dispatch team.', pl: 'Drukarkę kupiono przez IT (PO-5512), tylko nikt jej nie wpisał do CMDB. To znany sprzęt, więc wystarczy go dopisać i przypisać właściciela, czyli zespół wysyłki.' } },
      { key: 'h90', cells: ['10.20.1.90', '(no name)'], answer: { act: 'iso' }, why: { en: 'Nobody bought it, it is not in the CMDB or in the purchase orders, and it is sending a camera stream. This is an unmanaged, unknown device. First disconnect it, then find out who connected it and why.', pl: 'Nikt go nie kupił, nie ma go w CMDB ani w zamówieniach, a wysyła obraz z kamery. To niezarządzane, nieznane urządzenie. Najpierw odłączyć, potem ustalić, kto i po co je podłączył.' } },
    ] },
    { id: 'media', type: 'logs', wide: true, title: { en: 'Media on the disposal cart', pl: 'Nośniki na wózku' }, columns: ['tag', 'medium', 'data', 'condition', 'what happens next'], rows: [
      ['M-01', 'SSD from laptop LT-090', 'Confidential', 'Works', 'Goes back to the leasing company'],
      ['M-02', 'HDD from NAS-01', 'Internal', 'Works', 'Reused in the IT test lab'],
      ['M-03', 'SSD from SRV-WH1', 'Confidential', 'Broken controller, cannot be read or written', 'Leaves the company'],
      ['M-04', 'Company phone of a leaver, full device encryption on', 'Confidential', 'Works', 'Given to a new employee'],
    ] },
    { id: 'standard', type: 'doc', title: { en: 'Media disposal standard', pl: 'Standard utylizacji nośników' }, body: {
      en: '**Halden Logistics media disposal standard**\n\n1. Media that still work are sanitized with the method made for that medium, so they can be used again.\n2. Media that cannot be sanitized are destroyed physically by the certified vendor.\n3. Degaussing works only on magnetic media and makes a hard disk unusable.\n4. Every sanitization and destruction is recorded with proof.',
      pl: '**Standard utylizacji nośników Halden Logistics**\n\n1. Sprawne nośniki czyści się metodą przeznaczoną dla danego nośnika, żeby można było ich użyć ponownie.\n2. Nośniki, których nie da się wyczyścić, niszczy fizycznie certyfikowana firma.\n3. Demagnetyzacja (degaussing) działa tylko na nośnikach magnetycznych i czyni dysk twardy bezużytecznym.\n4. Każde czyszczenie i zniszczenie zapisuje się z dowodem.' } },
    { id: 'disp', type: 'grid', wide: true, title: { en: 'Disposal', pl: 'Utylizacja' }, head: [{ en: 'Tag', pl: 'Etykieta' }, { en: 'Medium', pl: 'Nośnik' }], cols: [how], rows: [
      { key: 'm1', cells: ['M-01', 'SSD'], answer: { how: 'ata' }, why: { en: 'An SSD is sanitized with the ATA Secure Erase command. Overwriting does not reach every flash memory cell, and degaussing does not work on an SSD at all, because it is not magnetic media. The drive goes back to the leasing company, so it must stay usable.', pl: 'SSD czyści się poleceniem ATA Secure Erase. Nadpisywanie nie trafia w każdą komórkę pamięci flash, a degaussing w ogóle nie działa na SSD, bo to nie jest nośnik magnetyczny. Dysk wraca do leasingu, więc musi zostać sprawny.' } },
      { key: 'm2', cells: ['M-02', 'HDD'], answer: { how: 'over' }, why: { en: 'A working magnetic disk that will be reused is sanitized by overwriting the whole surface. Degaussing would also remove the data, but it would destroy the disk, and the disk is going to the lab.', pl: 'Sprawny dysk magnetyczny do ponownego użycia czyści się nadpisaniem całej powierzchni. Degaussing też usunąłby dane, ale zniszczyłby dysk, a ma on trafić do laboratorium.' } },
      { key: 'm3', cells: ['M-03', 'SSD (broken)'], answer: { how: 'shred' }, why: { en: 'A broken SSD will not accept ATA Secure Erase or an overwrite, and the data stays in the memory chips. Degaussing does not work on an SSD. The drive leaves the company with confidential data, so the certified vendor destroys it physically.', pl: 'Zepsuty SSD nie przyjmie ATA Secure Erase ani nadpisania, a dane w kościach pamięci zostają. Degaussing nie działa na SSD. Dysk opuszcza firmę z danymi poufnymi, więc niszczy go fizycznie certyfikowana firma.' } },
      { key: 'm4', cells: ['M-04', 'Phone, encrypted'], answer: { how: 'wipe' }, why: { en: 'The phone is fully encrypted, so a factory reset from MDM deletes the key and the data becomes unreadable. The phone stays usable for the new employee.', pl: 'Telefon jest w pełni zaszyfrowany, więc reset fabryczny z MDM usuwa klucz i dane stają się nieczytelne. Telefon zostaje sprawny dla nowego pracownika.' } },
    ] },
    { id: 'q', type: 'form', title: { en: 'Question', pl: 'Pytanie' }, fields: [
      { key: 'proof', kind: 'select', label: { en: 'What should Halden get from the vendor to prove that M-03 was destroyed?', pl: 'Co Halden powinna dostać od firmy, żeby udowodnić zniszczenie M-03?' }, options: opt(['cert', 'A certificate of destruction'], ['inv', 'The vendor\'s invoice'], ['photo', 'A photo of the disk before pickup'], ['po', 'A purchase order for the service']), answer: 'cert', why: { en: 'A certificate of destruction documents which medium was destroyed, when and by what method. An invoice and a purchase order prove only payment, and a photo taken before pickup proves nothing.', pl: 'Certyfikat zniszczenia dokumentuje, który nośnik, kiedy i jaką metodą zniszczono. Faktura i zamówienie dowodzą tylko zapłaty, a zdjęcie sprzed odbioru niczego nie dowodzi.' } },
    ] },
  ],
  explain: { en: 'You cannot protect what you do not know about. A network scan compared with the CMDB reveals three different problems: hardware that was **bought but not recorded** (add it with an owner), **unknown** hardware (disconnect it and find out where it came from) and hardware **decommissioned on paper** that is still running (finish the decommissioning).\n\nFor disposal, first ask whether the medium will be used again. If so, sanitize it with the method that fits the medium: an SSD with ATA Secure Erase, an HDD by overwriting, an encrypted device by deleting the key. If it cannot be sanitized, destroy it physically. Degaussing works only on magnetic media and destroys the disk.\n\nEvery sanitization and destruction ends with proof, meaning a certificate.', pl: 'Nie da się chronić czegoś, o czym się nie wie. Skan sieci porównany z CMDB pokazuje trzy różne problemy: sprzęt **kupiony, ale niezapisany** (dopisać z właścicielem), sprzęt **nieznany** (odłączyć i ustalić, skąd jest) oraz sprzęt **wycofany na papierze**, który dalej działa (dokończyć wycofanie).\n\nPrzy utylizacji najpierw pytasz, czy nośnik ma być dalej używany. Jeśli tak, czyścisz metodą właściwą dla nośnika: SSD przez ATA Secure Erase, HDD przez nadpisanie, zaszyfrowane urządzenie przez usunięcie klucza. Jeśli nie da się go wyczyścić, niszczysz go fizycznie. Degaussing działa tylko na nośniki magnetyczne i niszczy dysk.\n\nKażde czyszczenie i zniszczenie kończy się dowodem, czyli certyfikatem.' },
}
