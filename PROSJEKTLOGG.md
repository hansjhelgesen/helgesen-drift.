# Helgesen Drift – prosjektlogg

Opprettet 10. desember 2026.

## Ufravikelige krav
- All drift, publisering og videreutvikling skal være gratis. Ingen betalte API-er, servere eller abonnementer. Kontroller gratis kvoter før endringer; stopp dersom kostnader kan oppstå.
- Bevar eksisterende funksjoner, design, registreringer og synkronisering.
- Gjør godkjente endringer direkte i GitHub. Eier skal normalt ikke redigere kode selv. Vis designforslag før større endringer.
- Forklar på enkelt norsk. Test endringer og kontroller publisering. Oppdater prosjektloggen etter hver endring.
- Offentlig repository: ingen passord, hemmeligheter eller kundedata i loggen.

## Teknisk oppsett
Repository hansjhelgesen/helgesen-drift. (punktum inkludert), gren main. Webapp/PWA WEB 0.4. GitHub Pages er tidligere oppgitt som publiseringsløsning, men workflow må verifiseres. Firebase Authentication/Firestore og lokal lagring. Identifiserte filer: app.js, extra.js, improvements.js, sync.js, trips.js, workmode.js og service worker. Eksakt varslingsserver, kvoter og værintervall må kontrolleres i kode.

## Eksisterende funksjoner
Klokka med kunde, prosjekt, produkt, pause og løpende opptjent beløp; kunder, prosjekter, produkter, timer, kjørebok med GPS og manuell registrering, PDF-eksport av kjørebok, månedsrapport, JSON-sikkerhetskopi, CSV-eksport, Firebase-synkronisering og snøvarsling. GPS i bakgrunnen på låst iPhone er ikke pålitelig. Design: mørk bakgrunn, oransje logo og menyknapper, snøvarslingsboks, Data-knapp og ikke eksporterte timer eks. mva. Full funksjonskartlegging gjenstår.

## Siste kjente endringer 8. desember 2026
- 561da118: norske værtekster og sammenleggbar timevisning.
- 24ae1d28: publiseringspakke og ventetid.
- 3e0a719f og 38fd21d7: mottak og sikker aktivering av snøvarsler, bevar varslingsregistrering.
- 249fb0af og 60482f30: rettelser i service worker og aktiveringsknapp.
- c3d9172a: justerbar snøvarslingsgrense.
- 02b0abee: aktiv snøvarsling og gjeldende grense på hovedsiden. Skjermbilde bekrefter aktiv status og 2 cm.

## Neste steg (forslag, ikke implementert)
Færre tastetrykk: smart hurtigstart, gjenta siste arbeidsøkt, favorittkunder, standard arbeidsbeskrivelser, navigasjon, arbeidsliste, dagsoppsummering, GPS-kundeforslag og varsel ved glemt klokke. Bare gratis løsninger. Bevar eksisterende hovedmeny og design.

## Overføring til ny samtale
Skriv: Fortsett med Helgesen Drift. Les PROSJEKTLOGG.md i GitHub-repository hansjhelgesen/helgesen-drift. på main før vi går videre.
Les logg, gjeldende kode og historikk. Ikke start på nytt. Loggen er ikke sikkerhetskopi av brukerdata. Opprettelse av loggen endrer ikke appkode; publisering og push-levering er ikke testet i denne samtalen.

## 10. desember 2026 – Klokka
Arbeidssted skjult i aktiv klokke i index.html (ed2e9bb8). Feltets ID og lagringslogikk beholdt for kompatibilitet. Manuell registrering og historikk uendret. Ingen nye kostnader. GitHub-commit bekreftet; publisering og funksjonstest på iPhone gjenstår.

## 10. desember 2026 – kompakte registre
Kunder, prosjekter og produkter får sammenleggbare rader i index.html (ced53606). Navn synlig, trykk for eksisterende detaljer og knapper. Én åpen rad per register. Eksisterende DOM-knapper og datalogikk beholdt. Ingen nye tjenester eller kostnader. Commit bekreftet; publisering og funksjonstest på iPhone gjenstår.

