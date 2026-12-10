# Gerda, publik sida

Steg 1: sidan med **exempeldata**. Inga konton, ingen databas och ingen koppling till Raspin än.

## Installera på servern

När GitHub har byggt paketet:

```sh
podman run -d --name gerda --restart=always -p 127.0.0.1:8080:8080 ghcr.io/gerdaai/gerda-controlpanel:latest
```

Lägg in i serverns Caddyfile (byt domänen) och ladda om Caddy:

```
gerda.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

Det förutsätter att Caddy körs direkt på servern, inte i en egen container.

Nekas hämtningen av paketet är det troligen privat. Gör det publikt under
paketets inställningar på GitHub, eller logga in med `podman login ghcr.io`.

## Uppdatera

```sh
podman pull ghcr.io/gerdaai/gerda-controlpanel:latest
podman rm -f gerda
podman run -d --name gerda --restart=always -p 127.0.0.1:8080:8080 ghcr.io/gerdaai/gerda-controlpanel:latest
```

Autostart efter omstart av servern är inte inställt än.

## Titta på sidan utan Podman

```sh
cd site && python3 -m http.server 8000
```

## Filer

- `site/`: själva sidan. `data.json` innehåller exempeldatan.
- `site/fonts/`: typsnitten, med licenser.
- `Containerfile` och `Caddyfile`: paketet.
- `.github/workflows/build.yml`: bygger paketet vid varje ändring på `main`.
