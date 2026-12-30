# GuideIA, version de test

Copie de la branche `claude/mode-rando` de tpicot06/GuideIA, pour essayer avant la mise en ligne. Même adresse de base que le vrai site : la clé, le carnet et les réglages sont communs.

Guide touristique de poche sur une carte : mode libre ou circuit, à pied ou en voiture, partout en France et au-delà (selon la couverture de Wikipédia en français).

- Application web statique, sans serveur ni étape de construction. Ouvrir `index.html` via HTTPS (ou `localhost`).
- Lieux : Wikipédia. Carte : OpenStreetMap. Itinéraires : routing.openstreetmap.de. Récits : API Claude, avec la clé saisie dans les réglages.
- La clé, les traces et les photos restent dans le navigateur. Ne jamais mettre de clé dans ce dépôt.
- `lib.js` : calculs, testés par `node tests.mjs`. `app.js` : interface. `sw.js` : cache hors ligne.
- `rando.js` : mode Rando (circuit GPX exporté d'AllTrails, place sur le sentier, date et position des photos). Sommets, lacs et refuges : overpass-api.de.
- `vendor/` : Leaflet 1.9.4 et `@anthropic-ai/sdk` 1.25.0 (regroupé par esbuild, format ESM), `mp4-muxer` 5.2.2, police Patrick Hand, `aac.worker.js` tiré de `@mediabunny/aac-encoder` 1.66.8 (MPL-2.0, contient FFmpeg sous LGPL 2.1 ; sources : github.com/Vanilagy/mediabunny).
- `backup.js` : sauvegarde et reprise des visites dans un seul fichier (sans la clé Claude).
- `film.js` : dessin du film souvenir. `video.js` : bande-son et encodage, sur le téléphone.
- `musique/aventure.mp3` : « Adventure - Adventure Music » de gr0za, https://pixabay.com/music/orchestral-adventure-adventure-music-596441/, sous Pixabay Content License (à ne pas redistribuer seul).

Adresse : https://tpicot06.github.io/GuideIA-test/. Toute modification de la branche `main` met le site à jour.
