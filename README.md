# Bibulle

Lecteur web installable (Android) pour vos CBZ, CBR et PDF rangés dans Google Drive. Il n'y a pas de serveur : l'application lit Drive directement depuis le navigateur.

## Mise en ligne

1. Poussez ce dépôt sur GitHub, puis dans **Settings → Pages**, choisissez **Source : GitHub Actions**. (Avec un compte GitHub gratuit, Pages exige un dépôt public. Le code ne contient ni livre ni identifiant.)
2. Ouvrez l'adresse publiée : l'application guide la création de l'ID client Google et affiche l'URI de redirection à recopier.
3. Sur Android, dans Chrome : menu → **Ajouter à l'écran d'accueil**. Saisissez le même ID client sur chaque appareil, ou définissez `VITE_GOOGLE_CLIENT_ID` à la compilation.

N'importe quel hébergement statique en HTTPS convient : il suffit d'y déposer `dist/`.

## Fonctionnement

- **Accès** : lecture seule sur Drive. Progression, classement et réglages sont enregistrés dans l'espace privé de l'application (`appDataFolder`), et la modification la plus récente l'emporte.
- **CBZ et PDF** : seules les pages utiles sont téléchargées. **CBR** : le fichier entier est nécessaire ; les quatre derniers restent en cache.
- **Séries** : déduites du nom de fichier, puis de `ComicInfo.xml` s'il existe, puis de vos corrections.
- **Informations** : AniList, Google Books, Open Library, et ComicVine avec une clé. Les titres des séries leur sont envoyés ; cela se désactive dans les réglages.

## Développement

```bash
npm install
npm run dev
npm test                                   # tests unitaires
python3 tests/fixtures.py && npm run build && npm run e2e   # parcours complet (Playwright, Pillow et rar requis)
```