## 10. desember 2026 – hurtigvalg for snøbrøyting
index.html (c6ebf8b2): skjul prosjekt i Klokka og Bytt kunde, behold historikk og eksisterende aktiv økt. Nye økter får tomt prosjekt. Hurtigknapp Snøbrøyting velger eksisterende timeprodukt med dette navnet, grønn ved valgt; vanlig produktvalg beholdt. Ved bytte av kunde videreføres Snøbrøyting som forhåndsvalg dersom tilgjengelig. Ingen automatisk opprettelse av produkt eller endring av pris. Ny JavaScript syntakskontroll bestått, commit bekreftet; publisering og iPhone-test gjenstår. Ingen nye kostnader.

## 10. desember 2026 – riktig brøyteprodukt
Hurtigknappen velger nå eksisterende timeprodukt Snøbrøyting med traktor (b7b6a1fe), også ved kundebytte. Knappetekst uendret. Ingen produktdata eller priser endret. Publisering og iPhone-test gjenstår.

## 10. desember 2026 – Nullstill Klokka
Nullstillknapp øverst til høyre (d2476985). Bekreftelse før aktiv økt forkastes, inkludert notat og produkter. Tømmer kunde, produkt og skjulte felt, nullstiller klokke og løpende beløp. Lagrede timer uendret. Ingen nye kostnader. Commit bekreftet; publisering og iPhone-test gjenstår.

## 10. desember 2026 – utvidet kundekort
index.html (c187d959): sammenleggbar ny kunde, alle avtalte adresse- og kontaktfelter, redigering av eksisterende kunder og visning av utfylte felter i sammenleggbar kundeliste. Kundenavn eneste obligatoriske felt. Navneendring oppdaterer timer, prosjekter og aktiv økt. Beholder eksisterende Velg/Rediger/Slett, ingen kommunikasjonsknapper. Ingen nye kostnader. Commit bekreftet; publisering, synk og iPhone-test gjenstår.

## 10. desember 2026 – hold skjermen våken
index.html (ee157be0): Screen Wake Lock ved aktiv arbeidsøkt, inkludert pause og kundebytte, frigjøres ved stopp/nullstilling eller skjult app. Forsøker å gjenoppta ved retur til appen. Nettleser og iOS kan avvise ved lavt batteri eller andre systembegrensninger. Ingen endring i lagrede data eller kostnader. Commit bekreftet; publisering og iPhone-test gjenstår.


## 2026-12-10 – Snøprognose 7 dager
Cloudflare Worker utvidet av bruker etter forhåndsvisning med snowDays (date, snow). index.html viser kompakt ukedagslinje på hovedsiden og erstatter 48-timerslinjen i detaljene. 24-timersvarsel og push beholdt. Lang linje avkortes på hovedsiden; full tekst i utvidet panel. Publisering og enhetstest gjenstår.

- Rettelse: Worker leverer 7–8 kalenderdatoer for syvdagersperioden. Validerer snow7Complete og godtar begge lengder. Bekreftet via brukerens skjermbilde av produksjonsdata. Appvisning gjenstår å teste.


## Arbeidskalender
Separat kalender med Firebase-poster, dag/uke/måned, avtaler og ukentlig gjentakelse. Rettet oppstart slik at kalenderen venter på deferred app.js. Varsling, slumring og enhetstest gjenstår.

Kalender koblet til autentisert /calendar-alert i eksisterende Worker. Slumre 5/15/30/60, stopp og avbestilling. Bruker har publisert Worker med minuttrigger. Push går til eksisterende abonnementer; generisk varseltekst. Enhetstest og direkte åpning av avtale gjenstår. Ved delvis lagringsfeil vises beskjed.

Kalendervarsel mottatt på låst iPhone ifølge bruker. Nytt slumrevindu åpnes via calendarId fra eksisterende Worker, service worker release4, valg 5/15/30/60, utført og avslutt. Ingen Cloudflare-endring. Enhetstest gjenstår.

Rettet åpning av slumrevindu: service worker release5 navigerer med avtale-ID i URL også for eksisterende vindu; reserve-ID fra push-tag; venter på avtaledata. Worker-koden bekreftet å sende calendarId. Ny iPhone-test gjenstår.

Kalenderknappen og Data-knappen har nå lik bredde med to like grid-kolonner. Kun visuell endring. iPhone-test gjenstår.

