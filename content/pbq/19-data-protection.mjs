const opt = (...xs) => xs.map(([id, label]) => ({ id, label }))
const cls = { key: 'cls', label: 'Classification', options: opt(['public', 'Public'], ['internal', 'Internal'], ['conf', 'Confidential'], ['restr', 'Restricted']) }
const ctl = { key: 'ctl', label: 'BEST additional control', options: opt(['none', 'No additional control'], ['token', 'Tokenization'], ['mask', 'Data masking'], ['anon', 'Anonymization'], ['fde', 'Full-disk encryption'], ['hash', 'Salted hashing'], ['tls', 'Encryption in transit (TLS)']) }
const dlp = { key: 'act', label: 'DLP action', options: opt(['allow', 'Allow'], ['block', 'Block and notify security'], ['encrypt', 'Send encrypted']) }
const row = (key, c, k, why) => ({ key, cells: [key], answer: { cls: c, ctl: k }, why })
const drow = (key, a, why) => ({ key, cells: [key], answer: { act: a }, why })
export default {
  id: 'data-protection', title: 'Protect the data stores', titlePl: 'Klasyfikacja i ochrona danych', day: 5, modules: [16, 3], objectives: ['3.3', '5.4'], domain: 3, minutes: 9, difficulty: 2,
  brief: {
    en: '**Halden Logistics** is preparing for a data protection audit. The data owners have described five data stores and the DLP system has raised three alerts.\n\n---\n\n1. Classify each data store as it is today and select the BEST additional control for it.\n2. Select the action that the DLP policy requires for each alert.',
    pl: '**Halden Logistics** przygotowuje się do audytu ochrony danych. Właściciele danych opisali pięć zbiorów, a system DLP zgłosił trzy alerty.\n\n1. Sklasyfikuj każdy zbiór w obecnym stanie i wybierz dla niego NAJLEPSZE dodatkowe zabezpieczenie.\n2. Dla każdego alertu wybierz działanie, którego wymaga polityka DLP.',
  },
  exam: { title: 'Data map', zones: [{ label: 'Halden data center', x: 2, y: 4, w: 64, h: 92 }, { label: 'Outside Halden', x: 72, y: 4, w: 26, h: 92 }], nodes: [
    { id: 'billing-cards', label: 'billing-cards', icon: 'db', x: 14, y: 18, tabs: [{ label: 'Data map', panel: 'map', match: 'billing-cards' }, { label: 'Protection', panel: 'stores', rows: ['billing-cards'] }] },
    { id: 'support-ids', label: 'support-ids', icon: 'db', x: 14, y: 50, tabs: [{ label: 'Data map', panel: 'map', match: 'support-ids' }, { label: 'Protection', panel: 'stores', rows: ['support-ids'] }] },
    { id: 'portal-passwords', label: 'portal-passwords', icon: 'key', x: 14, y: 82, tabs: [{ label: 'Data map', panel: 'map', match: 'portal-passwords' }, { label: 'Protection', panel: 'stores', rows: ['portal-passwords'] }] },
    { id: 'price-list', label: 'price-list', icon: 'doc', x: 44, y: 18, tabs: [{ label: 'Data map', panel: 'map', match: 'price-list' }, { label: 'Protection', panel: 'stores', rows: ['price-list'] }] },
    { id: 'research-export', label: 'research-export', icon: 'archive', x: 44, y: 82, tabs: [{ label: 'Data map', panel: 'map', match: 'research-export' }, { label: 'Protection', panel: 'stores', rows: ['research-export'] }] },
    { id: 'dlp', label: 'DLP gateway', icon: 'alert', x: 44, y: 50, tabs: [{ label: 'Alerts', panel: 'alerts' }, { label: 'Decisions', panel: 'dlp' }] },
    { id: 'site', label: 'Public website', icon: 'globe', x: 85, y: 18 }, { id: 'rcpt', label: 'Mail recipients', icon: 'mail', x: 85, y: 50 }, { id: 'uni', label: 'University', icon: 'building', x: 85, y: 82 } ],
    links: [['price-list', 'site'], ['dlp', 'rcpt'], ['research-export', 'uni']], tools: [{ label: 'Data policy', panel: 'policy' }] },
  panels: [
    { id: 'policy', type: 'doc', title: { en: 'Data policy (extract)', pl: 'Polityka danych (fragment)' }, body: {
      en: '**Classification**\n\n| Level | Data |\n|---|---|\n| Public | Approved for publication |\n| Internal | For staff, little harm if disclosed: procedures, schedules |\n| Confidential | Personal data of customers and staff, contracts |\n| Restricted | Payment card data and authentication secrets |\n\n**DLP rules**\n\n1. Messages with 10 or more national ID numbers to addresses outside halden.example are blocked and reported to security.\n2. Personal data sent to the person it describes is allowed.\n3. Confidential documents for approved partners (parcelora.example) are sent encrypted.',
      pl: '**Klasyfikacja**\n\n| Poziom | Dane |\n|---|---|\n| Public | Zatwierdzone do publikacji |\n| Internal | Dla pracowników, ujawnienie niewiele szkodzi: procedury, grafiki |\n| Confidential | Dane osobowe klientów i pracowników, umowy |\n| Restricted | Dane kart płatniczych i sekrety uwierzytelniania |\n\n**Reguły DLP**\n\n1. Wiadomości z 10 lub więcej numerami PESEL na adresy spoza halden.example są blokowane i zgłaszane do działu bezpieczeństwa.\n2. Dane osobowe wysłane do osoby, której dotyczą, są dozwolone.\n3. Dokumenty Confidential dla zatwierdzonych partnerów (parcelora.example) wysyła się zaszyfrowane.' } },
    { id: 'map', type: 'logs', wide: true, title: { en: 'Data map', pl: 'Mapa danych' }, columns: ['data store', 'content', 'what the business needs'], rows: [
      ['billing-cards', 'Card numbers of customers on monthly subscriptions', 'Billing charges the same card every month. Nobody at Halden needs to see the number.'],
      ['support-ids', 'National ID numbers shown on the support screen', 'Agents confirm a caller by asking for the last four digits.'],
      ['research-export', 'Delivery history with names, addresses, postcodes and times', 'A university studies delivery routes. It needs postcodes and times only and must never be able to find a person. The file leaves Halden.'],
      ['price-list', 'Prices of delivery services', 'Shown on the public website.'],
      ['portal-passwords', 'Passwords of customer portal accounts', 'The portal only checks that the password typed at sign-in is right.'],
    ] },
    { id: 'stores', type: 'grid', wide: true, title: { en: 'Data stores', pl: 'Zbiory danych' }, head: [{ en: 'Data store', pl: 'Zbiór' }], cols: [cls, ctl], rows: [
      row('billing-cards', 'restr', 'token', { en: 'Card data is Restricted. Tokenization replaces the card number with a token while the number stays with the payment processor, so recurring charges work without storing the card. A hash would not allow the card to be charged.', pl: 'Dane kart to Restricted. Tokenizacja zastępuje numer tokenem, a numer zostaje u operatora płatności, więc kolejne obciążenia działają bez przechowywania karty. Skrót nie pozwoliłby obciążyć karty.' }),
      row('support-ids', 'conf', 'mask', { en: 'A national ID number is personal data, so it is Confidential. Masking shows the agent only the last four digits and hides the rest.', pl: 'PESEL to dana osobowa, czyli Confidential. Maskowanie pokazuje konsultantowi tylko cztery ostatnie cyfry, a resztę zakrywa.' }),
      row('research-export', 'conf', 'anon', { en: 'Today the data store contains personal data, so it is Confidential. The university must not be able to identify a person, and the file leaves the company, so the answer is anonymization, which cannot be reversed. Tokenization can be reversed.', pl: 'Dziś zbiór zawiera dane osobowe, więc jest Confidential. Uczelnia nie może zidentyfikować osoby, a plik opuszcza firmę, dlatego anonimizacja, której nie da się odwrócić. Tokenizację można odwrócić.' }),
      row('price-list', 'public', 'none', { en: 'The price list is public by design. An additional control would protect nothing here.', pl: 'Cennik jest publiczny z założenia. Dodatkowe zabezpieczenie niczego tu nie chroni.' }),
      row('portal-passwords', 'restr', 'hash', { en: 'Passwords are authentication secrets, so they are Restricted. The portal only needs to compare the typed password, so it stores a salted hash, not a password that could be decrypted.', pl: 'Hasła to sekrety uwierzytelniania, czyli Restricted. Portal musi tylko porównać wpisane hasło, więc przechowuje się skrót z solą, a nie hasło, które dałoby się odszyfrować.' }),
    ] },
    { id: 'alerts', type: 'logs', wide: true, title: { en: 'DLP alerts', pl: 'Alerty DLP' }, columns: ['alert', 'sender', 'recipient', 'content'], rows: [
      ['D-1', 'j.hill@halden.example', 'j.hill.private@mailbox.example', 'customers_q4.xlsx with 2,400 national ID numbers'],
      ['D-2', 'a.nowak@halden.example', 'ewa.nowak@mailbox.example', 'Invoice 2026/12/0441 for Ewa Nowak with her name and address'],
      ['D-3', 'm.kaya@halden.example', 'ops@parcelora.example', 'delivery_contract.pdf (Confidential, signed contract)'],
    ] },
    { id: 'dlp', type: 'grid', title: { en: 'DLP decisions', pl: 'Decyzje DLP' }, head: [{ en: 'Alert', pl: 'Alert' }], cols: [dlp], rows: [
      drow('D-1', 'block', { en: 'More than 10 national ID numbers going to a private address outside the company. Rule 1 requires blocking and reporting, even when the sender is an employee.', pl: 'Ponad 10 numerów PESEL na prywatny adres poza firmą. Reguła 1 każe zablokować i zgłosić, nawet jeśli nadawca to pracownik.' }),
      drow('D-2', 'allow', { en: 'The invoice contains Ewa Nowak\'s data and goes to Ewa Nowak herself. This is rule 2.', pl: 'Faktura zawiera dane Ewy Nowak i trafia do niej samej. To reguła 2.' }),
      drow('D-3', 'encrypt', { en: 'The contract is a Confidential document, and parcelora.example is an approved partner. Rule 3 requires sending it encrypted, not blocking it.', pl: 'Umowa to dokument Confidential, a parcelora.example to zatwierdzony partner. Reguła 3 każe ją wysłać zaszyfrowaną, a nie blokować.' }),
    ] },
  ],
  explain: { en: 'Classify first, then choose the control that fits the **business need**. Remember the differences: **tokenization** can be reversed through the token system and suits payments, **masking** hides part of the data on screen, **anonymization** is irreversible, and a **salted hash** is used to verify passwords.\n\nIn DLP, the policy decides, not the sender. The same type of data may be allowed, encrypted or blocked depending on the recipient.', pl: 'Najpierw klasyfikacja, potem zabezpieczenie dopasowane do **potrzeby biznesu**. Zapamiętaj różnice: **tokenizacja** da się odwrócić przez system tokenów i nadaje się do płatności, **maskowanie** ukrywa część danych na ekranie, **anonimizacja** jest nieodwracalna, a **skrót z solą** służy do sprawdzania haseł.\n\nW DLP decyduje treść polityki, a nie to, kto wysyła. Ten sam rodzaj danych bywa dozwolony, zaszyfrowany albo zablokowany zależnie od odbiorcy.' },
}
