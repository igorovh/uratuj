# Uratuj jedną piosenkę

Gra przeglądarkowa z polskimi przebojami. Z każdego roku od 1980 do 2026 ratujesz tylko jedną piosenkę, a reszta przepada.

**Zagraj: [uratuj.igor.ovh](https://uratuj.igor.ovh)**

![Ekran startowy gry](docs/screenshots/1-start-desktop.png)

> **In English:** a Polish take on [Save One Game](https://saveonegame.com). For every year from 1980 to 2026 you listen to 20 Polish hits, save one, and see what share of other players saved the same song. At the end you get "Moja kaseta" (My tape), a summary you can share by link. Built with Vite, React 19 and TypeScript, served by a small Bun server with SQLite for anonymous votes. No accounts, no cookies.

## Co to jest

Polska wersja [Save One Game](https://saveonegame.com) (autor oryginału: kushlord). W oryginale ratujesz gry, filmy, seriale i muzykę z całego świata. Tutaj ratujesz polskie piosenki: od Maanamu i Kombi, przez lata 90. i 2000., po dzisiejsze single.

## Jak grać

1. Wybierz, ile piosenek ma mieć każdy rok: 5, 10, 15 albo 20. Potem kliknij „Zaczynamy” albo wybierz rok.
2. Pierwsza piosenka odsłania się sama. Ty decydujesz, kiedy przełączyć na kolejną. Kliknij przycisk „Następna piosenka” lub dowolną pozycję na liście. „Pokaż wszystkie” odsłania cały rok.
3. Kliknij „Uratuj tę piosenkę”. Na małych okładkach zobaczysz wyniki graczy. Zagra zwycięzca głosowania, a na kasecie zostanie Twój wybór. Przy remisie gra nie zmieni piosenki.
4. Przejdź do następnego roku. Wybór możesz zmienić: wróć do roku i uratuj inną.
5. Na końcu dostajesz „Moją kasetę”: wszystkie uratowane piosenki w jednym miejscu. Udostępnij ją linkiem.

## Funkcje

- 20 polskich przebojów na każdy rok od 1980 do 2026, z okładkami. Na YouTube możesz słuchać do końca nagrania, zwykle od refrenu. Gdy filmu nie ma lub nie działa, gra 30-sekundowa próbka z Apple Music.
- Krótsze wersje: top 5, 10 albo 15 piosenek z każdego roku według głosów graczy. Działają też w grze z czatem.
- Anonimowe statystyki: jaki procent graczy uratował daną piosenkę.
- Oś lat, skok do dowolnego roku i powrót do wcześniejszych wyborów.
- Szybki tryb, sterowanie odtwarzaniem i głośnością.
- Linki do całej piosenki w Apple Music, Spotify, YouTube i Tidal.
- Pojedynek piosenek: po skończonej grze piosenki z kasety stają do pojedynków po dwie, aż zostanie jedna. Postęp zostaje w przeglądarce, ostatni wybór można cofnąć.
- „Moja kaseta” z linkiem do udostępnienia (`/k/...`). Link pokazuje w komunikatorach i mediach społecznościowych podgląd z mozaiką okładek.
- „Graj z czatem”: streamer łączy grę z czatem Twitcha albo Kicka, widzowie głosują, pisząc numer piosenki. Liczy się ostatni głos każdej osoby, a nieodkrytych piosenek nie da się wybrać.
- Jasny i ciemny motyw, układ na telefon.
- Bez kont i bez ciasteczek. Postęp zostaje w przeglądarce.

## Zrzuty ekranu

| Rok w grze | Po uratowaniu piosenki |
| --- | --- |
| ![Lista piosenek z 1980 roku](docs/screenshots/2-game-desktop.png) | ![Procent graczy przy każdej piosence](docs/screenshots/3-game-saved-desktop.png) |

| Moja kaseta | Ciemny motyw |
| --- | --- |
| ![Podsumowanie uratowanych piosenek](docs/screenshots/4-tape-desktop.png) | ![Gra w ciemnym motywie](docs/screenshots/6-game-dark.png) |

| Telefon | Podgląd udostępnionej kasety |
| --- | --- |
| <img src="docs/screenshots/5-game-mobile.png" alt="Gra na telefonie" width="300"> | <img src="docs/screenshots/7-share-preview.jpg" alt="Mozaika okładek w podglądzie linku" width="360"> |

## Skąd te piosenki

Na każdy rok wybieramy polskie przeboje, które były wtedy popularne i które ludzie dalej pamiętają. Mieszamy gatunki: pop, rock, hip-hop, disco polo i alternatywę.

Kryteria:

- listy przebojów (m.in. Trójki, AirPlay i OLiS),
- festiwal w Opolu i to, co grało radio,
- popularność w serwisach streamingowych,
- rok to rok pierwszego wydania singla albo płyty, sprawdzany głównie w Wikipedii,
- jeden wykonawca ma najwyżej 2 piosenki w roku,
- piosenka musi być na YouTube albo w Apple Music.

To nie jest oficjalne notowanie, tylko nasz wybór.

## Prywatność

- Nie ma kont, ciasteczek ani reklam.
- Wybory i ustawienia zostają w `localStorage` przeglądarki.
- Na serwer trafia tylko rok, wybrana piosenka, wersja gry (5, 10, 15 albo 20) i losowy identyfikator przeglądarki. Serwer zapisuje go jako skrót SHA-256.
- Adres IP służy tylko do limitów zapytań. Serwer trzyma go w pamięci jako skrót z losową solą i nigdy nie zapisuje go na dysku.
- Odwiedziny liczy [Umami](https://umami.is) na własnym serwerze, bez ciasteczek.
- Okładki i zapasowe próbki ładują się prosto z serwerów Apple, a okładki piosenek spoza Apple Music z serwerów YouTube.
- W trybie „Graj z czatem” przeglądarka łączy się bezpośrednio z czatem Twitcha albo Kicka. Wiadomości z czatu nie trafiają na serwer gry.

Pełna polityka prywatności jest w grze: [uratuj.igor.ovh/#/prywatnosc](https://uratuj.igor.ovh/#/prywatnosc).

## Uruchomienie lokalnie

Potrzebujesz [Node.js](https://nodejs.org) (do budowania frontendu) i [Bun](https://bun.sh) (do serwera).

```bash
npm install

# serwer API na porcie 3000 (głosy w data/votes.sqlite)
bun server/index.ts

# w drugim terminalu: frontend z hot reloadem, /api idzie do localhost:3000
npm run dev
```

Gra działa też bez serwera API, tylko bez statystyk.

Wersja produkcyjna:

```bash
npm run build   # typecheck + build do dist/
npm start       # bun server/index.ts serwuje dist/ i API
```

Zmienne środowiskowe serwera:

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT` | `3000` | port HTTP |
| `DB_PATH` | `data/votes.sqlite` | plik bazy SQLite z głosami |
| `KILL` | puste | wyłącza części serwera przy dużym ruchu, np. `stats,votes,og,analytics` |
| `ADMIN_TOKEN` | brak | włącza panel statystyk pod `/admin` (min. 16 znaków); kod służy tylko do dodania pierwszego klucza dostępu (passkey) |

Te same słowa można wpisać do pliku `kill` obok bazy (na produkcji `/data/kill`). Serwer czyta go co 5 sekund, więc nie trzeba restartu: `echo stats votes > /data/kill`, a `: > /data/kill` włącza wszystko z powrotem. `stats` i `votes` ukrywają procenty (gra działa dalej), `og` zamienia obrazki kaset na ogólny `og-image.png`, `analytics` usuwa skrypt Umami ze strony.

Przy buildzie możesz ustawić `BASE_PATH` (domyślnie `/`), jeśli statyczna kopia gry działa pod podścieżką.

### Lista piosenek

Źródłowe listy są w `data/raw/songs-*.json`, po jednym pliku na dekadę:

```json
{ "year": 1980, "artist": "Maanam", "title": "Boskie Buenos", "itunesId": 693088756 }
```

Po zmianie list uruchom:

```bash
npm run songs
```

Skrypt `scripts/resolve-songs.mjs` pobiera z iTunes API okładki i adresy próbek i zapisuje gotową listę do `src/data/songs.json`. Jeśli `itunesId` nie ma próbki, szuka piosenki po wykonawcy i tytule.

Link do kasety zapisuje pozycję piosenki na liście danego roku. Kolejność dla każdej wersji linków jest zamrożona w `src/data/share-v*.json`, więc zmiany w `songs.json` nie psują starych linków. Nową wersję tworzy `node scripts/freeze-share-order.mjs <N>`, a potem trzeba podbić `CURRENT` w `src/share.ts`.

### Krótsze wersje: top 5, 10 i 15

Przy otwarciu strony i po wybraniu „Od nowa” gra układa listy dla wszystkich lat z wyników `/api/stats`. Liczą się tylko głosy z wersji z 20 piosenkami, bo tam każdy utwór ma równe szanse. Przy remisie lub braku głosów decydują wyświetlenia najpopularniejszego nagrania na YouTube (`data/youtube/views.json`).

Listy pozostają takie same do końca sesji, także po powrocie do menu. Jeśli uratowana wcześniej piosenka wypadła z rankingu, gra pokazuje ją dodatkowo. Gdy nie uda się pobrać wyników, gra używa zapasowego rankingu z `src/data/ranking.json`.

```bash
npm run views   # tylko po dodaniu piosenek; potrzebuje yt-dlp; -- --all pobiera wszystko od nowa
npm run rank    # opcjonalnie: odświeża zapasowy ranking z uratuj.igor.ovh (inny adres: STATS_URL)
```

Przy każdym głosie serwer zapisuje wersję, w której padł. Głos liczy się w procentach tej wersji i krótszych, nigdy dłuższych: kto wybierał z 20 piosenek, widział też całe top 5, ale nie odwrotnie.

### Tryb roboczy: skrócona lista

Do ręcznego wyboru piosenek na skróconą wersję gry służy lokalna strona:

```bash
npm run curate
```

Otwiera się zwykły widok gry (domyślnie `http://localhost:3026/?roboczy`), z odtwarzaczem YouTube, przełącznikiem Apple Music i osią lat. Zamiast ratować jedną piosenkę, zaznaczasz kilka w każdym roku: przyciskiem przy piosence albo ikoną obok wiersza na liście. Każda zmiana od razu zapisuje się w `src/data/short-list.json` (`target` i lista wybranych `id` per rok, w kolejności z gry). Na razie gra nie korzysta jeszcze z tego pliku.

## Wdrożenie (Docker)

`Dockerfile` buduje frontend w Node i uruchamia serwer w obrazie `oven/bun`. Głosy trzymaj na wolumenie `/data`.

```bash
docker build -t uratuj .
docker run -d -p 3000:3000 -v uratuj-data:/data uratuj
```

Obraz ma healthcheck na `/api/health`. Produkcja działa na [Coolify](https://coolify.io) za Cloudflare. Serwer bierze adres IP odwiedzającego z nagłówka `CF-Connecting-IP`, a gdy go nie ma, z `X-Real-IP`.

## Struktura projektu

```
data/raw/            listy piosenek na każdą dekadę
scripts/             resolve-songs.mjs buduje src/data/songs.json,
                     find-views.mjs zbiera wyświetlenia, rank-songs.ts zapisuje ranking zapasowy,
                     freeze-share-order.mjs zamraża kolejność dla linków,
                     curate.mjs uruchamia grę w trybie roboczym (skrócona lista)
server/index.ts      serwer Bun: API głosów, pliki statyczne, nagłówki bezpieczeństwa
server/share.ts      tagi Open Graph i obrazek z okładkami dla /k/...
server/og.ts         limit równoległych obrazków kaset i obrazek zastępczy
server/votes.ts      kolejka głosów, liczniki i gotowy JSON statystyk
server/static.ts     pliki z dist/ w pamięci (br/gzip, ETag), archiwum starych assetów
server/kill.ts       wyłącznik awaryjny (KILL, plik /data/kill)
src/                 frontend w React
  App.tsx            ekrany i stan gry
  Menu.tsx           ekran startowy
  Game.tsx           rok w grze: lista piosenek, odtwarzacz, oś lat
  Summary.tsx        Moja kaseta
  share.ts           kodowanie wyborów w linku do kasety
  votes.ts           wysyłanie głosów i pobieranie statystyk
  voteStats.ts       procenty dla wersji 5, 10, 15 i 20
  ranking.ts         wybór piosenek do krótszych wersji na podstawie głosów z wersji 20
  chat.ts, useChat*.ts, ChatBar.tsx, ChatConnect.tsx
                     tryb „Graj z czatem” (Twitch i Kick)
  data/songs.json    gotowa lista piosenek
  data/share-v*.json zamrożona kolejność piosenek dla każdej wersji linków
  data/ranking.json  ranking zapasowy na wypadek braku statystyk
  data/short-list.json wybór piosenek z trybu roboczego
public/              ikony, obrazek Open Graph, robots.txt, sitemap.xml
Dockerfile
```

API serwera:

| Metoda | Ścieżka | Opis |
| --- | --- | --- |
| `GET` | `/api/stats` | liczba głosów na każdą piosenkę w każdym roku: `years` z wersji 20, `shorter` osobno z wersji 5, 10 i 15 |
| `POST` | `/api/votes` | zapis głosów (`{ voterId, votes: [{ year, songId, size }] }`); `size` to 5, 10, 15 albo 20, domyślnie 20 |
| `GET` | `/api/health` | healthcheck |
| `GET` | `/api/kick/channel/:kanał` | ID czatu i klucz Pushera dla kanału na Kicku (z cache) |
| `GET` | `/k/:kod` | strona udostępnionej kasety z tagami Open Graph |
| `GET` | `/og/k/:kod.jpg` | obrazek podglądu z okładkami |

## Zgłoś brakującą piosenkę

Brakuje Twojej ulubionej piosenki, a była wysoko w notowaniach? Rok się nie zgadza? Coś nie działa?

- załóż [issue na GitHubie](https://github.com/igorovh/uratuj/issues),
- albo napisz na X: [@igorovh](https://x.com/igorovh).

Pull requesty z poprawkami list w `data/raw/` też są mile widziane. Podaj źródło: notowanie, Wikipedię albo link do Apple Music.

## Podziękowania

- [Save One Game](https://saveonegame.com) od kushlord: pomysł i oryginalna gra. To nieoficjalna polska wersja, niezwiązana z autorami oryginału.
- YouTube: teledyski i nagrania, z których grają piosenki.
- Apple Music / iTunes: okładki i zapasowe 30-sekundowe próbki.

## Licencja

Kod jest na licencji [MIT](LICENSE).

Licencja nie obejmuje muzyki. Tytuły piosenek, okładki i próbki audio należą do ich właścicieli. Nazwy Apple Music, Spotify, YouTube i Tidal to znaki towarowe ich właścicieli. Projekt nie jest z nimi powiązany.
