# Minitimanttien kahvio

Jaettu ilmoittautumislista joukkueen ottelukahvioon. Vanhemmat merkitsevät linkin takaa,
mihin vuoroon he tulevat ja mitä leivonnaisia tai tarvikkeita he tuovat.

```
public/index.html              koko käyttöliittymä (ei riippuvuuksia, ei build-vaihetta)
netlify/functions/state.mjs    /api/state — lista, sen muutoslogiikka ja aloitussisältö
netlify.toml                   julkaisuhakemisto ja otsakkeet
```

## Deploy

```bash
npm install
npx netlify-cli deploy --prod
```

Tai kytke repo Netlifyyn selaimessa: publish directory `public`, ei build-komentoa.
Netlify Blobs ottaa säilön käyttöön itsestään — mitään ei tarvitse erikseen luoda.

Paikallisesti:

```bash
npx netlify-cli dev
```

`netlify dev` tarvitaan, koska se emuloi Blobs-säilön. Pelkkä staattinen palvelin
näyttää sivun, mutta `/api/state` ei vastaa.

## Suojaus koodilla (valinnainen)

Ilman asetuksia lista on auki kaikille, joilla on linkki. Lukitse se koodilla:

```bash
npx netlify-cli env:set KAHVIO_KEY joukkueenkoodi
```

Jaa linkki muodossa `https://<sivusto>.netlify.app/?k=joukkueenkoodi`. Sivu ottaa
koodin talteen ja siivoaa sen osoiteriviltä, joten se ei jää näkyviin. Ilman koodia
sivu kysyy sen. Tämä ei ole vahva suojaus — se estää satunnaisen ohikulkijan,
ei määrätietoista.

## Miten se toimii

Koko lista on yksi JSON-dokumentti Netlify Blobsissa. Selain ei kirjoita sitä suoraan,
vaan lähettää **operaatioita** (`join`, `leave`, `edit`, `rename`, `addrow`, `delrow`,
`event`). Palvelin soveltaa operaation ja palauttaa uuden tilan.

Kaksi seurausta, jotka kannattaa tietää:

- **Muutoslogiikka on vain yhdessä paikassa** (`applyOp` funktiossa). Selain ei kopioi
  sitä, joten selaimen ja palvelimen näkemys ei voi erkaantua.
- **Jokaisella operaatiolla on oma tunniste** ja palvelin muistaa 200 viimeisintä.
  Jos sama pyyntö lähtee kahdesti — nappia painettiin kahdesti, verkko takkusi — se
  sovelletaan vain kerran.

Selain hakee listan uudelleen 12 sekunnin välein ja aina kun välilehti palaa etualalle,
joten toisen vanhemman merkintä ilmestyy näkyviin ilman sivun lataamista.

## Aloitussisältö

`SEED` tiedostossa `netlify/functions/state.mjs` luetaan **vain kerran**, ensimmäisellä
kerralla kun säilö on tyhjä. Sen jälkeen totuus on tallennettu lista, eikä `SEED`:in
muokkaaminen enää muuta mitään.

Seuraavaa ottelua varten ei tarvitse koskea koodiin: otsikko, paikka, päivä ja kello
muokataan sivun **Muokkaa**-napista, ja rivit lisätään ja poistetaan käyttöliittymästä.

Jos lista pitää nollata kokonaan, poista avain `state` säilöstä `kahvio` — seuraava
lataus rakentaa sen uudelleen `SEED`:istä.

## Mitä kuka saa muokata

Kaikki, joilla on linkki, voivat muokata kaikkea — kuten alkuperäisessä
Excel-taulukossa. Sivu varmistaa erikseen, jos olet poistamassa jonkun toisen
merkintää tai rivin, jolle on jo ilmoittauduttu. Nimi tallentuu vain selaimen
omaan muistiin, ei palvelimelle.