Rettet konflikt mellom gammel generell redigeringshandler i improvements.js og utvidet kunderedigering i index.html. Generell handler hopper nå over clients, slik at alle 13 kundefelter vises ved redigering. Andre registre uendret. Enhetstest gjenstår.

Kameraknapp i Klokka, før/under/etter, lokal IndexedDB for bilder, delingsmeny for lagring i iPhone Bilder. photoSession-ID følger arbeidsøkten via entryTimes ved stopp og kundebytte; ingen prosjektkobling eller bildeopplasting. Galleri under Timer. Lokale bilder inngår ikke i backup. iPhone-test gjenstår.

Flyttet kameraknappen fra oppstartssiden til aktiv arbeidsmodus, før produkt/notat og stopp. Samme bildebehandling beholdt. Enhetstest gjenstår.

Arbeidsbilde: tre like brede faseknapper, valgt oransje, Lagre åpner iOS delingsmeny direkte fra trykket og lagrer lokal øktkopi. Før er standard. iOS krever fortsatt Lagre bilde i systemmenyen. Enhetstest gjenstår.

Bildegalleri under Timer: mørk dialog, like brede Lagre bilde og Slett bilde, Lukk i full bredde. Slett fjerner kun lokal øktkopi etter bekreftelse. Enhetstest gjenstår.

Bildeoversikt: Før/Under/Etter med antall, miniatyrer i to kolonner, enkeltbilde med lagre og slett etter bekreftelse, tilbake og lukk. Åpner første kategori med bilder. Enhetstest gjenstår.

Arbeidsbilde: avkryssing Lagre også i Bilder på iPhone, av som standard. Uten avkryssing lagres kun lokal øktkopi og dialog lukkes. Med avkryssing åpnes systemets delingsmeny. Enhetstest gjenstår.

Skjul kameraets filvelger med display:none!important slik at global input-stil ikke viser den. Kameraknapp og bilder beholdes. Enhetstest gjenstår.

Klokka: skjul tre statistikkbokser uten å fjerne beregningsgrunnlag for hovedmeny. Skjul Pause/Bytt kunde på oppstartssiden. Favorittknapp i kunderegister, boolean favorite på kunde, hurtigvalg i to kolonner i Klokka. Enhetstest og synkroniseringstest gjenstår.

Bytt kunde: oransje favorittknapper i to kolonner over vanlig kundevalg. Aktiv kunde utelates. Velger kunde uten å bekrefte byttet automatisk. Enhetstest gjenstår.

Fjernet generelle og utdaterte infotekster i Klokka, Data og værpanel. Skjult clockHint, beholdt status, GPS/personvern/kildeinformasjon og sikkerhetsadvarsler. Enhetstest gjenstår.

Favorittvalg flyttet til trykkbar stjerne foran kundenavn i lukket kundeliste. Oransje fylt eller grå tom stjerne. Eksisterende favorittdata beholdes. Enhetstest gjenstår.

Tidsavrunding under Data: faktisk tid (sekunder) standard, nærmeste 5/15 eller opp 15. Lokal innstilling per enhet. Nye økter og manuelle timer bruker felles avrunding; CSV/PDF bruker billingEnd og lagrede timer. Tidligere registreringer beholdes. Enhets- og eksporttest gjenstår.

PDF-fakturavedlegg: kompakt tabell per produkt, dato, fra/til via billingEnd, pause, timer og valgfritt beløp. Notater, arbeidssted, prosjekt og varer beholdes. Gjentatt kunde/periode og kolonneoverskrifter ved sideskift. CSV uendret. PDF-visuell test og iPhone-test gjenstår.

Ny standard min15: positiv arbeidstid minst 900 sekunder, deretter faktisk tid i sekunder. Ny lokal innstillingsnøkkel gjør at alle enheter starter med ny standard; øvrige valg fortsatt tilgjengelige. Felles avrundingsfunksjon og eksisterende billingEnd for eksport. Historiske timer uendret. Enhets- og eksporttest gjenstår.

Stoppknapp i aktiv arbeidsøkt krever sammenhengende hold i 2 sekunder med visuell fremdrift. Avbrytes ved slipp, bevegelse utenfor knapp, skjult app eller avbrutt berøring. Eksisterende lagringsfunksjon beholdt. iPhone-test gjenstår.

