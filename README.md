# Gerda, publik sida

Gerdas publika sida med konton (namn och pinkod, sparade i SQLite).

## Köra på servern

Databasen måste ligga på en volym, annars försvinner alla konton vid nästa uppdatering.
Lägg till detta på tjänsten i din YAML:

```yaml
    volumes:
      - gerda-data:/data
```

och längst ned i filen:

```yaml
volumes:
  gerda-data:
```

Porten i containern är 8080, som förut. Utan compose:

```sh
podman run -d --name gerda --restart=always -p 127.0.0.1:8080:8080 -v gerda-data:/data ghcr.io/gerdaai/gerda-controlpanel:latest
```

Appen förutsätter att Caddy står framför och skickar `X-Forwarded-For` och `X-Forwarded-Proto`,
vilket `reverse_proxy` gör.

## Adminsidan

Finns på `/admin/`. Där kan man ge mynt, ändra världsnivå, ta bort konton och rensa Gerdas logg.

- Caddy måste skicka **allt** under `/admin` genom Authelia och kopiera headern `Remote-User`:

  ```
  @admin path /admin /admin/*
  forward_auth @admin <din authelia-adress> {
          uri /api/authz/forward-auth
          copy_headers Remote-User Remote-Groups Remote-Name Remote-Email
  }
  ```

- Lägg ditt Authelia-användarnamn i YAML-filen. Utan det är adminsidan stängd.

  ```yaml
      environment:
        - ADMIN_USERS=dittnamn
  ```

## API för Gerda-Server

Pi:n kontaktar alltid sidan, aldrig tvärtom.

Lägg en hemlig nyckel i YAML-filen (minst 32 tecken, skapa med `openssl rand -hex 32`). Utan den tar sidan inte emot något.

```yaml
    environment:
      - PI_KEY=nyckeln
```

Pi:n skickar `POST /api/pi` med `Authorization: Bearer <nyckeln>` och `Content-Type: application/json`:

```json
{
  "meters": { "fullness": 62, "energy": 48, "wonder": 81, "joy": 55, "calm": 37, "hygiene": 22 },
  "log": [
    { "at": "2026-12-10T12:40:00+01:00", "did": "dug", "said": "This ground feels soft.", "why": "her wonder was high" }
  ]
}
```

- `log` är allt sedan sist. Den nyaste raden visas som det hon gör nu.
- `at` och `did` krävs. `said`, `why` och `meters` kan utelämnas.
- Högst 1000 rader per anrop. Samma rad två gånger sparas bara en gång.
- Loggen sparas i 60 dagar.

Tokens per verklig dag (valfritt):

```json
"tokens": [ { "date": "2026-12-10", "level": "everyday", "asks": 3, "in": 639, "out": 147 } ]
```

- `level` är `everyday` eller `deep`. En rad ersätter den gamla för samma `date` och `level`. `in` är frågorna, `out` svaren.
- Heltal från 0, högst 1000 rader per anrop. Raderna sparas tills vidare.

Mynt till längtan (valfritt), enligt `gerda-sandaren.md`:

- Pi:n skickar `coinLimit` (5 förvalt), `trade` (först när den är `true` kan besökare ge mynt) och `coinsTaken`. En sparlängtan kan ha `saved` och `price` (`null` tills ägaren satt ett pris).
- Svaret har `coins`: `{ id, longingId, amount, from }` för alla mynt Pi:n inte kvitterat.
- Köper någon hela saken kommer den som gåva i ett brev: `{ name, longingId }`.
- Sidan tar emot högst `coinLimit` mynt per verklig dag (svensk tid), från alla tillsammans.

Det hon vill och längtar efter (valfritt):

```json
{
  "wants": [ { "id": "w1", "text": "...", "strength": 70 } ],
  "longings": [
    { "id": "l1", "kind": "save", "text": "..." },
    { "id": "l2", "kind": "practice", "text": "...", "progress": 35 }
  ]
}
```

- Skickas en lista ersätter den hela den gamla. Utelämnas den ligger den gamla kvar. `[]` tömmer.
- `id` (högst 64 tecken) unikt i listan, `text` högst 200 tecken, `strength` och `progress` heltal 0–100, högst 100 rader per lista.
- Starkast `strength` visas överst.

## Butiken

Saker skapas på adminsidan: namn, beskrivning, grundpris, antal och en eller flera rörelser.

- Priset går upp 1 mynt för var 3:e såld sak (av samma sort) de senaste 24 timmarna, högst till det dubbla.
- En slutsåld sak syns inte i butiken förrän antalet fylls på.
- Besökare ser inte rörelserna.
- Tas en sak bort har de som köpt den den kvar.

Rörelsernas namn i databasen (Gerda-Server behöver använda samma):

walk, jog, run, jump, climb, crawl (krypa), slither (kräla), wade, float, swim, stand, sit, lie, bend, crouch, lift, carry, pull, push, throw, dig, chop (hugga), hit (slå), cut (skära), snip (klippa), grip, squeeze, twist, braid, tie, pour, rub, eat, drink, dress, look, point, wave, dance, sleep (sova), rest (vila)

