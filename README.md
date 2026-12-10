# Gerda, publik sida

Sidan med **konton** (namn och pinkod, sparade i SQLite). Allt annat är fortfarande **exempeldata**.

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

Finns på `/admin/`. Där kan man ge mynt, ändra världsnivå och ta bort konton.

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

## Köra lokalt (Node 24)

```sh
node server/server.js     # http://localhost:8080
node --test test/*.test.js
```

## Filer

- `site/`: själva sidan. `data.json` innehåller exempeldatan.
- `admin/`: adminsidan.
- `server/`: webbserver och konton. `names.js` är namnlistorna.
- `test/`: tester, körs även av GitHub före bygget.
- `Containerfile`: paketet.