Snøoversikt: sammenleggbare snødager, intervall, temperatur, akkumulert snø og estimert grense. Støtter snowPeriods fra worker, faller tilbake på eksisterende hours; manglende detaljer merkes. Worker må eventuelt utvides for hele 7 dager. Enhetstest gjenstår.


### 2026-12-11 – Snøhistorikk
Knapp under snøprognosen. Sesong 1. oktober–30. april, gruppering per dato/kunde, registrerte timer, brøyteoppdrag, beløp med dagens produktpris eks. mva., eksportstatus og PDF. Leser eksisterende registreringer for Snøbrøyting med traktor uten å endre data. JavaScript syntakskontroll utført; publisering og enhetstest gjenstår.


### 2026-12-11 – Slå sammen timer
Reversibel gruppering via mergeId på originale økter. Samme kunde/dato/prosjekt/produkt/arbeidssted, kun ikke eksporterte. CSV samler arbeid, materiallinjer og PDF beholder originaløkter. Eksportvalg følger gruppen. Syntakskontroll utført, enhetstest og Tripletex-import gjenstår.


### 2026-12-16 – Fremhevet sjudagersvarsel
Ved forventet snø vises sjudagerslinjen i oransje, 17 px og fet skrift, både i sammendrag og utvidet snøpanel. Sammendraget kan brytes over flere linjer. Ingen endring i varslingslogikk. Enhetstest gjenstår.

2026-12-16: Endret fremhevet sjudagersvarsel fra oransje til lys rød for kontrast mot mørk bakgrunn.

2026-12-16: Diskret animert snøfall i snøvarslingsboksen ved positiv 24t- eller sjudagersprognose. CSS, ingen eksterne tjenester, ingen blokkering av trykk, respekterer redusert bevegelse. Enhetstest gjenstår.

2026-12-16: Flyttet snølaget inn i synlig summary (lukket details skjuler øvrige barn), større og tydeligere fnugg. Ved redusert bevegelse vises statiske fnugg. iPhone-test gjenstår.

2026-12-16: Alle animerte snøfnugg vises som snøkrystaller, ikke prikker, størrelse 15–23 px.

2026-12-22: Varelevering test 1: egen knapp, separat lokal IndexedDB per innlogget UID, dato, mottaker, adresse, telefon, ordre, varer, navigasjon, komprimerte bilder, levert/avvik, redigering/sletting. Ingen skysynk eller backup ennå; kun fiktive testdata før sikkerhetsgjennomgang. JS syntakskontroll utført; enhetstest gjenstår.

2026-12-22: Varelevering test 2: gratis Geonorge adressesøk med manuell reserve, valgfri leveringstid og kronologisk sortering, lokale favorittmaler uten bilder, ordrenummer eller leveringsstatus. Syntaks kontrollert, API og iPhone ikke testet.

2026-12-22: Komprimert hovedmeny på mobil, skjult undertekster (aktiv klokke beholdes), mindre snøpanel og beløpsfelt. Wake Lock bare aktiv økt med Snøbrøyting med traktor eller åpen aktiv leveringsmodus. Start/Avslutt leveringer, lukking avslutter modus. iOS kan avvise wake lock; enhetstest gjenstår.

2026-12-22: Tydelige hvite feltnavn, mørke inndatafelt og hjelpetekster i leveringsskjema. iPhone-test gjenstår.

2026-12-22: Mottakersøk fra tre tegn, lokale favoritter/tidligere leveringer og gratis Brønnøysund underenheter API. Fyller navn, adresse og tilgjengelig telefon. Ingen privatpersonoppslag. Syntaks kontrollert; API og iPhone-test gjenstår.

2026-12-22: Synlig appversjon 1.0 innført som ny referanse for Helgesen Drift. Øk versjonsnummer ved hver fremtidig publisert appoppdatering og loggfør endringene. Interne database- og Firebase-versjoner beholdes uendret.

2026-12-22: Versjon 1.1 – Velg nye leveringer: flervalg fra favoritter på valgt dato, valgfri leveringstid per mottaker, samlet lokal transaksjon, sperrer allerede registrert navn/adresse samme dag i flervalg. Ingen kopiering av ordre, bilder eller status. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 1.2 – tillater flere leveringer til samme mottaker samme dag med bekreftelse før lagring. Synlig dato, valgt-antall, avkrysningsbokser og mørkt datofelt. Syntaks kontrollert; iPhone-test gjenstår.

