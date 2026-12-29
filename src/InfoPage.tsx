export type InfoTopic = "privacy" | "about" | "terms";

const ISSUES = "https://github.com/igorovh/uratuj/issues";
const AUTHOR = "https://github.com/igorovh";
const EMAIL = "contact@igor.ovh";
const ORIGINAL = "https://saveonegame.com";

type Props = { topic: InfoTopic; onBack: () => void };

export function InfoPage({ topic, onBack }: Props) {
  return (
    <div className="page info">
      <header className="topbar">
        <button type="button" className="btn btn-text" onClick={onBack}>
          Wróć
        </button>
      </header>
      <main>{topic === "privacy" ? <Privacy /> : topic === "terms" ? <Terms /> : <About />}</main>
    </div>
  );
}

function Privacy() {
  return (
    <article className="info-body">
      <h1 className="cover-title">Prywatność</h1>
      <p className="standfirst">
        Krótko: nie zbieramy danych, po których da się Cię rozpoznać. Nie ma kont ani naszych ciasteczek (YouTube
        ma swoje, opisane niżej). Sami nie pokazujemy reklam. Liczymy tylko anonimowe odwiedziny. Jedyny wyjątek to
        nazwa kanału, gdy połączysz grę z czatem.
      </p>

      <h2>Kto prowadzi stronę</h2>
      <p>
        Stronę prowadzi <a href={AUTHOR}>igorovh</a>. Pytania i prośby zgłoś na <a href={ISSUES}>GitHubie</a>{" "}
        albo napisz na <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
      </p>

      <h2>Co zostaje w Twojej przeglądarce</h2>
      <p>
        Twoje wybory i ustawienia zapisujemy w pamięci przeglądarki (localStorage). Nie wysyłamy ich nigdzie poza
        głosem opisanym niżej. Usuniesz je przyciskiem „Od nowa” w „Mojej kasecie” albo czyszcząc dane strony.
      </p>

      <h2>Co trafia na nasz serwer</h2>
      <p>
        Żeby pokazać, ile osób wybrało daną piosenkę, wysyłamy tylko: rok, wybraną piosenkę, liczbę piosenek w
        Twojej wersji gry (5, 10, 15 albo 20) i losowy numer wygenerowany w Twojej przeglądarce. Z tego numeru nie da się ustalić, kim jesteś. Służy tylko do tego, żeby jedna osoba miała
        jeden głos na rok. Głosy trzymamy, dopóki działa gra.
      </p>
      <p>
        Adres IP serwer widzi tylko przez chwilę, żeby blokować boty. Nie zapisujemy go. Robimy to w naszym uzasadnionym
        interesie: żeby statystyki były uczciwe (art. 6 ust. 1 lit. f RODO).
      </p>

      <h2>Granie z czatem</h2>
      <p>
        Gdy połączysz grę z czatem Twitcha albo Kicka, Twoja przeglądarka sama łączy się z czatem tego kanału, bez
        logowania. Wiadomości czyta tylko po to, żeby policzyć głosy, czyli numery piosenek. Nie zapisujemy ich i nie
        wysyłamy na nasz serwer. Głosy czatu nie trafiają do statystyk gry.
      </p>
      <p>
        Gdy połączenie się uda, zapisujemy na serwerze platformę (Twitch albo Kick), publiczną nazwę kanału i godzinę
        połączenia. Bez adresu IP i bez losowego numeru przeglądarki. Dzięki temu wiemy, kto streamuje grę. Trzymamy to
        12 miesięcy, w naszym uzasadnionym interesie (art. 6 ust. 1 lit. f RODO). Jeśli chcesz usunąć swój kanał, napisz
        na <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
      </p>
      <p>
        Przy Kicku nasz serwer pobiera z Kicka publiczne dane kanału (numer czatu) i trzyma je w pamięci przez kilka minut.
        Nazwę ostatniego kanału i ustawienie, kiedy rusza głosowanie, zapisujemy w pamięci przeglądarki. Od chwili
        połączenia Twój adres IP widzi Twitch albo Kick (czat Kicka działa przez usługę Pusher). Ich zasady:{" "}
        <a href="https://www.twitch.tv/p/pl-pl/legal/privacy-notice/" rel="noreferrer">Twitch</a>,{" "}
        <a href="https://kick.com/privacy-policy" rel="noreferrer">Kick</a> i{" "}
        <a href="https://pusher.com/legal/privacy-policy/" rel="noreferrer">Pusher</a>.
      </p>

      <h2>Statystyki odwiedzin</h2>
      <p>
        Odwiedziny liczymy narzędziem <a href="https://umami.is" rel="noreferrer">Umami</a> na naszym własnym serwerze. Nie
        używa ciasteczek i nie zapisuje adresu IP. Zapisuje, którą stronę otwierasz, skąd przychodzisz, jaką masz
        przeglądarkę, system i urządzenie oraz przybliżoną lokalizację (kraj, region, miasto). Żeby odróżnić odwiedzających,
        Umami tworzy skrót z adresu IP i przeglądarki, który zmienia się co miesiąc. Jeśli w przeglądarce masz włączone „Do
        Not Track”, nic nie liczymy. Robimy to w uzasadnionym interesie: żeby wiedzieć, ile osób gra (art. 6 ust. 1 lit. f
        RODO).
      </p>

      <h2>Kto jeszcze widzi Twój adres IP</h2>
      <p>
        Ruch do strony przechodzi przez Cloudflare, który chroni ją przed atakami i przyspiesza ładowanie. Większość
        okładek i zapasowe 30-sekundowe próbki ładują się prosto z serwerów Apple Music. Obie firmy widzą Twój adres IP, jak przy każdej
        stronie, która z nich korzysta. Ich zasady:{" "}
        <a href="https://www.cloudflare.com/pl-pl/privacypolicy/" rel="noreferrer">Cloudflare</a> i{" "}
        <a href="https://www.apple.com/pl/legal/privacy/" rel="noreferrer">Apple</a>.
      </p>
      <p>
        Linki do Spotify, YouTube, Apple Music i Tidala otwierają ich strony. Od tej chwili obowiązują już ich zasady.
      </p>

      <h2>Piosenki z YouTube</h2>
      <p>
        Piosenki grają w odtwarzaczu YouTube. Gdy filmu nie ma albo nie działa, gra 30-sekundowa próbka z Apple Music.
        Pod okładką możesz też wybrać źródło „Apple Music”. Odtwarzacz YouTube ładuje się, gdy wejdziesz do roku w grze.
        Okładki piosenek, których nie ma w Apple Music, to miniatury z YouTube (i.ytimg.com). Gdy taka okładka się
        wyświetli, serwery YouTube widzą Twój adres IP, tak jak przy okładkach z Apple.
      </p>
      <p>
        Używamy trybu rozszerzonej prywatności (youtube-nocookie.com). W tym trybie YouTube nie używa obejrzenia do
        dopasowania reklam i polecanych filmów. Gdy odtwarzacz się załaduje, YouTube (Google) widzi Twój adres IP i wie,
        który film oglądasz. Zapisuje też własne ciasteczka (na przykład YSC i VISITOR_INFO1_LIVE) i dane odtwarzacza
        w pamięci przeglądarki. YouTube może pokazać reklamę przed filmem. Nie mamy na nią wpływu i nic z niej nie
        dostajemy. Zasady YouTube: <a href="https://policies.google.com/privacy?hl=pl" rel="noreferrer">Google</a>.
      </p>

      <h2>Twoje prawa</h2>
      <p>
        Możesz poprosić o usunięcie swoich głosów lub kanału, pisząc na <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Przy
        głosach podaj losowy numer z pamięci przeglądarki, bo tylko po nim
        możemy je znaleźć. Jeśli uważasz, że naruszamy Twoją prywatność, możesz złożyć skargę do Prezesa UODO.
      </p>
    </article>
  );
}

