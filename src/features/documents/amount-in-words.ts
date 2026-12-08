import type { DocumentLanguage } from "./config";

const enSmall = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const enTens = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const frSmall = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split(" ");
const frTens = "zéro dix vingt trente quarante cinquante soixante".split(" ");

function underHundred(value: number, locale: DocumentLanguage, multiply = false): string {
  const ten = Math.floor(value / 10);
  const unit = value % 10;
  if (locale === "en") return value < 20 ? enSmall[value] : enTens[ten] + (unit ? "-" + enSmall[unit] : "");
  if (value < 17) return frSmall[value];
  if (value < 20) return "dix-" + frSmall[unit];
  if (value < 70) return frTens[ten] + (unit === 1 ? " et un" : unit ? "-" + frSmall[unit] : "");
  if (value < 80) return value === 71 ? "soixante et onze" : "soixante-" + underHundred(value - 60, locale);
  if (value === 80) return multiply ? "quatre-vingt" : "quatre-vingts";
  return "quatre-vingt-" + underHundred(value - 80, locale);
}

function underThousand(value: number, locale: DocumentLanguage, multiply = false) {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (!hundreds) return underHundred(value, locale, multiply);
  if (locale === "en") return enSmall[hundreds] + " hundred" + (rest ? " and " + underHundred(rest, locale) : "");
  return (hundreds > 1 ? frSmall[hundreds] + " " : "") + "cent" +
    (rest ? " " + underHundred(rest, locale, multiply) : hundreds > 1 && !multiply ? "s" : "");
}

function numberWords(digits: string, locale: DocumentLanguage) {
  let value = BigInt(digits);
  if (!value) return locale === "fr" ? "zéro" : "zero";
  const scales = locale === "fr" ? ["", "mille", "million", "milliard", "billion", "billiard"] : ["", "thousand", "million", "billion", "trillion", "quadrillion"];
  const parts = [];
  for (let index = 0; value; index++) {
    const part = Number(value % BigInt(1000));
    if (part) {
      if (locale === "fr" && index === 1 && part === 1) parts.unshift("mille");
      else {
        const scale = scales[index];
        parts.unshift(underThousand(part, locale, locale === "fr" && index === 1) +
          (scale ? " " + scale + (locale === "fr" && index > 1 && part > 1 ? "s" : "") : ""));
      }
    }
    value /= BigInt(1000);
  }
  return parts.join(" ");
}

export function amountInWords(amount: string, currency: string, locale: DocumentLanguage) {
  const [whole, fraction = ""] = amount.replace(/^-/, "").split(".");
  if (!/^\d{1,18}$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return undefined;
  const negative = amount.startsWith("-") ? (locale === "fr" ? "moins " : "minus ") : "";
  const part = Number(fraction.padEnd(2, "0"));
  const unit = currency === "XAF" ? (locale === "fr" ? (Number(whole) < 2 ? "franc CFA" : "francs CFA") : (Number(whole) === 1 ? "CFA franc" : "CFA francs")) : currency;
  const prefix = locale === "fr" && Number(whole) >= 1_000_000 && BigInt(whole) % BigInt(1_000_000) === BigInt(0) ? " de " : " ";
  return negative + numberWords(whole, locale) + prefix + unit + (part ? (locale === "fr" ? " et " : " and ") + numberWords(String(part), locale) + (locale === "fr" ? " centime" : " cent") + (part === 1 ? "" : "s") : "");
}