2026-12-22: Versjon 1.3 – åpner favorittplanlegging automatisk når dagens liste er tom; Lag dagens leveranseliste, separat arbeidsliste med tillegg fra favoritter, manuell registrering, redigering/sletting og eksisterende kronologisk sortering. Eksisterende leveranser beholdes, ingen overskriving. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 1.4 – egen inngangsmeny Planlegg leveranser, Dagens leveranseliste, Favoritter. Direkte opprettelse av favoritt uten levering, tilbakeknapp og justert datofelt. Syntaks kontrollert; iPhone-test gjenstår.

2026-12-22: Versjon 1.5 – synlig rediger/slett, utførte leveranser samlet per valgt dato, månedsrapport PDF med alle statuser, deling via systemets e-post/delemeny (mottaker må velges manuelt), nedlasting som reserve. Bilder ikke inkludert i PDF. Syntaks kontrollert; PDF-visning og iPhone-test gjenstår.

2026-12-22: Versjon 1.6 – egen leveringshistorikk med utførte leveranser gruppert etter registrert leveringsdato, nyeste først, eksisterende redigering/bilder/gjenåpning, PDF-månedsrapport flyttet hit. Dagens liste viser bare ikke utførte. Rapportens alle statuser beholdes. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 1.7 – kunderegister med søk, redigering og favorittstjerne. Eksisterende maler regnes som favoritter, nye kunder ikke som standard. Planlegging viser favoritter med valg for alle. Import ikke implementert ennå. Lokal lagring uendret; syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 1.8 – etter vellykket bildelagring vises bekreftelsesdialog med Merk som levert, Ta et bilde til og Tilbake til leveransen. Ingen automatisk leveringsbekreftelse. Syntaks kontrollert; iPhone-test gjenstår.

2026-12-22: Versjon 1.9 – kunderegister visuelt tilpasset godkjent skisse: to antallsfelt, faner, søk, kundekort med navn/poststed og stjerner. Importknapp avventer importfunksjon. Syntaks kontrollert, visuell iPhone-test gjenstår.

2026-12-22: Versjon 2.0 – kompakt arbeidsliste med tre antallsfelt, eget leveringsvindu, Geonorge og OpenStreetMap kart med navigasjonsreserve, bilder og bekreftelse tilbake til listen. Favorittvalg fjernet fra leveringskort. Syntaks kontrollert; kart, CSP og iPhone-visning ikke testet.

2026-12-22: Versjon 2.1 – fokus på overskrift ved åpning av leveranseliste, dagens dato velges automatisk. Datovelger beholdes for manuelt valg. Syntaks kontrollert; iPhone-test gjenstår.

2026-12-22: Versjon 2.2 – skjermlås hindres i leveringsdetaljer åpnet fra arbeidslisten, ikke i selve listen. Bekreftet levert lagres før retur til oppdatert liste. Snøbrøyting uendret. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 2.3 – fjernet start/stopp leveringer og tilhørende avslutningsbekreftelse. Automatisk skjermlåsfunksjon i leveringsdetaljer beholdt. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 2.4 – tydelig Tilbake-knapp ved valg av leveringssteder, lukker uten lagring. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 2.5 – felles breddebegrensninger for alle vareleveringsdialoger, dato/tid/måned og øvrige inndata, knapper og kart. Avkrysningsbokser unntatt. JavaScript syntaks kontrollert; iPhone-visning gjenstår.

2026-12-22: Versjon 2.6 – én navigasjonsknapp til Google Maps med bilmodus og navigasjonsforespørsel. Innebygd kart beholdt. Syntaks kontrollert, iPhone-test gjenstår.

2026-12-22: Versjon 2.7 – tydelig merket valgfri ønsket leveringstid ved avhuking av kunde. Feltets omslag skjules når kunden ikke er valgt. Eksisterende lagring per levering og tidssortering beholdt. Syntaks kontrollert; iPhone-test gjenstår.

2026-12-22: Versjon 2.8 – gratis søk i Brønnøysundregistrenes enheter og underenheter ved kundenavn, Kartverkets adressesøk ved gateadresse. Valg fyller tilgjengelige felter i nytt kundeskjema. Manuell registrering beholdt. Syntaks kontrollert; API og iPhone ikke testet.