function Terms() {
  return (
    <article className="info-body">
      <h1 className="cover-title">Regulamin</h1>
      <p className="standfirst">Gra jest darmowa i nie wymaga konta. Kilka zasad poniżej.</p>

      <h2>Czym jest strona</h2>
      <p>
        „Uratuj jedną piosenkę” to darmowa gra przeglądarkowa. Prowadzi ją <a href={AUTHOR}>igorovh</a>. Do grania
        wystarczy aktualna przeglądarka z włączonym JavaScriptem.
      </p>

      <h2>Zasady</h2>
      <p>
        Grasz dla zabawy. Nie wolno zawyżać statystyk botami ani skryptami. Takie głosy możemy usunąć, a ruch zablokować.
      </p>
      <p>
        Gra może się zmieniać, mieć przerwy albo zostać wyłączona. Listę piosenek i statystyki podajemy bez gwarancji, że
        są kompletne i bezbłędne.
      </p>

      <h2>Muzyka i znaki towarowe</h2>
      <p>
        Piosenki grają w oficjalnym odtwarzaczu YouTube, na zasadach YouTube. Większość okładek i zapasowe
        30-sekundowe próbki udostępnia Apple Music, resztę okładek YouTube. Prawa do nagrań i okładek mają ich właściciele. Nazwy Spotify, YouTube,
        Apple Music i Tidal należą do ich właścicieli. Strona nie jest z nimi powiązana.
      </p>
      <p>
        Pomysł pochodzi z <a href={ORIGINAL}>Save One Game</a>. To nieoficjalna, polska wersja, niezwiązana z jej
        autorami.
      </p>

      <h2>Zgłoszenia</h2>
      <p>
        Błędy, uwagi i reklamacje zgłaszaj na <a href={ISSUES}>GitHubie</a>. Odpowiadamy najszybciej, jak się da.
      </p>
    </article>
  );
}

