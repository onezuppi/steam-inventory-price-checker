import { dateTime, signedCurrency, signedPercent, toneOf } from "../lib/format";
import { Headline, heroNote } from "../lib/headline";
import type { Provider } from "../lib/itemSort";
import { formatAmount } from "../lib/valuation";

interface HeroProps {
  title: string;
  status: { scanningMessage: string | null; lastScanAt: string };
  provider: Provider;
  headline: Headline;
  savedScans: number;
  itemTypes: { total: number; pricedOnLis: number };
  notes: string[];
  messages: string[];
}

const PRICE_BASIS: Record<Provider, string> = { lis: "LIS-SKINS prices", steam: "Steam Market prices" };

const statusText = ({ scanningMessage, lastScanAt }: HeroProps["status"]) => {
  if (scanningMessage !== null) {
    return scanningMessage;
  }
  return lastScanAt ? `Last scan ${dateTime.format(new Date(lastScanAt))}` : "Not scanned yet";
};

const Change = ({ headline, savedScans }: Pick<HeroProps, "headline" | "savedScans">) => {
  if (headline.delta === null) {
    const note = headline.coverageChanged
      ? "No change shown: the previous scan covered other accounts or is unverified."
      : heroNote(savedScans);
    return note ? <span className="delta-note">{note}</span> : null;
  }
  return (
    <span className="delta" data-tone={toneOf(headline.delta)}>
      {signedCurrency(headline.delta)}
      {headline.deltaPercent !== null ? ` (${signedPercent(headline.deltaPercent)})` : ""}
      <span className="delta-note"> since previous scan</span>
    </span>
  );
};

const Lines = ({ className, lines }: { className: string; lines: string[] }) =>
  lines.length ? (
    <ul className={className}>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  ) : null;

const Hero = (props: HeroProps) => {
  const { title, status, provider, headline, savedScans, itemTypes } = props;
  const facts = [
    PRICE_BASIS[provider],
    headline.assets === null ? "" : `${headline.assets.toLocaleString()} items`,
    itemTypes.pricedOnLis ? `${itemTypes.pricedOnLis} of ${itemTypes.total} types priced on LIS-SKINS` : "",
    savedScans ? `${savedScans} scans saved` : "",
  ];
  return (
    <header className="hero">
      <div className="hero-top">
        <h2>{title}</h2>
        <p className="status">{statusText(status)}</p>
      </div>
      <div className="hero-figure">
        <span className="big">{formatAmount(headline.amount)}</span>
        <Change headline={headline} savedScans={savedScans} />
      </div>
      <p className="facts">{facts.filter(Boolean).join(" · ")}</p>
      <Lines className="notes" lines={props.notes} />
      <Lines className="errors" lines={props.messages} />
    </header>
  );
};

export default Hero;