2026-12-22: Versjon 2.9 – rød Slett kunde-knapp i vareleveringens kundeskjema med bekreftelse. Kun kundemalen slettes, leveranser og bilder beholdes. Syntaks kontrollert; iPhone-test gjenstår.


2026-12-23: Versjon 3.0 – valgfri leveringsrekkefølge (positivt heltall) i manuell registrering, redigering og flervalg av kunder. Nummererte leveranser sorteres numerisk først, deretter følger øvrige leveranser etter ønsket klokkeslett. Bekreftet levert lagrer fortsatt faktisk tidspunkt i eksisterende completed-felt; knappen sperres mens lagring pågår. Faktisk klokkeslett vises i historikk, detaljer og kompakt PDF med egen statuskolonne, dato ved levering på annen dag enn planlagt, alle statuser og eksisterende ordre-/vare-/merknadsopplysninger. Ingen endring i lagring, tidligere data eller kostnader. Syntaks, sortering, tidsformat og PDF testet lokalt med fiktive leveranser (60 leveranser: 6 til 3 sider), inkludert lang tekst; enhetstest på iPhone gjenstår.

2026-12-23: Versjon 3.1 – økt høyde på de oransje hovedmenyknappene på mobil, responsivt opptil 58 px etter skjermhøyden. Mindre skjermer beholder kompakt visning, aktiv klokke, snøvarsel, beløpsfelt og øvrige sider er uendret. iPhone-visning gjenstår.

2026-12-26: Versjon 3.2 – sju-dagers snøprognose fra Yr/MET viser dato, ukedag og estimert snømengde tydelig i rødt; synlige positive prognoser beholdes selv ved delvis datadekning, mangler merkes. Oppdaterer ved åpning/fokus/nettretur og hvert 15. minutt ved aktiv app. Forespørsel avbrytes etter 15 sekunder, værfeil vises tydelig. Lenke til TV 2 Været/Pent for manuell sammenligning; ingen uoffisiell integrasjon. Brukerens gratis krav beholdt. Syntaks og simulert årsskifte (31.12 og 1.1) testet. Mobilpush for sju dager krever separat Worker-oppdatering; eksisterende 24-timersvarsel beholdt.

2026-12-27: Versjon 3.3 – snøfeltet omarbeidet etter godkjent skisse: to tallkort (24 timer og 7 dager), antall forventede snødager, kompakt varslingsstatus/grense og prognosens oppdateringsklokkeslett. Utvidet del har én rad per snødag med eksisterende tidsintervaller, temperatur, akkumulert snø og varslet grense; Snøhistorikk, Pent-lenke og separat sammenleggbar Varslingsinnstillinger med aktivering/test/deaktivering og grense. Datakilde, eksisterende server, timer, registreringer og kostnader uendret. Snøanimasjonen begrenset til værikonet. Delvis/manglende prognose merkes. Syntaks og simulerte prognoser kontrollert, inkludert 5,4 cm, tre snødager, årsskifte, datamangler og åpne detaljer; iPhone-visning gjenstår. Sju-dagers push avventer fortsatt publisering i Cloudflare.

2026-12-27: Versjon 3.4 – synlige animerte snøfnugg over hele det kompakte snøvarslingsfeltet igjen ved varslet snø neste 24 timer eller 7 dager. Redusert opasitet, ingen blokkerte trykk, respekterer redusert bevegelse. Øvrig design fra 3.3 og varslingslogikk uendret. Syntaks kontrollert; iPhone-visning gjenstår.

2026-12-28: Versjon 3.5 – hovedsiden på mobil komprimert for å få plass til ikke eksporterte timer uten unødig rulling. Redusert topp-/bunnluft, sammenfoldet snøfelt og skjermtilpassede hovedmenyknapper opptil 54 px (aktiv klokke uendret). Snøfnugg, utvidede snødetaljer og øvrige sider beholdt. Ingen innhold skjult eller funksjonsendringer; iPhone-visning gjenstår.

