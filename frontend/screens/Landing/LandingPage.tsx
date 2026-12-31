import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';

import { FREE_TRIAL_DAYS, FREE_TRIAL_QUOTAS, PLAN_QUOTAS } from '../../constants/planCatalog';
import type { DollLook } from '@/components/paperdoll/dollLook';
import LegalFooterLinks from '../Legal/LegalFooterLinks';
import { LandingBook } from './LandingBook';
import LandingFilm from './LandingFilm';
import LandingPrices from './LandingPrices';
import { hushSamples } from './useSample';
import './LandingPage.css';

const PARENTS = [
  { title: 'Eure Regeln gelten', text: 'Ihr legt Tabu-Themen und Lernziele fest. Beides gilt für Geschichten und für Dokus.' },
  { title: 'Genug ist genug', text: 'Tageslimits bestimmen, wie viel neu dazukommt. Ein PIN schützt eure Einstellungen.' },
  { title: 'Jedes Kind für sich', text: 'Eigene Profile, eigene Helden und die passende Altersgruppe: 3 bis 5, 6 bis 8, 9 bis 12 oder älter.' },
  { title: 'Offen gesagt', text: 'Texte und Bilder entstehen mit künstlicher Intelligenz. Am schönsten ist es trotzdem, wenn ihr mitlest.' },
];

const FAQS = [
  { question: 'Was genau ist Talea?', answer: 'Eine App, in der eure Kinder die Hauptrolle spielen: mit eigenen Figuren, neuen Geschichten, unseren Serien, Wissens-Dokus zum Lesen und Hören und einem Quiz dazu. Ihr entscheidet, was als Nächstes kommt.' },
  { question: 'Kann ich Talea kostenlos ausprobieren?', answer: `Ja. Nach der Anmeldung habt ihr in den ersten ${FREE_TRIAL_DAYS} Tagen ${FREE_TRIAL_QUOTAS.stories} Geschichten und ${FREE_TRIAL_QUOTAS.dokus} Dokus zum Entdecken. Danach enthält der kostenlose Entdecker-Plan jeden Monat ${PLAN_QUOTAS.free.stories} Geschichte und ${PLAN_QUOTAS.free.dokus} Doku. Ein Bezahlabo braucht ihr dafür nicht.` },
  { question: 'Für welches Alter sind die Geschichten gedacht?', answer: 'Ihr wählt die Altersgruppe: 3 bis 5, 6 bis 8, 9 bis 12 oder ab 13. Sprache, Länge und Inhalt richten sich danach. Bei kleineren Kindern macht es gemeinsam am meisten Freude.' },
  { question: 'Was können Eltern einstellen?', answer: 'Im Elternbereich legt ihr unter anderem Tabu-Themen, Lernziele und Tageslimits fest. Ein PIN schützt die Einstellungen. Im Familien- und Premium-Plan verwaltet ihr zusätzlich Budgets für einzelne Kinderprofile.' },
  { question: 'Wie funktionieren die Mengen im Monat?', answer: 'Eine neue Geschichte kostet eine Story-Münze, eine neue Doku eine Doku-Münze. Die Münzen gelten für alle Kinderprofile zusammen. Was schon fertig ist, könnt ihr so oft lesen, wie ihr wollt.' },
];

/** The page also runs without the app's theme provider; index.html sets the class before the first paint. */
function useIsDark(): boolean {
  const read = () => document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const watch = new MutationObserver(() => setDark(read()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => watch.disconnect();
  }, []);
  return dark;
}

export default function LandingPage({ livePrices = true }: { livePrices?: boolean }) {
  const navigate = useNavigate();
  const isDark = useIsDark();
  // Name and doll are handed over to the book on the sign-in page, nothing else keeps them.
  const start = useCallback((owner?: string, look?: DollLook) => navigate('/auth?mode=signup', { state: { owner, look } }), [navigate]);
  const begin = useCallback(() => start(), [start]);

  return (
    <div className="lp">
      <a className="lp-skip" href="#pricing">Direkt zu den Preisen</a>
      <header className="lp-head">
        <a className="lp-logo" href="#intro" aria-label="Talea, zum Anfang"><img src="/brand/talea-horizontal-compact.svg" alt="Talea" width="160" height="52" /></a>
        <nav aria-label="Hauptnavigation"><a href="#film">Der Film</a><a href="#parents">Für Eltern</a><a href="#pricing">Preise</a><a href="#fragen">Fragen</a></nav>
        <div><Link to="/auth">Anmelden</Link><button type="button" onClick={begin}><span>Kostenlos </span>starten</button></div>
      </header>

      <main>
        <LandingBook isDark={isDark} onStart={start} />

        <LandingFilm onPlay={hushSamples} />

        <section id="parents" className="lp-parents" aria-labelledby="parents-title">
          <div className="lp-wide">
            <div className="lp-letter">
              <h2 id="parents-title">Eine Seite für die Großen.</h2>
              <p>Kinder sollen sich in Talea verlieren dürfen. Deshalb gebt ihr den Rahmen vor, und zwar bevor die erste Geschichte geschrieben wird.</p>
              <figure className="lp-note" aria-label="Beispiel: Tabu-Thema, Tageslimit und Lernziel auf einem Zettel">
                <p className="talea-hand">Unsere Regeln</p>
                <ul className="talea-hand"><li>keine Spinnen</li><li>zwei Geschichten am Tag</li><li>mehr über Vulkane!</li></ul>
                <figcaption><svg viewBox="0 0 24 24" aria-hidden><path d="M7 10V7.500a5 5 0 0 1 10 0V10M5.500 10h13v10.500h-13z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>Mit PIN geschützt <i>● ● ● ●</i></figcaption>
              </figure>
            </div>
            <dl>
              {PARENTS.map((entry) => <div key={entry.title}><dt>{entry.title}</dt><dd>{entry.text}</dd></div>)}
            </dl>
          </div>
        </section>

        <section id="pricing" className="lp-prices" aria-label="Preise">
          <div className="lp-wide"><LandingPrices live={livePrices} onStart={begin} /></div>
        </section>

        <section id="fragen" className="lp-faq" aria-labelledby="faq-title">
          <div className="lp-wide">
            <h2 id="faq-title">Noch Fragen?</h2>
            <div>
              {FAQS.map((entry) => <details key={entry.question}><summary>{entry.question}<ChevronDown aria-hidden /></summary><p>{entry.answer}</p></details>)}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-back" data-cloth="brick">
        <div className="lp-wide">
          <p className="lp-back-title">Seite eins ist noch leer.</p>
          <button type="button" className="talea-key-paper lp-back-key" onClick={begin}>Kostenlos anfangen<ArrowRight aria-hidden /></button>
          <div className="lp-imprint">
            <img src="/brand/talea-horizontal-compact-white.svg" alt="Talea" width="160" height="52" loading="lazy" />
            <p>© {new Date().getFullYear()} Talea</p>
            <Link to="/auth">Anmelden</Link>
            <a href="#pricing">Preise</a>
            <LegalFooterLinks className="lp-legal" />
          </div>
        </div>
      </footer>
    </div>
  );
}