function About() {
  return (
    <article className="info-body">
      <h1 className="cover-title">Jak to działa</h1>
      <p className="standfirst">Z każdego roku od 1980 do 2026 ratujesz jedną polską piosenkę. Reszta przepada.</p>

      <h2>Zasady</h2>
      <p>
        Przechodzisz przez lata od 1980 do 2026. W każdym roku słuchasz 20 polskich piosenek i ratujesz jedną. Reszta
        przepada. Na starcie możesz skrócić listę do 5, 10 albo 15 piosenek. Wybór możesz zmienić: wróć do roku i uratuj inną.
      </p>
      <p>
        Pierwsza piosenka odsłania się sama. Gdy nagranie się skończy, gra czeka na Twój wybór. W każdej chwili możesz
        użyć przycisków odtwarzacza albo kliknąć dowolną piosenkę na liście, nawet zakrytą. W szybkim trybie od razu
        widzisz wszystkie piosenki.
      </p>

      <h2>Statystyki</h2>
      <p>
        Po zapisaniu wyboru na małych okładkach zobaczysz, jaki procent graczy wybrał każdą piosenkę.
        Usłyszysz utwór z największą liczbą głosów. Przy remisie zostajemy przy Twoim wyborze.
        Na kasecie zapisujemy Twoją piosenkę. Jeśli zmienisz zdanie, Twój głos przechodzi na nową piosenkę.
        Liczymy jeden głos na przeglądarkę na rok.
      </p>
      <p>
        W krótszej wersji procenty liczymy z głosów osób, które wybierały z tej samej albo dłuższej listy. Głosy z krótszej
        wersji nie liczą się w dłuższych, bo te osoby nie widziały wszystkich piosenek.
      </p>

      <h2>Skąd te piosenki</h2>
      <p>
        Na każdy rok wybraliśmy 20 polskich przebojów, które były wtedy popularne i ludzie dalej je pamiętają. Mieszamy
        gatunki: pop, rock, hip-hop, disco polo i alternatywę. Jeden wykonawca ma najwyżej 2 piosenki w roku.
      </p>
      <p>
        Kierowaliśmy się listami przebojów (m.in. Trójki, AirPlay i OLiS), festiwalem w Opolu i tym, co grało radio. Rok to
        rok pierwszego wydania singla albo płyty i sprawdzaliśmy go głównie w Wikipedii. Piosenki grają z YouTube,
        zwykle od refrenu. Gdy filmu nie ma albo nie działa, gra 30-sekundowa próbka z Apple Music. Okładki są z Apple
        Music, a przy piosenkach, których tam nie ma, z YouTube.
      </p>
      <p>
        To nie jest oficjalne notowanie, tylko nasz wybór.
      </p>

      <h2>Krótsze wersje</h2>
      <p>
        Wersje z 5, 10 i 15 piosenkami zawierają utwory najczęściej ratowane w wersji z 20. Przy remisie decyduje
        liczba wyświetleń na YouTube. Kolejność na liście nie zdradza wyniku. Kaseta jest jedna dla wszystkich wersji.
      </p>
      <p>
        Gra układa listy, gdy otwierasz stronę lub wybierasz „Od nowa”. W trakcie gry listy się nie zmieniają.
        Jeśli nie uda się pobrać wyników, gra skorzysta z zapasowego rankingu.
      </p>

      <h2>Skąd pomysł</h2>
      <p>
        Gra to polska wersja <a href={ORIGINAL}>Save One Game</a>. W oryginale ratujesz gry, filmy, seriale i muzykę z
        całego świata. Zagraj też tam, warto.
      </p>
      <p>
        Brakuje Twojej ulubionej piosenki, a była wysoko w notowaniach? Albo rok się nie zgadza? Zgłoś to na{" "}
        <a href={ISSUES}>GitHubie</a> albo napisz na X: <a href="https://x.com/igorovh">@igorovh</a>. Z góry przepraszamy
        za wszystkie błędy.
      </p>
    </article>
  );
}