2026-12-28: Versjon 3.6 – Varelevering/Kunder etter godkjent forslag: Mine favoritter først og som standard, Alle kunder viser hele registeret, begge norsk alfabetisk inkl. Æ Ø Å; søk på navn/adresse/poststed, stjernevalg, kundeantall og egen rullbar liste slik at søk og knapper er tilgjengelige. Ny kunde lagres ikke som favoritt og vises deretter under Alle kunder. Redigering/sletting/avbryt returnerer til valgt liste. Eksisterende kundemaler, leveranser og ordinære kunder er uendret, ingen duplikatregistre. Import av kunder gjenstår (markeres ikke som favoritt ved senere import). Syntaks og simulerte kundeliste-/stjerne-/søketester bestått, iPhone-visning gjenstår.


2026-12-28: Versjon 3.7 – Varelevering/Kunder bruker nå hele skjermen for begge faner (Mine favoritter og Alle kunder). Søket og antall øverst, liste som fyller tilgjengelig høyde og ruller selvstendig, Ny kunde og Tilbake nederst. Tilpasset skjermhøyde og trygge skjermkanter; korte skjermer kan rulle hele siden. Ordinære kundevisninger, data, favorittvalg og øvrige funksjoner uendret. Syntaks og simulert test med 200 kunder (20 favoritter), søk, stjernevalg og retur til valgt liste bestått. Visuell test i nettleser kunne ikke kjøres fordi nettleserprogram manglet; iPhone-visning gjenstår.

2026-12-28: Versjon 3.8 – eget helsidevindu Handleliste under hvert prosjekt. Registrer vare og valgfri mengde/enhet, rediger eller slett enkeltvarer og kryss av kjøpt (kjøpte varer nederst, avkryssing kan angres). Antall gjenstående vises på prosjektknappen. Del gjenstående varer som standard, valgfritt også kjøpte varer; e-post åpner utkast til hansjhelgesen@icloud.com, SMS åpner enhetens delemeny (velg Meldinger) eller SMS-lenke, og kopiering er tilgjengelig. Ingen server for sending og ingen nye abonnement; vanlig SMS-pris kan gjelde. Handlelisten ligger i eksisterende prosjektoppføring og følger lokal lagring, sikkerhetskopi og eksisterende Firebase-synk per prosjekt. Ingen endring i eksisterende prosjektdata før brukeren legger til varer. Syntaks og simulert test av to separate prosjekter, varehandlinger, e-post, SMS, kopiering og feil ved lagring bestått. Faktisk iPhone-visning, Mail/Meldinger og live Firebase-synk ikke testet.

2026-12-28: Versjon 3.9 – egen knapp Notater på hvert prosjekt, ved siden av Handleliste. Separat helside med flere notater, valgfri overskrift, multiline fritekst for mål, avtaler og huskelapper, automatisk opprettet/endret dato, redigering og sletting med bekreftelse. Sist endrede først. Ulagrede endringer bekreftes før de forkastes; samtidig endring av samme notat på annen enhet varsles. Notater lagres i prosjektets eksisterende oppføring og følger lokal lagring, sikkerhetskopi og eksisterende Firebase-synk. Handleliste, beskrivelse og andre prosjektdata uendret. Syntaks og simulert test av to prosjekter med samme kunde, notat med linjeskift, dato, redigering, sletting, konflikt, avbryt og lagringsfeil bestått. Visuell iPhone-test og live Firebase-synk gjenstår.

2026-12-28: Versjon 4.0 – felles skjermtilpasset mobil-/nettbrettoppsett med toppfelt over rullbart innhold, trygge skjermkanter, kompakt navigasjon/kort på alle faner, Hovedmeny-knapp tilgjengelig ved rulling, start øverst også ved kalender og intern navigasjon, tilpassing når skjermtastaturet vises. Hovedmeny, Klokka, Kjørebok, Kunder, Produkter, Prosjekter, Timer, Månedsrapport, Data og kalender gjennomgått. Tidsavrunding, sikkerhetskopi, synkoppsett og rapportdetaljer kan foldes ut ved behov; synkstatus alltid synlig. Vareleveringens dagsliste, planlegging, historikk og detalj får helside på mobil med egen rullbar innholdsdel, tilgjengelige handlinger nederst (også Bekreft levert). Kunderegister, handleliste og notater beholder helside. Lange lister, skjemaer og utvidet informasjon kan fortsatt rulles; ingen data eller forretningsregler endret. Syntaks/HTML/ID-kontroll, simulert navigasjon på ti faner og 200-kunders vareleveringstest (planlegging, levert, historikk og skjermlås) bestått. Nettleserprogram ikke tilgjengelig for visuell test; faktisk iPhone-/nettbrettvisning gjenstår.

