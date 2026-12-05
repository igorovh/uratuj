export type InfoTopic = "privacy" | "about";

const ISSUES = "https://github.com/igorovh/uratuj/issues";

type Props = { topic: InfoTopic; onBack: () => void };

export function InfoPage({ topic, onBack }: Props) {
  return (
    <div className="page info">
      <header className="topbar">
        <button type="button" className="btn btn-text" onClick={onBack}>
          Wróć
        </button>
      </header>
      <main>{topic === "privacy" ? <Privacy /> : <About />}</main>
    </div>
  );
}

function Privacy() {
  return (
    <article className="info-body">
      <h1 className="cover-title">Prywatność</h1>
      <p className="standfirst">Krótko: nie zbieramy o Tobie nic. Nie ma kont, ciasteczek, reklam ani śledzenia.</p>

      <h2>Co zostaje w Twojej przeglądarce</h2>
      <p>
        Twoje wybory i ustawienia zapisujemy w pamięci przeglądarki (localStorage). Nie wysyłamy ich nigdzie poza
        głosem opisanym niżej. Usuniesz je przyciskiem „Od nowa” w „Mojej kasecie” albo czyszcząc dane strony.
      </p>

      <h2>Co trafia na nasz serwer</h2>
      <p>
        Żeby pokazać, ile osób wybrało daną piosenkę, wysyłamy tylko: rok, wybraną piosenkę i losowy numer wygenerowany w
        Twojej przeglądarce. Z tego numeru nie da się ustalić, kim jesteś. Służy tylko do tego, żeby jedna osoba miała
        jeden głos na rok.
      </p>
      <p>
        Adres IP serwer widzi tylko przez chwilę, żeby blokować boty. Nie zapisujemy go.
      </p>

      <h2>Apple</h2>
      <p>
        Okładki i 30-sekundowe próbki ładują się prosto z serwerów Apple Music. Apple widzi wtedy Twój adres IP, jak przy
        każdej stronie z obrazkiem z ich serwera. Zasady Apple:{" "}
        <a href="https://www.apple.com/pl/legal/privacy/" rel="noreferrer">
          apple.com/pl/legal/privacy
        </a>
        .
      </p>

      <h2>Kontakt</h2>
      <p>
        Pytania i prośby zgłoś na <a href={ISSUES}>GitHubie</a>.
      </p>
    </article>
  );
}

function About() {
  return (
    <article className="info-body">
      <h1 className="cover-title">Jak to działa</h1>
      <p className="standfirst">Z każdego roku od 1980 do 2025 ratujesz jedną polską piosenkę. Reszta przepada.</p>

      <h2>Zasady</h2>
      <p>
        Przechodzisz przez lata od 1980 do 2025. W każdym roku słuchasz 16 polskich piosenek i ratujesz jedną. Reszta
        przepada. Wybór możesz zmienić: wróć do roku i uratuj inną.
      </p>
      <p>
        Piosenki odsłaniają się po kolei. Możesz je zatrzymać, przejść do następnej albo kliknąć dowolną, także
        nieodkrytą. Szybki tryb pokazuje wszystkie od razu.
      </p>

      <h2>Statystyki</h2>
      <p>
        Gdy coś uratujesz, zobaczysz, jaki procent graczy wybrał każdą piosenkę z tego roku. Liczymy jeden głos na
        przeglądarkę na rok. Jeśli zmienisz zdanie, Twój głos przechodzi na nową piosenkę.
      </p>

      <h2>Skąd te piosenki</h2>
      <p>
        Na każdy rok wybraliśmy 16 polskich przebojów, które były wtedy popularne i ludzie dalej je pamiętają. Mieszamy
        gatunki: pop, rock, hip-hop, disco polo i alternatywę. Jeden wykonawca ma najwyżej 2 piosenki w roku.
      </p>
      <p>
        Listę przygotowaliśmy z pomocą AI. Rok to rok pierwszego wydania singla albo płyty i sprawdzaliśmy go głównie w
        Wikipedii. Piosenka musi być w Apple Music, bo stamtąd są okładki i próbki. Dlatego brakuje kilku klasyków.
      </p>
      <p>
        To nie jest oficjalne notowanie, tylko nasz wybór.
      </p>
      <p>
        Brakuje Ci jakiejś piosenki albo rok się nie zgadza? Daj znać na <a href={ISSUES}>GitHubie</a>.
      </p>
    </article>
  );
}
