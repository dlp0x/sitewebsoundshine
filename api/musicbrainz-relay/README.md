# Relais MusicBrainz soundSHINE

Petit service Node.js sans dépendance externe qui effectue la recherche MusicBrainz
et vérifie les pochettes dans Cover Art Archive.

## Prérequis

- Node.js 18 ou plus récent (API `fetch` native).
- Le service doit être exécuté sur le VPS.
- Nginx doit transmettre `/api/cover` vers `http://127.0.0.1:8787/api/cover`.

## Démarrage manuel

Depuis le dossier `api/musicbrainz-relay` :

```bash
APP_ORIGIN=https://soundshineradio.com \
MUSICBRAINZ_USER_AGENT="soundSHINE Radio Cover Lookup/1.0 (https://soundshineradio.com)" \
node server.mjs
```

Le service écoute sur `127.0.0.1:8787`. Il n'est pas exposé directement à Internet.

## Configuration Nginx

Ajouter cette route dans le bloc `server` HTTPS du site :

```nginx
location = /api/cover {
    proxy_pass http://127.0.0.1:8787/api/cover;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

Puis valider et recharger Nginx :

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Test

Une fois le service démarré et Nginx configuré :

```bash
curl -i "https://soundshineradio.com/api/cover?artist=Daft%20Punk&title=One%20More%20Time"
```

La réponse JSON contient `coverUrl` (URL de la pochette) ou une chaîne vide
si aucune pochette n'est disponible.

## Comportement

- Une seule file globale limite les appels MusicBrainz à environ une requête par seconde.
- Les requêtes simultanées pour la même piste sont regroupées.
- Les résultats, y compris les absences de pochette, sont mis en cache pendant 30 jours.
- Le cache en mémoire est limité à 2 000 pistes.
- MusicBrainz est interrogé avec un User-Agent identifiable.
- Le navigateur ne contacte que le domaine soundSHINE; la recherche externe reste côté serveur.