2026-12-28: Versjon 4.1 – utbedring av redigering i prosjektenes handleliste etter tilbakemelding fra iPhone. Eget redigeringsbilde med vare og mengde i brede felt, egen direkte Lagre endring-knapp uavhengig av nettleserens skjemainnsending, tekstverdier leses før tastaturet lukkes, og etter lagring returneres til handlelisten med bekreftelse. Avbryt og slett beholdt; Enter i varefelt går til mengde og Enter i mengde lagrer. Lagringsfeil eller konflikt vises i skjemaet og inntastet tekst beholdes. Ingen lagringsformat- eller dataendringer. Syntaks og simulert knappetest med 48x98 og endret vare/mengde, retur, feil/nytt forsøk, konflikt, avbryt, legg til/kryss av/slett bestått. Faktisk årsak på iPhone ikke verifisert, enhetstest og live synk gjenstår.

2026-12-28: Versjon 4.2 – snøfnugg i snøvarslingsfeltet er nå hvite, med 11 separate baner over hele bredden, variert størrelse, fallhastighet, fase, sideveis drift og opasitet. Vektorstreker erstatter blå emoji slik at fargen er konsekvent også på iPhone. Animasjon er fortsatt kun ved varslet snø, respekterer redusert bevegelse, og blokkerer ikke trykk. Prognoser, varsling og øvrig app uendret. Syntaks og simulert opprettelse av snøfnugg kontrollert; faktisk visning på iPhone gjenstår.


2026-12-30: Versjon 6.7 – rettet manglende synkronisering av varelevering mellom enheter. Egne Firebase-poster for planlagte og utførte leveranser, leveringsdato, tidspunkt, rekkefølge, status og merknader. Tidligere lokale leveranser migreres ved åpning av Varelevering på en innlogget enhet; endringer og slettinger køes lokalt og synkroniseres ved nettforbindelse. Historikk og åpen månedsrapport oppdateres ved nye skydata, og synkstatus vises i modulen. Bilder beholdes lokalt, ikke lastet opp. Ingen endring i øvrige datatyper, PDF-format eller kunderegister. JavaScript-syntaks og simulert test med to enheter, eksisterende leveranse, statusendring begge veier, lokal endring under gammel skyvisning, tidspunkt, bilder og sletting bestått. Live Firebase-regler og iPhone-test gjenstår.


2026-12-30: Versjon 6.8 – hovedmeny ved start og retur til appen på mobil, nettbrett og PC. Lukker navigasjonsvinduer for varelevering, leveringshistorikk, dagsliste uten ulagrede endringer, månedsrapport, kundeliste, vær og prosjektets handleliste/notater når trygt. Beskytter ulagrede skjemaer, aktiv leveringsdetalj med navigasjon/kamera, lagring og kalenderpåminnelser. Pågående timer og lagrede registreringer endres ikke. Syntakskontroll av alle inline-skript og endrede JS-filer samt simulert oppstart/retur, lukking av nestede visninger og beskyttet redigeringsvindu bestått. Faktisk iPhone- og PC-test gjenstår.


2026-12-30: Versjon 6.9 – felles sikkerhetskopi og gjenopprettingsdialog for Helgesen-appene. Eksport av aktive Firebase-poster (inkludert kalender og varelevering), lokale arbeidsbilder tilknyttet lagrede økter, lokale leveringsbilder og tidsavrunding. Filer merkes med app og konto. Forhåndsvisning og valg av manglende/endrede poster, automatisk lokal førkopi, fem nyeste lokale kopier. Gjenoppretting beholder andre poster, kontrollerer skyversjoner og rapporterer eventuell delvis gjenoppretting. Tidligere Drift-JSON kan importeres som aktivt valgt eldre fil. Aktiv klokke, eksterne varsler/kalenderkoblinger gjenopprettes ikke automatisk. Syntakskontroll og simulert transaksjonstest bestått; live Firebase, iPhone-delingsmeny og bilder med reelle data må testes. Fredagsautomatisering ikke aktivert.