## Brev, torget, mynt och nivåer

Reglerna finns i `server/town.js`.

- `POST /api/pi` svarar med `places` och `letters` (alla brev som inte är hittade). Pi:n kan skicka `"found": [brevnummer]` och `"places": [{ "lat": 55.71, "lon": 13.2, "visits": 4 }]` (högst 20 förslag).
- Veckomynt: 1 + nivå/2, avrundat uppåt. Nivåpoäng: 0, 10, 25, 50, 80, 120, 170, 230, 300, 400.
- Nivån sjunker efter 14 + 7 × nivå dagar utan besök, 10 poäng i veckan.
- Oanvända konton raderas efter 3 månader + 1 per nivå över 1.

## Stånden

Medlemmen väljer plats (bland platserna på adminsidan), en ledig ståndplats (antal per plats ställs in i admin, 5 förvalt), bord, tak, tygfärg och prydnad. Allt väljs ur listor (`STALL_PARTS` i `server/town.js`). Svaret på `POST /api/pi` har även `stalls`:

```json
[ { "id": 3, "placeId": 2, "spot": 1, "owner": "...", "level": 1, "table": "wood", "roof": "straw", "cloth": "red", "ornament": "lantern" } ]
```

## Utseendet

Medlemmen väljer hårfärg, hårlängd, kroppsbyggnad, klädfärg och högst 4 saker (en av varje typ). Grundkläderna och vilka färger som finns följer världsnivån (`server/looks.js`). Figuren ritas i `site/figure.js`. En butikssak märks som bärbar på adminsidan (typ och lägsta nivå). I `stalls` skickas `look` till Pi:n, eller `null`:

```json
"look": { "level": 3, "clothes": "a whole woollen tunic and leather shoes", "hair": "black", "length": "short", "build": "tall",
  "colour": "yellow", "outfit": 1, "worn": [ { "item": 4, "type": "hat", "name": "Straw hat" } ] }
```

## Stillbild och klipp

`POST /api/pi` tar även `snapshot` och `clips` (formatet står i `server/pictures.js`). Sidan ritar dem själv med three.js (`site/view.js`, byggd efter Gerda-Servers `web/gerda.js`).

- Den senaste stillbilden visas under Now. De fem nyaste klippen visas i fliken Highlights.
- På adminsidan kan ett klipp sparas för alltid (`/admin/api/clips`, `/admin/api/clip`).
- En trasig bild hoppas över utan att resten av anropet stoppas.
- `GET /api/pictures` ger stillbilden och listan med klipp, `GET /api/clip?id=` ett klipp.
- `POST /api/pi` får vara högst 1 MB.

## Kartan

Fliken Map ritar en egen karta av punkterna. Punkter och texter ändras på adminsidan (fliken Map). `GET /api/map` ger `points` och `gerda` (var hon senast var).

`POST /api/pi` tar även, valfritt:

```json
{
  "position": { "lat": 55.70458, "lon": 13.1965 },
  "log": [ { "at": "2026-12-11T12:40:00+01:00", "did": "stood", "said": "...", "lat": 55.70458, "lon": 13.1965 } ]
}
```

- `position` är var hon är nu. `lat` och `lon` på en loggrad är var hon var då.
- Det senaste hon sagt inom en punkts avstånd (20 m förvalt) visas vid punkten och sparas även efter loggens 60 dagar.
- Trasiga eller utelämnade positioner hoppas över utan att anropet stoppas.
- I `snapshot.land` och `clips[].land` kan `house: [öst, nord]` (meter från grottan) skickas. Då ritas huset med fönster och lyktor.

## Tidningen

Fliken Paper. Reglerna finns i `server/paper.js`. En vecka slutar söndag 20.00, svensk tid.

`POST /api/pi` tar även, valfritt:

```json
{ "paper": { "id": "2026-w50", "title": "...", "text": "..." }, "salaryTaken": [1], "grumblesTaken": [1] }
```

- `paper`: ett nytt nummer. `id` högst 64 tecken, `title` högst 200, `text` högst 20000. Högst ett per vecka, skicka om tills anropet lyckats.
- Svaret har `salary`: `{ id, coins }` (lön, utanför gränsen för mynt per dag) och `grumbles`: `{ id, text }`. Båda skickas tills Pi:n kvitterat.
- Andelsägarnas recensioner kommer som vanliga brev i `letters`, på platsen Liberiet.

## Köra lokalt (Node 24)

```sh
node server/server.js     # http://localhost:8080
node --test test/*.test.js
```

## Filer

- `site/`: själva sidan.
- `admin/`: adminsidan.
- `server/`: webbserver och konton. `names.js` är namnlistorna.
- `test/`: tester, körs även av GitHub före bygget.
- `Containerfile`: paketet.
